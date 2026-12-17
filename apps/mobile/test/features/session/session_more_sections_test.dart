import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:dio/dio.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/session_meeting_actions.dart';
import 'package:mobile/features/session/presentation/widgets/session_cancel_dialog.dart';
import 'package:mobile/features/session/presentation/widgets/session_more_sections.dart';

/// Answers every request from [bodies] by path suffix, and records what was asked.
class _Server extends Interceptor {
  _Server(this.bodies);
  final Map<String, Object?> bodies;
  final List<String> asked = <String>[];

  @override
  void onRequest(RequestOptions options, RequestInterceptorHandler handler) {
    asked.add('${options.method} ${options.path.split('/api/v1').last}');
    Object? body = const <String, Object?>{};
    for (final MapEntry<String, Object?> e in bodies.entries) {
      if (options.path.endsWith(e.key)) body = e.value;
    }
    handler.resolve(
      Response<Object?>(requestOptions: options, statusCode: 200, data: body),
    );
  }
}

Future<void> _pump(WidgetTester tester, Widget child) async {
  await tester.pumpWidget(
    MaterialApp(
      theme: AppTheme.light(),
      home: Scaffold(body: SingleChildScrollView(child: child)),
    ),
  );
  await _settle(tester);
}

/// The transport answers across a few timer turns; polling keeps `pumpAndSettle` out.
Future<void> _settle(WidgetTester tester) async {
  for (int i = 0; i < 5; i++) {
    await tester.pump(const Duration(milliseconds: 10));
  }
}

SessionMeetingActions _actions(_Server server) {
  final Dio dio = Dio()..interceptors.add(server);
  return SessionMeetingActions(() => dio);
}

void main() {
  testWidgets('the notary approves a waiting extension request', (
    WidgetTester tester,
  ) async {
    final _Server server = _Server(<String, Object?>{
      '/unfinished-choice/apt-1': <String, Object?>{
        'canDecide': true,
        'clientFeePhp': 50,
        'blockMinutes': 30,
      },
    });
    await _pump(
      tester,
      SessionExtensionSection(
        actions: _actions(server),
        appointmentId: 'apt-1',
        isHost: true,
        isNotice: true,
      ),
    );
    expect(find.textContaining('Client requested more time'), findsOneWidget);
    expect(find.byKey(const Key('session-extension-cover')), findsNothing);

    await tester.tap(find.byKey(const Key('session-extension-approve')));
    await _settle(tester);
    expect(
      server.asked,
      contains('POST /sessions/meeting-time-block/unfinished-choice/extend'),
    );
    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets('the client asks for a block only when the server offers it', (
    WidgetTester tester,
  ) async {
    final _Server server = _Server(<String, Object?>{
      '/unfinished-choice/apt-1': <String, Object?>{
        'canRequest': true,
        'clientFeePhp': 50,
      },
    });
    await _pump(
      tester,
      SessionExtensionSection(
        actions: _actions(server),
        appointmentId: 'apt-1',
        isHost: false,
      ),
    );
    await tester.tap(find.text('Request 30 min (₱50)'));
    await _settle(tester);
    expect(
      server.asked,
      contains('POST /sessions/meeting-time-block/client-request'),
    );
    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets('recordings: only the notary can delete', (
    WidgetTester tester,
  ) async {
    final _Server server = _Server(<String, Object?>{
      '/meeting-recordings': <Object?>[
        <String, Object?>{'fileObjectId': 'f-1', 'fileName': 'a.mp4'},
      ],
    });
    await _pump(
      tester,
      SessionRecordingsSection(
        actions: _actions(server),
        appointmentId: 'apt-1',
        isHost: false,
        readBytes: (_) async => <int>[1],
      ),
    );
    expect(find.text('a.mp4'), findsOneWidget);
    expect(find.byTooltip('Download'), findsOneWidget);
    expect(find.byTooltip('Delete'), findsNothing);
  });

  testWidgets('cancelling as the notary needs a reason', (
    WidgetTester tester,
  ) async {
    await _pump(tester, const CancelOngoingSessionDialog());
    expect(find.text(CancelOngoingSessionDialog.policy), findsOneWidget);
    await tester.enterText(find.byType(TextField), 'Client cannot continue');
    await tester.pump();
    expect(find.text('Confirm cancellation'), findsOneWidget);
  });

  testWidgets('the book opens only after the statement is read and confirmed', (
    WidgetTester tester,
  ) async {
    int opened = 0;
    await _pump(
      tester,
      SessionBookSection(
        load: () async =>
            (phase: 'notStarted', canStart: true, signed: 0, assigned: 1),
        statement: () async => 'I acknowledge the signing.',
        start: () async => opened++,
        signLink: 'https://example.test/enb-sign',
      ),
    );
    await tester.tap(find.byKey(const Key('session-complete-notarization')));
    await _settle(tester);
    expect(find.text('I acknowledge the signing.'), findsOneWidget);
    expect(opened, 0);
    // The action sheet slides up from the bottom; let it arrive.
    await tester.pump(const Duration(milliseconds: 400));
    await tester.ensureVisible(find.byKey(const Key('session-attest-confirm')));
    await _settle(tester);
    await tester.tap(find.byKey(const Key('session-attest-confirm')));
    await _settle(tester);
    expect(opened, 1);
    await tester.pumpWidget(const SizedBox.shrink());
  });
}
