import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_route.dart';
import 'package:mobile/services/api/api_client.dart';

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
  });

  final bool livenessVerified;
  final String lobbyKind;
  final List<String> called = <String>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    called.add(options.path);
    final String body = switch (options.path) {
      final String p when p.endsWith('/sessions/liveness/status') =>
        '{"isVerified":$livenessVerified,"verifiedAt":null,"transactionId":null}',
      final String p when p.endsWith('/sessions/liveness/start') =>
        '{"redirectUrl":"https://provider.example/check","transactionId":"tx-1",'
            '"workflowId":"workflow_liveness"}',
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
  Widget lobby(_Routes routes) {
    final Dio dio = Dio()..httpClientAdapter = routes;
    return ProviderScope(
      overrides: [
        dioProvider.overrideWithValue(dio),
        mediaDeviceProbeProvider.overrideWithValue(const _ProbesPass()),
        batteryProbeProvider.overrideWithValue(const _BatteryOk()),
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
}
