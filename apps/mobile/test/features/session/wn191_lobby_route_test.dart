import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/data/pending_liveness_store.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_route.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

/// `WN-191` — the lobby is joined to the identity check the server requires.
///
/// **A route-level test, because the parts were never the problem.** Seven times this
/// session a feature was built, unit-tested and wired to nothing; the lobby had no
/// route-level test at all, which is how it shipped running four checks while the server
/// demanded a fifth. These assertions pump the real route over a fake network and watch
/// which endpoints it actually calls.
class _Routes implements HttpClientAdapter {
  _Routes({
    this.livenessVerified = false,
    this.lobbyKind = 'identity_required',
    this.completeFails = false,
  });

  final bool livenessVerified;
  final String lobbyKind;

  /// The provider has not finished, so `complete` answers with an error rather than a
  /// verdict — what a user who glances back at the app mid-check actually produces.
  final bool completeFails;

  final List<String> called = <String>[];

  /// Every body posted to `/sessions/liveness/complete`, so a test can say *which*
  /// attempt was finished rather than only that one was.
  final List<Object?> completed = <Object?>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    called.add(options.path);
    if (options.path.endsWith('/sessions/liveness/complete')) {
      completed.add(options.data);
      if (completeFails) {
        return ResponseBody.fromString(
          '{"message":"Transaction is still in progress"}',
          409,
          headers: <String, List<String>>{
            Headers.contentTypeHeader: <String>[Headers.jsonContentType],
          },
        );
      }
    }
    final String body = switch (options.path) {
      final String p when p.endsWith('/sessions/liveness/status') =>
        '{"isVerified":$livenessVerified,"verifiedAt":null,"transactionId":null}',
      final String p when p.endsWith('/sessions/liveness/start') =>
        '{"redirectUrl":"https://provider.example/check","transactionId":"tx-1",'
            '"workflowId":"workflow_liveness"}',
      final String p when p.endsWith('/sessions/liveness/complete') =>
        '{"transactionId":"tx-1","status":"VERIFIED","decision":{"isLive":true,'
            '"actionPassed":true,"isApproved":true,"message":"","qualityIssues":[],'
            '"liveFaceValue":"yes","summaryAction":"pass"}}',
      final String p when p.endsWith('/sessions/lobby-check') =>
        '{"kind":"$lobbyKind","detail":"Complete the session liveness check in the lobby."}',
      _ => '{}',
    };
    return ResponseBody.fromString(
      body,
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

class _ProbesPass implements MediaDeviceProbe {
  const _ProbesPass();
  @override
  Future<CheckResult> camera() async =>
      const CheckResult.passed(ReadinessCheck.camera);
  @override
  Future<CheckResult> microphone() async =>
      const CheckResult.passed(ReadinessCheck.microphone);
  @override
  Future<bool> openSettings() async => true;
}

class _BatteryOk implements BatteryProbe {
  const _BatteryOk();
  @override
  Future<CheckResult> level() async =>
      const CheckResult.passed(ReadinessCheck.battery);
}

void main() {
  late SharedPreferences prefs;

  /// Records what the lobby asked to open, and reports that it opened — so the attempt is
  /// held exactly as it would be on a device, without a plugin in the test.
  final List<Uri> opened = <Uri>[];
  Future<bool> openHostedCheck(
    Uri uri, {
    LaunchMode mode = LaunchMode.platformDefault,
  }) async {
    opened.add(uri);
    return true;
  }

  setUp(() async {
    opened.clear();
    SharedPreferences.setMockInitialValues(<String, Object>{});
    prefs = await SharedPreferences.getInstance();
  });

  Widget lobby(_Routes routes) {
    final Dio dio = Dio()..httpClientAdapter = routes;
    return ProviderScope(
      overrides: [
        dioProvider.overrideWithValue(dio),
        mediaDeviceProbeProvider.overrideWithValue(const _ProbesPass()),
        batteryProbeProvider.overrideWithValue(const _BatteryOk()),
        sharedPreferencesProvider.overrideWithValue(prefs),
        hostedCheckOpenerProvider.overrideWithValue(openHostedCheck),
      ],
      child: MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: const SessionLobbyRoute(appointmentId: 'appt-1'),
      ),
    );
  }

  group('WN191-T01 — the lobby asks about identity', () {
    testWidgets('the liveness endpoint is actually called', (
      WidgetTester tester,
    ) async {
      // The whole defect: the server required a per-appointment liveness pass and the
      // lobby never asked for one, so every client was refused with no stated cause.
      final _Routes routes = _Routes();
      await tester.pumpWidget(lobby(routes));
      await tester.pumpAndSettle();

      expect(
        routes.called.any(
          (String p) => p.endsWith('/sessions/liveness/status'),
        ),
        isTrue,
        reason: 'the lobby ran four checks and the server demanded a fifth',
      );
    });

    testWidgets('an unmet check is shown on the screen', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(lobby(_Routes()));
      await tester.pumpAndSettle();
      expect(find.text('Identity check'), findsOneWidget);
      expect(find.text('Verify my identity'), findsOneWidget);
    });

    testWidgets('a passed check offers no busywork', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        lobby(_Routes(livenessVerified: true, lobbyKind: 'ok')),
      );
      await tester.pumpAndSettle();
      expect(find.text('Identity check'), findsOneWidget);
      expect(
        find.text('Verify my identity'),
        findsNothing,
        reason: 'a check already passed is not a task to hand back to the user',
      );
    });

    testWidgets('tapping it starts the provider, not the join', (
      WidgetTester tester,
    ) async {
      final _Routes routes = _Routes();
      await tester.pumpWidget(lobby(routes));
      await tester.pumpAndSettle();

      await tester.ensureVisible(find.text('Verify my identity'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Verify my identity'));
      await tester.pumpAndSettle();

      expect(
        routes.called.any((String p) => p.endsWith('/sessions/liveness/start')),
        isTrue,
      );
      expect(
        routes.called.any((String p) => p.endsWith('/sessions/join-token')),
        isFalse,
        reason: 'no token is minted for a gate that has not passed',
      );
    });
  });

  group('WN191-T02 — an attempt outlives the browser', () {
    testWidgets('starting the check records it where a restart can find it', (
      WidgetTester tester,
    ) async {
      // The attempt lived in a `State` field, and the hosted check runs in a browser over
      // a backgrounded app that Android is free to kill. Held only in memory, the id died
      // with the process — and only `complete` promotes the server's pending row to a
      // pass, so the user's successful selfie was discarded.
      await tester.pumpWidget(lobby(_Routes()));
      await tester.pumpAndSettle();

      await tester.ensureVisible(find.text('Verify my identity'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Verify my identity'));
      await tester.pumpAndSettle();

      expect(
        opened,
        hasLength(1),
        reason: 'the provider must actually be opened',
      );
      expect(
        PrefsPendingLivenessStore(prefs).read('appt-1'),
        'tx-1',
        reason:
            'an attempt only the running process knows about is one a killed '
            'process loses',
      );
    });

    testWidgets('the attempt belongs to one appointment', (
      WidgetTester tester,
    ) async {
      // Liveness is per appointment. Completing this transaction against a different
      // session would claim a pass the server never granted for it.
      await tester.pumpWidget(lobby(_Routes()));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('Verify my identity'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Verify my identity'));
      await tester.pumpAndSettle();

      expect(PrefsPendingLivenessStore(prefs).read('appt-2'), isNull);
    });

    testWidgets('a cold start finishes the attempt it comes back to', (
      WidgetTester tester,
    ) async {
      // The case with no lifecycle event to hang off: the process was killed while the
      // browser had the screen, so nothing was ever paused and nothing resumes. Without
      // this the outstanding attempt is never collected at all.
      await PrefsPendingLivenessStore(
        prefs,
      ).write(appointmentId: 'appt-1', transactionId: 'tx-1');

      final _Routes routes = _Routes();
      await tester.pumpWidget(lobby(routes));
      await tester.pumpAndSettle();

      expect(
        routes.completed,
        hasLength(1),
        reason:
            'the selfie passed at the provider and the server was never told',
      );
      expect(routes.completed.single, containsPair('transactionId', 'tx-1'));
      expect(
        PrefsPendingLivenessStore(prefs).read('appt-1'),
        isNull,
        reason:
            'an answered attempt is finished, and must not be completed twice',
      );
    });

    testWidgets('an attempt still in flight is kept, not thrown away', (
      WidgetTester tester,
    ) async {
      // A user who glances back at the app mid-check used to discard their own result:
      // the id was cleared whatever the server said, so the real return moments later had
      // nothing left to complete.
      await PrefsPendingLivenessStore(
        prefs,
      ).write(appointmentId: 'appt-1', transactionId: 'tx-1');

      await tester.pumpWidget(lobby(_Routes(completeFails: true)));
      await tester.pumpAndSettle();

      expect(
        PrefsPendingLivenessStore(prefs).read('appt-1'),
        'tx-1',
        reason: 'the provider is still working; the attempt is not over',
      );
    });
  });
}
