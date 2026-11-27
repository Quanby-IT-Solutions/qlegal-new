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

/// `WN-282` — the lobby's jurisdiction check is a check, not a label.
///
/// **What was wrong.** WIR-16's row read `/sessions/location/lobby-status`, a record of a
/// verification taken somewhere else, and nothing on this platform ever took one: there
/// was no location plugin, no permission in either manifest, and no call to
/// `/sessions/location/verify`. So the row said "We couldn't check this" for every mobile
/// user, forever — and `POST /sessions/join-token` calls `assertRecentAllowedLocation`,
/// which meant every mobile join on a server without `SESSION_DEV_RELAX_LOCATION` came
/// back `FORBIDDEN` and was drawn as "Your account doesn't have access to this."
///
/// The pipeline here is web's (`lobby-location-blocker.tsx`): VPN pre-check, position,
/// server verdict, in that order and after identity.
void main() {
  late SharedPreferences prefs;

  setUp(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    prefs = await SharedPreferences.getInstance();
  });

  group('WN282-T01 — a check that cannot pass does not draw a Join', () {
    late AppL10n l10n;
    setUpAll(() async {
      l10n = await AppL10n.delegate.load(AppLocale.english);
    });

    SessionReadiness withLocation(CheckResult location) => SessionReadiness(
      results: <CheckResult>[
        const CheckResult.passed(ReadinessCheck.camera),
        const CheckResult.passed(ReadinessCheck.microphone),
        const CheckResult.passed(ReadinessCheck.connection),
        const CheckResult.passed(ReadinessCheck.liveness),
        location,
      ],
      hasConfirmedSelfView: true,
      hasConfirmedAudio: true,
    );

    test('a refused jurisdiction blocks the join, as liveness does', () {
      final SessionReadiness outside = withLocation(
        const CheckResult(
          check: ReadinessCheck.location,
          state: CheckState.failed,
          failure: CheckFailure.outsideJurisdiction,
        ),
      );

      expect(outside.canJoin, isFalse);
      expect(outside.blockingFailure?.check, ReadinessCheck.location);
      expect(
        outside.joinBlockedReasonOf(l10n),
        l10n.vidReadinessBlockedBy(l10n.vidCheckLocation),
      );
    });

    test('and audio-only is no way around it', () {
      final SessionReadiness vpn = withLocation(
        const CheckResult(
          check: ReadinessCheck.location,
          state: CheckState.failed,
          failure: CheckFailure.behindVpn,
        ),
      );

      expect(
        vpn.canJoinAudioOnly,
        isFalse,
        reason: 'the same token, through the same gate',
      );
    });

    test('a check that could not run still never blocks', () {
      final SessionReadiness unknown = withLocation(
        const CheckResult.unknown(ReadinessCheck.location),
      );

      expect(unknown.canJoin, isTrue);
    });

    test('the refused permission gets its own line, not the microphone\'s', () {
      const CheckResult denied = CheckResult(
        check: ReadinessCheck.location,
        state: CheckState.failed,
        failure: CheckFailure.permissionDenied,
      );

      expect(denied.fixOf(l10n), l10n.vidFixLocationDenied);
      expect(denied.fixOf(l10n), isNot(l10n.vidFixMicrophoneDenied));
      expect(
        denied.needsSettings,
        isTrue,
        reason: 'SEC-10 — a refused permission recovers through Settings',
      );
    });

    test('services switched off is not the same as permission refused', () {
      const CheckResult off = CheckResult(
        check: ReadinessCheck.location,
        state: CheckState.failed,
        failure: CheckFailure.locationOff,
      );

      expect(off.fixOf(l10n), l10n.vidFixLocationOff);
      expect(
        off.needsSettings,
        isFalse,
        reason: "the app's own settings page does not carry that switch",
      );
    });
  });

  group('WN282-T02 — the lobby takes a position and submits it', () {
    Widget lobby(
      _Routes routes, {
      DeviceLocationProbe probe = const _InManila(),
      bool identityOutstanding = false,
    }) {
      final Dio dio = Dio()..httpClientAdapter = routes;
      return ProviderScope(
        overrides: [
          dioProvider.overrideWithValue(dio),
          connectivityProbeProvider.overrideWithValue(_OnlineProbe()),
          mediaDeviceProbeProvider.overrideWithValue(const _ProbesPass()),
          batteryProbeProvider.overrideWithValue(const _BatteryOk()),
          deviceLocationProbeProvider.overrideWithValue(probe),
          sharedPreferencesProvider.overrideWithValue(prefs),
          currentProfileProvider.overrideWith(
            (Ref ref) async => UserProfile(
              id: 'client-1',
              name: 'Maria Santos',
              email: 'maria@example.ph',
              identityStatus: IdentityStatus.verified,
              // The daily check is only asked for when the server says this user owes
              // one; without that the controller answers "not required" and the row
              // reports a pass (the same trap `WN-191`'s route test documents).
              dailyLivenessRequired: identityOutstanding,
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

    CheckResult? locationOf(WidgetTester tester) => tester
        .widget<SessionLobbyScreen>(find.byType(SessionLobbyScreen))
        .readiness
        .resultFor(ReadinessCheck.location);

    testWidgets('the coordinates reach the server, and the row passes', (
      WidgetTester tester,
    ) async {
      final _Routes routes = _Routes();
      await tester.pumpWidget(lobby(routes));
      await tester.pumpAndSettle();

      expect(
        routes.verified,
        isNotEmpty,
        reason: 'nothing on this platform ever posted a position',
      );
      expect(routes.verified.single['latitude'], closeTo(14.5995, 0.0001));
      expect(routes.verified.single['accuracyMeters'], 10);
      expect(locationOf(tester)?.state, CheckState.passed);
    });

    testWidgets('a VPN is answered without asking for a position at all', (
      WidgetTester tester,
    ) async {
      final _CountingProbe probe = _CountingProbe();
      await tester.pumpWidget(lobby(_Routes(isVpn: true), probe: probe));
      await tester.pumpAndSettle();

      expect(
        probe.asks,
        0,
        reason:
            'a user behind a VPN is refused whatever their phone says — the prompt '
            'would spend their one permission on a question that cannot help them',
      );
      expect(locationOf(tester)?.failure, CheckFailure.behindVpn);
    });

    testWidgets('a refused permission fails the row rather than the join', (
      WidgetTester tester,
    ) async {
      final _Routes routes = _Routes();
      await tester.pumpWidget(
        lobby(routes, probe: const _Refused(DeviceFixFailure.permissionDenied)),
      );
      await tester.pumpAndSettle();

      expect(locationOf(tester)?.failure, CheckFailure.permissionDenied);
      expect(routes.verified, isEmpty);
      expect(
        find.textContaining('Let the app see where you are'),
        findsOneWidget,
      );
    });

    testWidgets('nothing is asked for before identity has passed', (
      WidgetTester tester,
    ) async {
      final _CountingProbe probe = _CountingProbe();
      await tester.pumpWidget(
        lobby(
          _Routes(livenessVerified: false),
          probe: probe,
          identityOutstanding: true,
        ),
      );
      await tester.pumpAndSettle();

      expect(
        probe.asks,
        0,
        reason:
            'the liveness hand-off leaves the app, and a location prompt fired under '
            'it lands on a screen the user is no longer looking at',
      );
    });

    testWidgets('a fix too loose to rule on says what to do about it', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        lobby(_Routes(allowed: false, reason: 'gps_accuracy_low')),
      );
      await tester.pumpAndSettle();

      expect(
        locationOf(tester)?.failure,
        CheckFailure.locationUnavailable,
        reason:
            'mapped to unknown this read "We couldn\'t check this" over a Join that '
            'stops the user anyway — and it is the answer an approximate-location grant '
            'produces every time',
      );
      expect(find.textContaining('Move near a window'), findsOneWidget);
    });

    testWidgets('the join is refused here rather than by the token', (
      WidgetTester tester,
    ) async {
      final _Routes routes = _Routes(
        allowed: false,
        reason: 'outside_philippines',
      );
      await tester.pumpWidget(lobby(routes));
      await tester.pumpAndSettle();

      final SessionLobbyScreen screen = tester.widget<SessionLobbyScreen>(
        find.byType(SessionLobbyScreen),
      );
      screen.onConfirmSelfView();
      screen.onConfirmAudio();
      await tester.pumpAndSettle();
      screen.onJoin();
      await tester.pumpAndSettle();

      expect(
        routes.called.any((String p) => p.endsWith('/sessions/join-token')),
        isFalse,
        reason:
            'the server would refuse the token and the app would print "your account '
            "doesn't have access to this\", which is about the wrong thing",
      );
    });
  });
}

/// A phone in Manila, to ten metres.
class _InManila implements DeviceLocationProbe {
  const _InManila();

  @override
  Future<DeviceFixOutcome> fix() async => const DeviceFixOutcome.found(
    DeviceFix(latitude: 14.5995, longitude: 120.9842, accuracyMeters: 10),
  );

  @override
  Future<bool> openLocationSettings() async => true;
}

/// Counts how often it was asked — which is the assertion, for the two cases where it
/// must not be asked at all.
class _CountingProbe implements DeviceLocationProbe {
  int asks = 0;

  @override
  Future<DeviceFixOutcome> fix() async {
    asks++;
    return const DeviceFixOutcome.found(
      DeviceFix(latitude: 14.5995, longitude: 120.9842),
    );
  }

  @override
  Future<bool> openLocationSettings() async => true;
}

class _Refused implements DeviceLocationProbe {
  const _Refused(this.failure);

  final DeviceFixFailure failure;

  @override
  Future<DeviceFixOutcome> fix() async => DeviceFixOutcome.failed(failure);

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

class _Routes implements HttpClientAdapter {
  _Routes({
    this.isVpn = false,
    this.allowed = true,
    this.reason = 'in_philippines',
    this.livenessVerified = true,
  });

  final bool isVpn;
  final bool allowed;
  final String reason;
  final bool livenessVerified;

  final List<String> called = <String>[];

  /// Every body posted to `/sessions/location/verify`.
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
        '{"isVerified":$livenessVerified,"verifiedAt":null,"transactionId":null}',
      final String p when p.endsWith('/sessions/location/vpn-check') =>
        '{"checked":true,"isVpn":$isVpn}',
      final String p when p.endsWith('/sessions/location/verify') =>
        '{"allowed":$allowed,"reason":"$reason"}',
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
