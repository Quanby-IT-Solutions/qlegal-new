import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/device_location.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_route.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_screen.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

/// `WN-296` — a VPN switched on inside the lobby is noticed there.
///
/// **Reported from a device:** *"i am already on the notary session lobby and then i turned
/// on the vpn on the where you are it shows ready even i press check again still says
/// ready but when i go back to home screen and join again lobby it now says need attention
/// turn off your vpn."*
///
/// Two faults, and the second is not cosmetic.
///
/// **Check again read the record instead of running the check.** `_runChecks` resolved the
/// location row through `locationStatus` — `GET /sessions/location/lobby-status`, the row
/// the server already holds — and that row was written before the user touched anything.
/// So it answered Ready about a verification taken before the tunnel existed. Leaving and
/// returning worked precisely because a fresh screen has no row to trust and runs the real
/// pipeline, which begins with the VPN pre-check.
///
/// **And Join trusted the same row.** `_hasFreshLocation` treats a pass as good for three
/// minutes and the server's own window is five, so a client could clear the check, switch a
/// VPN on, and press Join inside the window — `assertRecentAllowedLocation` reads the
/// stored row, which is allowed and recent, and the session opens behind the tunnel. The
/// position in that row is still true; what changed is whether it may be believed.
void main() {
  late SharedPreferences prefs;

  setUp(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    prefs = await SharedPreferences.getInstance();
  });

  Widget lobby(_Routes routes, {DeviceLocationProbe? probe}) {
    final Dio dio = Dio()..httpClientAdapter = routes;
    return ProviderScope(
      overrides: [
        dioProvider.overrideWithValue(dio),
        connectivityProbeProvider.overrideWithValue(_OnlineProbe()),
        mediaDeviceProbeProvider.overrideWithValue(const _ProbesPass()),
        batteryProbeProvider.overrideWithValue(const _BatteryOk()),
        deviceLocationProbeProvider.overrideWithValue(
          probe ?? const _InManila(),
        ),
        sharedPreferencesProvider.overrideWithValue(prefs),
        currentProfileProvider.overrideWith(
          (Ref ref) async => const UserProfile(
            id: 'client-1',
            name: 'Maria Santos',
            email: 'maria@example.ph',
            identityStatus: IdentityStatus.verified,
          ),
        ),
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

  SessionLobbyScreen screenOf(WidgetTester tester) =>
      tester.widget<SessionLobbyScreen>(find.byType(SessionLobbyScreen));

  CheckResult? locationOf(WidgetTester tester) =>
      screenOf(tester).readiness.resultFor(ReadinessCheck.location);

  /// Both confirmations, then Join — through the screen's own callbacks.
  ///
  /// The route is what is under test here, not the button geometry: `WIR-16` already
  /// covers which control is drawn when, and the two confirmations are a precondition of
  /// Join rather than the subject of this file.
  Future<void> join(WidgetTester tester) async {
    screenOf(tester).onConfirmSelfView();
    await tester.pump();
    screenOf(tester).onConfirmAudio();
    await tester.pump();
    screenOf(tester).onJoin();
    await tester.pumpAndSettle();
  }

  group('WN296-T01 — Check again checks', () {
    testWidgets('a VPN turned on after the pass is caught by the button', (
      WidgetTester tester,
    ) async {
      final _Routes routes = _Routes();
      await tester.pumpWidget(lobby(routes));
      await tester.pumpAndSettle();
      expect(locationOf(tester)?.state, CheckState.passed);

      // The reported sequence, exactly: the check has passed, and now the tunnel comes up.
      routes.isVpn = true;
      await tester.tap(find.byIcon(Icons.refresh));
      await tester.pumpAndSettle();

      expect(
        locationOf(tester)?.failure,
        CheckFailure.behindVpn,
        reason:
            'the row said Ready because it was reading a verification taken before the '
            'tunnel existed',
      );
    });

    testWidgets('and it takes a position again rather than reading the row', (
      WidgetTester tester,
    ) async {
      final _Routes routes = _Routes();
      final _CountingProbe probe = _CountingProbe();
      await tester.pumpWidget(lobby(routes, probe: probe));
      await tester.pumpAndSettle();
      final int firstFix = probe.asks;
      final int firstVerify = routes.verified.length;

      await tester.tap(find.byIcon(Icons.refresh));
      await tester.pumpAndSettle();

      expect(
        probe.asks,
        greaterThan(firstFix),
        reason: 'the freshness window must not make an explicit press a no-op',
      );
      expect(
        routes.verified.length,
        greaterThan(firstVerify),
        reason:
            'the server verdict is the only one that counts, and a stored row is not it',
      );
    });

    testWidgets('a pass that is still a pass stays one', (
      WidgetTester tester,
    ) async {
      final _Routes routes = _Routes();
      await tester.pumpWidget(lobby(routes));
      await tester.pumpAndSettle();

      await tester.tap(find.byIcon(Icons.refresh));
      await tester.pumpAndSettle();

      expect(locationOf(tester)?.state, CheckState.passed);
      expect(tester.takeException(), isNull);
    });
  });

  group('WN296-T02 — and so does Join', () {
    testWidgets('a VPN inside the freshness window does not get a token', (
      WidgetTester tester,
    ) async {
      final _Routes routes = _Routes();
      await tester.pumpWidget(lobby(routes));
      await tester.pumpAndSettle();
      expect(locationOf(tester)?.state, CheckState.passed);

      // No Check again this time: straight to Join, inside the three minutes the pass is
      // treated as good for. This is the path that opened a notarial session behind a
      // tunnel.
      routes.isVpn = true;
      await join(tester);

      expect(
        routes.called.where((String p) => p.endsWith('/sessions/join-token')),
        isEmpty,
        reason: 'the token was minted against a row written before the tunnel',
      );
      expect(locationOf(tester)?.failure, CheckFailure.behindVpn);
    });

    testWidgets('and asking costs one request, not another position', (
      WidgetTester tester,
    ) async {
      final _Routes routes = _Routes();
      final _CountingProbe probe = _CountingProbe();
      await tester.pumpWidget(lobby(routes, probe: probe));
      await tester.pumpAndSettle();
      final int afterChecks = probe.asks;

      await join(tester);

      expect(
        probe.asks,
        afterChecks,
        reason:
            'a position does not change in three minutes and a GPS fix on the Join press '
            'is a wait the user feels — only the VPN is re-asked',
      );
    });
  });
}

/// The lobby's routes, with a VPN that can come up mid-session.
class _Routes implements HttpClientAdapter {
  _Routes();

  /// Settable, which is the whole point: the reported sequence is a tunnel appearing
  /// *after* the check passed.
  bool isVpn = false;

  final List<String> called = <String>[];
  final List<Map<String, Object?>> verified = <Map<String, Object?>>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    called.add(options.path);
    if (options.path.endsWith('/sessions/location/verify')) {
      final Object? data = options.data;
      if (data is Map<String, Object?>) verified.add(data);
    }
    final String body = switch (options.path) {
      final String p when p.endsWith('/sessions/liveness/daily/status') =>
        '{"isVerified":true,"verifiedAt":null,"transactionId":null}',
      final String p when p.endsWith('/sessions/location/vpn-check') =>
        '{"checked":true,"isVpn":$isVpn}',
      final String p when p.endsWith('/sessions/location/verify') =>
        isVpn
            ? '{"allowed":false,"reason":"vpn_detected"}'
            : '{"allowed":true,"reason":"in_philippines"}',
      final String p when p.endsWith('/sessions/location/lobby-status') =>
        // The row the server already holds: written on the first pass, and still saying
        // so. This is the answer the lobby used to show for a Check again.
        '{"verified":true,"result":{"allowed":true,"reason":"in_philippines"}}',
      final String p when p.endsWith('/sessions/lobby-check') =>
        '{"kind":"ok","livekitRoomName":"qlegal-apt-1","displayName":"Maria",'
            '"participantRole":"client"}',
      final String p when p.endsWith('/appointments/appt-1') =>
        '{"id":"appt-1","enpId":"enp-9","status":"in_session","canStart":true,'
            '"scheduledAt":"2026-11-04T06:30:00.000Z"}',
      final String p when p.endsWith('/profile/me') => '{"id":"client-1"}',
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

class _InManila implements DeviceLocationProbe {
  const _InManila();

  @override
  Future<DeviceFixOutcome> fix() async => const DeviceFixOutcome.found(
    DeviceFix(latitude: 14.5995, longitude: 120.9842, accuracyMeters: 10),
  );

  @override
  Future<bool> openLocationSettings() async => true;
}

class _CountingProbe implements DeviceLocationProbe {
  int asks = 0;

  @override
  Future<DeviceFixOutcome> fix() async {
    asks++;
    return const DeviceFixOutcome.found(
      DeviceFix(latitude: 14.5995, longitude: 120.9842, accuracyMeters: 10),
    );
  }

  @override
  Future<bool> openLocationSettings() async => true;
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

class _OnlineProbe implements ConnectivityProbe {
  @override
  Future<bool> isReachable() async => true;

  @override
  Future<Reachability> probe() async => Reachability.reachable;
}
