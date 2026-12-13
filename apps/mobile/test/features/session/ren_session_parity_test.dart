import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/edst_receipts_client.dart';
import 'package:mobile/features/session/data/enp_session_documents.dart';
import 'package:mobile/features/session/data/http_session_join.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/data/ren_meeting_client.dart';
import 'package:mobile/features/session/domain/session_appointment.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_route.dart';
import 'package:mobile/features/session/presentation/widgets/enp_session_documents_panel.dart';
import 'package:mobile/features/session/presentation/widgets/session_edst_sheet.dart';
import 'package:mobile/features/session/presentation/widgets/session_extension_card.dart';

/// Answers by path suffix and records every request.
Dio _dio(List<RequestOptions> calls, Object? Function(RequestOptions) answer) =>
    Dio()
      ..interceptors.add(
        InterceptorsWrapper(
          onRequest: (RequestOptions o, RequestInterceptorHandler h) {
            calls.add(o);
            final Object? data = answer(o);
            if (data is DioException) {
              h.reject(data);
              return;
            }
            h.resolve(Response<Object?>(requestOptions: o, data: data));
          },
        ),
      );

void main() {
  late List<RequestOptions> calls;
  setUp(() => calls = <RequestOptions>[]);

  test('a refused start carries the server 422 sentence', () async {
    const String refusal =
        'Save the eDST transaction number, payment date, and ATC code before '
        'starting this session.';
    final HttpSessionJoinClient client = HttpSessionJoinClient(
      _dio(calls, (RequestOptions o) {
        if (o.path.endsWith('/profile/me')) return {'id': 'enp-1'};
        if (o.path.endsWith('/status')) {
          return DioException(
            requestOptions: o,
            response: Response<Object?>(
              requestOptions: o,
              statusCode: 422,
              data: {'message': refusal},
            ),
          );
        }
        return {'enpId': 'enp-1', 'status': 'confirmed', 'canStart': true};
      }),
    );

    await expectLater(
      client.startEnpSession('a1'),
      throwsA(
        isA<SessionStartException>().having((e) => e.message, 'message', refusal),
      ),
    );
  });

  test('a guest signer takes the guest join-token route', () async {
    final HttpSessionJoinClient client = HttpSessionJoinClient(
      _dio(calls, (RequestOptions o) {
        if (o.path.endsWith('/lobby-check')) {
          return {'kind': 'ok', 'participantRole': 'guest_signer'};
        }
        return {
          'token': 't',
          'livekitUrl': 'wss://x',
          'livekitRoomName': 'r',
          'sessionRoomId': 's',
        };
      }),
    );

    await client.lobbyCheck('a1');
    await client.issueJoinToken('a1');

    expect(calls.last.path, endsWith('/sessions/guest/join-token'));
  });

  test('the new lobby kinds get their own words', () {
    ({String title, String body})? copy(Map<String, Object?> json) =>
        lobbyGateCopy(LobbyDecision.fromJson(json));

    expect(
      copy({
        'kind': 'signer_slot_not_open',
        'opensAt': '2026-12-13T02:00:00.000Z',
        'scheduledAt': '2026-12-13T02:15:00.000Z',
      })!.body,
      startsWith('You can join from '),
    );
    expect(
      copy({
        'kind': 'guest_invite_wrong_account',
        'invitedEmailMasked': 'j***@x.com',
        'inviteeHasAccount': false,
      })!.body,
      allOf(contains('j***@x.com'), contains('sign up')),
    );
    expect(
      copy({'kind': 'guest_invite_bound_to_other_account'})!.body,
      contains('another account'),
    );
    expect(
      copy({'kind': 'notarization_unavailable', 'detail': 'Revoked.'})!.body,
      'Revoked.',
    );
    expect(copy({'kind': 'session_ended'}), isNull);
  });

  test('the join ticket reads the pause and no-show fields', () {
    final JoinTicket ticket = JoinTicket.fromJson({
      'token': 't',
      'livekitUrl': 'wss://x',
      'livekitRoomName': 'r',
      'sessionRoomId': 's',
      'meetingPausedAt': '2026-12-13T02:00:00.000Z',
      'clientNoShowGraceMinutes': 3,
      'uploaderRequesterOnly': true,
    })!;

    expect(ticket.meetingPausedAt, DateTime.utc(2026, 12, 13, 2));
    expect(ticket.clientNoShowGrace, const Duration(minutes: 3));
    expect(ticket.enpNoShowGrace, JoinTicket.defaultNoShowGrace);
    expect(ticket.uploaderRequesterOnly, isTrue);
  });

  test('recording follows the web predicate', () {
    bool records(Map<String, Object?> json) =>
        SessionAppointment.fromJson(json).shouldAutoRecord;

    expect(
      records({'sessionMode': 'remote', 'clientRecordingRequested': true}),
      isTrue,
    );
    expect(
      records({'sessionMode': 'hybrid', 'enpRecordingRequested': true}),
      isTrue,
    );
    expect(records({'sessionMode': 'remote'}), isFalse);
    expect(
      records({'sessionMode': 'in_person', 'enpRecordingRequested': true}),
      isFalse,
    );
    expect(
      records({
        'sessionMode': 'remote',
        'appointmentPurpose': 'consultation',
        'enpRecordingRequested': true,
      }),
      isFalse,
    );
    expect(records({'kind': 'commission_hearing'}), isTrue);
  });

  test('a finalizing answer to recording start may be tried again', () async {
    final RecordingStart result = await RenMeetingClient(
      () =>
          _dio(calls, (_) => {'recordingActive': false, 'reason': 'finalizing'}),
    ).startRecording('room');

    expect(calls.single.path, endsWith('/sessions/room/recording/start'));
    expect(result.canTryAgain, isTrue);
  });

  test('signer participants can be read for one document', () async {
    await EnpSessionDocuments(
      _dio(calls, (_) => <Object?>[]),
    ).participants('m', documentId: 'd');

    expect(calls.single.queryParameters, {'documentId': 'd'});
  });

  testWidgets('the picker leaves out an uploader who is not a signer', (
    WidgetTester tester,
  ) async {
    final Dio dio = _dio(calls, (RequestOptions o) {
      if (o.path.endsWith('/attachments')) {
        return [
          {'fileObjectId': 'd', 'quicksignProjectId': 'p'},
        ];
      }
      if (o.path.endsWith('/signer-participants')) {
        return [
          {'userId': 'e', 'displayName': 'Atty Notary', 'role': 'enp'},
          {
            'userId': 'u',
            'displayName': 'Uploader Only',
            'role': 'client',
            'documentUploaderRequesterOnly': true,
          },
          {'userId': 'w', 'displayName': 'Wit Ness', 'role': 'guest_signer'},
        ];
      }
      return {'signers': <Object?>[]};
    });
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppL10n.supportedLocales,
        home: Scaffold(
          body: EnpSessionDocumentsPanel(
            api: EnpSessionDocuments(dio),
            meetingId: 'm',
            onSelectDocument: (_) {},
            rosterOf: (_) => null,
            readRoster: (_) async {},
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byType(OutlinedButton).at(1));
    await tester.pumpAndSettle();

    expect(find.text('Wit Ness'), findsOneWidget);
    expect(find.text('Uploader Only'), findsNothing);
  });

  testWidgets('covering an extension needs a reason', (
    WidgetTester tester,
  ) async {
    String? given;
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppL10n.supportedLocales,
        home: Builder(
          builder: (BuildContext context) => TextButton(
            onPressed: () async => given = await showDialog<String>(
              context: context,
              builder: (_) => const CoverExtensionDialog(),
            ),
            child: const Text('open'),
          ),
        ),
      ),
    );
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('session-ext-cover-confirm')));
    await tester.pumpAndSettle();
    expect(find.byType(CoverExtensionDialog), findsOneWidget);

    await tester.enterText(find.byType(EditableText), ' My camera failed ');
    await tester.pump();
    await tester.tap(find.byKey(const Key('session-ext-cover-confirm')));
    await tester.pumpAndSettle();
    expect(given, 'My camera failed');
  });

  testWidgets('the eDST sheet saves the receipt in Manila time', (
    WidgetTester tester,
  ) async {
    final EdstReceiptsClient client = EdstReceiptsClient(
      _dio(calls, (_) => <String, Object?>{}),
    );
    final EdstDocument document = EdstDocument.fromJson({
      'fileObjectId': 'f1',
      'displayName': 'Affidavit',
      'amountPhp': 30,
      'atcCode': 'do100',
      'paidAt': '2026-09-01T01:05:00.000Z',
    })!;
    expect(document.isSaved, isFalse);

    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppL10n.supportedLocales,
        home: Scaffold(
          body: SessionEdstSheet(
            client: client,
            appointmentId: 'a1',
            documents: <EdstDocument>[document],
          ),
        ),
      ),
    );
    await tester.ensureVisible(find.byKey(const Key('edst-save')));
    await tester.tap(find.byKey(const Key('edst-save')));
    await tester.pumpAndSettle();
    expect(find.text('Enter the eDST transaction no.'), findsOneWidget);
    expect(calls, isEmpty);

    await tester.enterText(
      find.descendant(
        of: find.byKey(const Key('edst-transaction-0')),
        matching: find.byType(EditableText),
      ),
      'TX-1',
    );
    await tester.ensureVisible(find.byKey(const Key('edst-save')));
    await tester.tap(find.byKey(const Key('edst-save')));
    await tester.pumpAndSettle();

    expect(calls.single.method, 'PUT');
    expect(calls.single.path, endsWith('/appointments/a1/edst-documents/f1'));
    expect(calls.single.data, containsPair('transactionNo', 'TX-1'));
    expect(
      calls.single.data,
      containsPair('paidAt', '2026-09-01T09:05:00+08:00'),
    );
    expect(calls.single.data, containsPair('atcCode', 'DO100'));
  });
}
