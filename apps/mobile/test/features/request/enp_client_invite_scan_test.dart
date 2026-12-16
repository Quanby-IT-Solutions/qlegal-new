import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/delivery/domain/document_code_scan.dart';
import 'package:mobile/features/request/data/enp_client_invite.dart';
import 'package:mobile/features/request/presentation/screens/enp_client_invite_screen.dart';

/// Scanning the QR an independent notary hands out.
///
/// The ENP generates it from their dashboard — web's `enp-client-invite-sidebar-qr.tsx` —
/// and web answers it at `/join/enp/<token>`: resolve the token, name the notary, continue
/// into an upload already pointed at them. A real one, from the deployment:
///
///     https://merged-qlegal.quanbyit.com/join/enp/SnNMsTRoI0wOkr4ujHNZs3KwZrq3Qs9V
///
/// **Mobile had nowhere for it to go, and read it wrongly on the way.** The scanner lived
/// behind the verify action on a notarized document, and `documentCodeFromScan` took the
/// last path segment of any unrecognised link for a vault code — so this QR resolved to
/// the *token*, which went to `POST /verify/document` and came back as a document that
/// could not be verified.
void main() {
  const String realQr =
      'https://merged-qlegal.quanbyit.com/join/enp/SnNMsTRoI0wOkr4ujHNZs3KwZrq3Qs9V';

  group('the invite QR is read as an invite', () {
    test('the token comes out of the link', () {
      expect(
        enpClientInviteTokenFromScan(realQr),
        'SnNMsTRoI0wOkr4ujHNZs3KwZrq3Qs9V',
      );
    });

    test('it is never read as a document code', () {
      expect(
        documentCodeFromScan(realQr),
        isNull,
        reason:
            'it used to return the token, and answering a notary\'s invite with "this '
            'document could not be verified" is the worst sentence available',
      );
    });

    test('any host, because the QR is printed per deployment', () {
      expect(
        enpClientInviteTokenFromScan(
          'https://merged-notarioph.quanbyit.com/join/enp/abcdefgh',
        ),
        'abcdefgh',
      );
    });

    test('a token too short for the schema is not a token', () {
      // `EnpClientInviteTokenParamSchema` is `min(8)`, so this is some other route that
      // happens to sit under /join/enp — not an invite to spend a request on.
      expect(
        enpClientInviteTokenFromScan('https://example.ph/join/enp/short'),
        isNull,
      );
    });

    test('a different link is not an invite', () {
      expect(
        enpClientInviteTokenFromScan('https://example.ph/join/firm/abcdefghij'),
        isNull,
      );
      expect(
        enpClientInviteTokenFromScan(
          'https://example.ph/verify/document?code=ABC123',
        ),
        isNull,
      );
      expect(enpClientInviteTokenFromScan('ABC123'), isNull);
    });
  });

  group('resolving the token', () {
    ({Dio dio, List<RequestOptions> sent}) client(
      Future<Response<Object?>> Function(RequestOptions options) answer,
    ) {
      final List<RequestOptions> sent = <RequestOptions>[];
      final Dio dio = Dio();
      dio.httpClientAdapter = _Adapter(answer, sent);
      return (dio: dio, sent: sent);
    }

    test('asks the public route the contract declares', () async {
      final ({Dio dio, List<RequestOptions> sent}) c = client(
        (RequestOptions _) async => Response<Object?>(
          requestOptions: RequestOptions(path: ''),
          statusCode: 200,
          data: <String, Object?>{
            'token': 'SnNMsTRoI0wOkr4ujHNZs3KwZrq3Qs9V',
            'enpId': 'enp-1',
            'enpDisplayName': 'Atty. Maria Santos',
            'photoUrl': null,
          },
        ),
      );
      final ResolvedEnpClientInvite invite = await HttpEnpClientInviteClient(
        c.dio,
      ).resolve('SnNMsTRoI0wOkr4ujHNZs3KwZrq3Qs9V');

      expect(c.sent.single.method, 'GET');
      expect(
        c.sent.single.path,
        endsWith('/enp-client-invite/SnNMsTRoI0wOkr4ujHNZs3KwZrq3Qs9V'),
      );
      expect(invite.isReady, isTrue);
      expect(invite.enpId, 'enp-1');
      expect(invite.displayName, 'Atty. Maria Santos');
    });

    test('a 404 is the one answer that condemns the link', () async {
      final ({Dio dio, List<RequestOptions> sent}) c = client(
        (RequestOptions _) async =>
            throw FailureMapper.of(FailureKind.notFound),
      );
      final ResolvedEnpClientInvite invite = await HttpEnpClientInviteClient(
        c.dio,
      ).resolve('SnNMsTRoI0wOkr4ujHNZs3KwZrq3Qs9V');

      expect(invite.outcome, EnpClientInviteOutcome.notFoundOrExpired);
    });

    test('everything else leaves the link unjudged', () async {
      for (final FailureKind kind in <FailureKind>[
        FailureKind.offline,
        FailureKind.timeout,
        FailureKind.server,
      ]) {
        final ({Dio dio, List<RequestOptions> sent}) c = client(
          (RequestOptions _) async => throw FailureMapper.of(kind),
        );
        final ResolvedEnpClientInvite invite = await HttpEnpClientInviteClient(
          c.dio,
        ).resolve('SnNMsTRoI0wOkr4ujHNZs3KwZrq3Qs9V');

        expect(
          invite.outcome,
          EnpClientInviteOutcome.couldNotCheck,
          reason:
              'reporting $kind as a dead invite sends the user back to a notary for a '
              'replacement QR that was never the problem',
        );
      }
    });

    test('a response with no enpId names nobody, so it is not ready', () async {
      final ({Dio dio, List<RequestOptions> sent}) c = client(
        (RequestOptions _) async => Response<Object?>(
          requestOptions: RequestOptions(path: ''),
          statusCode: 200,
          data: <String, Object?>{'enpDisplayName': 'Atty. Maria Santos'},
        ),
      );
      final ResolvedEnpClientInvite invite = await HttpEnpClientInviteClient(
        c.dio,
      ).resolve('SnNMsTRoI0wOkr4ujHNZs3KwZrq3Qs9V');

      expect(invite.outcome, EnpClientInviteOutcome.notFoundOrExpired);
      expect(invite.isReady, isFalse);
    });

    test('a token the schema would refuse never becomes a request', () async {
      final ({Dio dio, List<RequestOptions> sent}) c = client(
        (RequestOptions _) async => Response<Object?>(
          requestOptions: RequestOptions(path: ''),
          statusCode: 200,
        ),
      );
      final ResolvedEnpClientInvite invite = await HttpEnpClientInviteClient(
        c.dio,
      ).resolve('short');

      expect(invite.outcome, EnpClientInviteOutcome.notFoundOrExpired);
      expect(c.sent, isEmpty);
    });
  });

  group('the screen the scan lands on', () {
    late AnalyticsService analytics;

    setUp(() {
      analytics = AnalyticsService(
        sink: RecordingAnalyticsSink(),
        consent: AnalyticsConsent.unknown,
        releaseTag: const ReleaseTag(
          version: '1.0.0',
          build: '1',
          environment: 'test',
        ),
      );
    });

    Widget wrap(Widget child) => MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: AnalyticsScope(
        service: analytics,
        child: Scaffold(body: child),
      ),
    );

    Widget screen({
      required ResolvedEnpClientInvite invite,
      void Function(ResolvedEnpClientInvite)? onContinue,
      VoidCallback? onFindNotary,
      VoidCallback? onRetry,
    }) => EnpClientInviteScreen(
      invite: invite,
      onContinue: onContinue ?? (ResolvedEnpClientInvite _) {},
      onFindNotary: onFindNotary ?? () {},
      onRetry: onRetry ?? () {},
    );

    testWidgets('a resolved invite names the notary and offers to upload', (
      WidgetTester tester,
    ) async {
      final List<ResolvedEnpClientInvite> continued =
          <ResolvedEnpClientInvite>[];
      await tester.pumpWidget(
        wrap(
          screen(
            invite: const ResolvedEnpClientInvite(
              outcome: EnpClientInviteOutcome.ready,
              enpId: 'enp-1',
              enpDisplayName: 'Atty. Maria Santos',
            ),
            onContinue: continued.add,
          ),
        ),
      );
      await tester.pump();

      // Client home redesign: one profile card with "Upload +", no heading, Continue or
      // "Find another notary".
      expect(find.text('Send your documents to this notary'), findsNothing);
      expect(find.text('Atty. Maria Santos'), findsOneWidget);
      expect(find.byKey(const Key('enp-invite-continue')), findsNothing);
      expect(find.byKey(const Key('enp-invite-find-notary')), findsNothing);

      await tester.ensureVisible(find.byKey(const Key('enp-invite-upload')));
      await tester.pump();
      await tester.tap(find.byKey(const Key('enp-invite-upload')));
      await tester.pump();
      expect(continued.single.enpId, 'enp-1');
    });

    testWidgets('a dead invite says so, and is never a dead end', (
      WidgetTester tester,
    ) async {
      int found = 0;
      await tester.pumpWidget(
        wrap(
          screen(
            invite: const ResolvedEnpClientInvite(
              outcome: EnpClientInviteOutcome.notFoundOrExpired,
            ),
            onFindNotary: () => found++,
          ),
        ),
      );
      await tester.pump();

      expect(find.text("This invite isn't active"), findsOneWidget);
      expect(find.byKey(const Key('enp-invite-continue')), findsNothing);
      expect(find.byKey(const Key('enp-invite-retry')), findsNothing);

      await tester.tap(find.byKey(const Key('enp-invite-find-notary')));
      await tester.pump();
      expect(found, 1, reason: 'SF-26 — the directory needs no QR at all');
    });

    testWidgets('an unreachable server never condemns the QR', (
      WidgetTester tester,
    ) async {
      int retried = 0;
      await tester.pumpWidget(
        wrap(
          screen(
            invite: const ResolvedEnpClientInvite(
              outcome: EnpClientInviteOutcome.couldNotCheck,
            ),
            onRetry: () => retried++,
          ),
        ),
      );
      await tester.pump();

      expect(find.text("Couldn't check this invite"), findsOneWidget);
      expect(
        find.text("This invite isn't active"),
        findsNothing,
        reason: 'the QR may be perfectly good — only the request failed',
      );

      await tester.tap(find.byKey(const Key('enp-invite-retry')));
      await tester.pump();
      expect(retried, 1);
    });

    testWidgets('while resolving, the screen says nothing it cannot support', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          EnpClientInviteScreen(
            isResolving: true,
            invite: const ResolvedEnpClientInvite(
              outcome: EnpClientInviteOutcome.couldNotCheck,
            ),
            onContinue: (ResolvedEnpClientInvite _) {},
            onFindNotary: () {},
            onRetry: () {},
          ),
        ),
      );
      await tester.pump();

      expect(find.byKey(const Key('enp-invite-state')), findsNothing);
      expect(find.text("Couldn't check this invite"), findsNothing);
    });
  });
}

class _Adapter implements HttpClientAdapter {
  _Adapter(this.answer, this.sent);

  final Future<Response<Object?>> Function(RequestOptions options) answer;
  final List<RequestOptions> sent;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<List<int>>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    sent.add(options);
    final Response<Object?> response = await answer(options);
    final Object? data = response.data;
    return ResponseBody.fromString(
      data is Map<String, Object?> ? jsonEncode(data) : '{}',
      response.statusCode ?? 200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}
