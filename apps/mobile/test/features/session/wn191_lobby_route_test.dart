import 'dart:typed_data';
import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/liveness/data/hosted_check_opener.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_route.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_screen.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

/// `WN-191` — the lobby is joined to the identity check the server requires.
///
/// **A route-level test, because the parts were never the problem.** Seven times this
/// session a feature was built, unit-tested and wired to nothing; the lobby had no
/// route-level test at all, which is how it shipped running four checks while the server
/// demanded a fifth. These assertions pump the real route over a fake network and watch
/// which endpoints it actually calls.
///
/// **`WN-278` repointed it at the endpoint the gate actually reads.** Asking was never
/// enough: `WN-191` wired this row to `/sessions/liveness/status`, which answers for
/// `liveness_validations` — a pass per user *per appointment*. `lobbyCheck` calls
/// `assertAppointmentLivenessOk(mode: "daily")` for an ENP or a client and consults
/// `daily_liveness_validations` alone; the appointment-scoped table is for guests on an
/// invite token, and mobile never sends one. So the check this screen ran could not
/// satisfy the gate it was run for, and the endpoint assertions below are the point of the
/// file rather than decoration.
///
/// The attempt's survival across the browser hand-off moved out with it: that is
/// `DailyLivenessGate`'s job now, and `test/features/liveness/wn278_daily_liveness_test.dart`
/// owns those assertions. A route that no longer holds the attempt cannot be the place
/// they are made.
class _Routes implements HttpClientAdapter {
  _Routes({
    this.livenessVerified = false,
    this.lobbyKind = 'identity_required',
    this.scheduledAt = '2026-11-04T06:30:00.000Z',
    this.durationMinutes = 90,
  });

  final bool livenessVerified;
  final String lobbyKind;

  /// What the ENP scheduled, as `AppointmentSchema.scheduledAt` sends it (`WN-244`).
  /// 06:30Z is 2:30 PM in Manila, which is what the lobby must print.
  final String? scheduledAt;
  final int? durationMinutes;

  final List<String> called = <String>[];

  /// Every body posted to `/sessions/liveness/daily/complete`, so a test can say *which*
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
    if (options.path.endsWith('/sessions/liveness/daily/complete')) {
      completed.add(options.data);
    }
    final String body = switch (options.path) {
      final String p when p.endsWith('/sessions/liveness/daily/status') =>
        '{"isVerified":$livenessVerified,"verifiedAt":null,"transactionId":null}',
      final String p when p.endsWith('/sessions/liveness/daily/start') =>
        '{"redirectUrl":"https://provider.example/check","transactionId":"tx-1",'
            '"workflowId":"workflow_liveness"}',
      final String p when p.endsWith('/sessions/liveness/daily/complete') =>
        '{"transactionId":"tx-1","status":"VERIFIED","decision":{"isLive":true,'
            '"actionPassed":true,"isApproved":true,"message":"","qualityIssues":[],'
            '"liveFaceValue":"yes","summaryAction":"pass"}}',
      final String p when p.endsWith('/sessions/lobby-check') =>
        '{"kind":"$lobbyKind","detail":"Complete today\'s liveness check on your Profile before joining."}',
      // The appointment the lobby is the lobby for (`WN-244`). `enpId` deliberately does
      // not match `/profile/me`, so this viewer is the client rather than the host.
      final String p when p.endsWith('/appointments/appt-1') =>
        '{"id":"appt-1","enpId":"enp-9","status":"confirmed","canStart":true'
            '${scheduledAt == null ? '' : ',"scheduledAt":"$scheduledAt"'}'
            '${durationMinutes == null ? '' : ',"durationMinutes":$durationMinutes'}}',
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

class _ControlledMedia implements MediaDeviceProbe {
  final cameraAnswer = Completer<CheckResult>();
  int cameras = 0;
  int microphones = 0;
  @override
  Future<CheckResult> camera() {
    cameras++;
    return cameraAnswer.future;
  }

  @override
  Future<CheckResult> microphone() async {
    microphones++;
    return const CheckResult.passed(ReadinessCheck.microphone);
  }

  @override
  Future<bool> openSettings() async => true;
}

class _OnlineProbe implements ConnectivityProbe {
  @override
  Future<bool> isReachable() async => true;
  @override
  Future<Reachability> probe() async => Reachability.reachable;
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

  Widget lobby(_Routes routes, {MediaDeviceProbe media = const _ProbesPass()}) {
    final Dio dio = Dio()..httpClientAdapter = routes;
    return ProviderScope(
      overrides: [
        dioProvider.overrideWithValue(dio),
        connectivityProbeProvider.overrideWithValue(_OnlineProbe()),
        mediaDeviceProbeProvider.overrideWithValue(media),
        batteryProbeProvider.overrideWithValue(const _BatteryOk()),
        sharedPreferencesProvider.overrideWithValue(prefs),
        hostedCheckOpenerProvider.overrideWithValue(openHostedCheck),
        // **The requirement is the server's, and the controller reads it off the
        // profile.** `currentProfile` is derived from the session, and this test has no
        // session — so without this the controller answers `notRequired`, the row reports
        // a pass, and every assertion below would be made about a check that was never
        // asked for.
        currentProfileProvider.overrideWith(
          (Ref ref) async => const UserProfile(
            id: 'u1',
            name: 'Maria Santos',
            email: 'maria@example.ph',
            identityStatus: IdentityStatus.verified,
            dailyLivenessRequired: true,
            dailyLivenessComplete: false,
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

  testWidgets(
    'serializes media prompts and rechecks after returning from Settings',
    (tester) async {
      final media = _ControlledMedia();
      await tester.pumpWidget(lobby(_Routes(), media: media));
      await tester.pump();
      // IEN-1: the lobby reads the appointment before it starts any check, so the first
      // prompt arrives one read later than it used to.
      await tester.pump(const Duration(milliseconds: 10));
      expect(media.cameras, 1);
      expect(media.microphones, 0);
      media.cameraAnswer.complete(
        const CheckResult.passed(ReadinessCheck.camera),
      );
      await tester.pumpAndSettle();
      expect(media.microphones, 1);
      final screen = tester.widget<SessionLobbyScreen>(
        find.byType(SessionLobbyScreen),
      );
      screen.onOpenSettings!();
      await tester.pump();
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pumpAndSettle();
      expect(media.cameras, 2);
      expect(media.microphones, 2);
    },
  );

  /// `WN-244` — the ready screen states the schedule the ENP set.
  ///
  /// **The defect was a fallback.** `AppRoutes.sessionLobbyFor` carries only an
  /// appointment id, nothing ever passed `scheduledAt`, and the route filled the gap with
  /// `DateTime.now()` — so "Your notary session is ready!" sat above today's date and the
  /// current clock time for every user who opened the lobby, whatever the ENP had booked.
  /// The appointment read that knows the answer was already being made, for the ENP only,
  /// and its schedule was parsed away.
  group('WN244-T01 — the lobby shows the ENP\'s schedule', () {
    testWidgets('it reads the appointment and prints its date and time', (
      WidgetTester tester,
    ) async {
      final _Routes routes = _Routes(lobbyKind: 'ok', livenessVerified: true);
      await tester.pumpWidget(lobby(routes));
      await tester.pumpAndSettle();

      expect(
        routes.called.any((String p) => p.endsWith('/appointments/appt-1')),
        isTrue,
        reason:
            'this read only ever ran for the ENP, so a client\'s lobby knew nothing about '
            'the booking it was the lobby for',
      );

      // 2026-11-04T06:30Z in Manila wall-clock. Through `PhFormats` rather than as
      // literals: its time carries CLDR's narrow no-break space before AM/PM, and a test
      // that hard-coded a plain one would pass only by accident.
      final DateTime booked = DateTime.utc(2026, 11, 4, 6, 30);
      expect(find.text(PhFormats.date(booked)), findsOneWidget);
      expect(find.text(PhFormats.time(booked)), findsOneWidget);
      expect(
        PhFormats.time(booked).startsWith('2:30'),
        isTrue,
        reason: 'Manila is UTC+8, so 06:30Z is half past two in the afternoon',
      );
    });

    testWidgets('the current time is never shown as the booking', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        lobby(_Routes(lobbyKind: 'ok', livenessVerified: true)),
      );
      await tester.pumpAndSettle();

      final DateTime now = DateTime.now();
      expect(
        find.text(PhFormats.time(now)),
        findsNothing,
        reason: 'the clock is not a schedule',
      );
      final SessionLobbyScreen screen = tester.widget<SessionLobbyScreen>(
        find.byType(SessionLobbyScreen),
      );
      expect(screen.scheduledAt, DateTime.utc(2026, 11, 4, 6, 30));
      expect(screen.durationMinutes, 90);
    });

    testWidgets('the length the ENP booked replaces the generic estimate', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        lobby(_Routes(lobbyKind: 'ok', livenessVerified: true)),
      );
      await tester.pumpAndSettle();

      expect(
        find.text(
          l10n.vidLobbyBookedFor(ConsultationDuration.labelOf(l10n, 90)),
        ),
        findsOneWidget,
      );
      expect(
        ConsultationDuration.labelOf(l10n, 90),
        '1 hour 30 minutes',
        reason: 'not "1 hours 30 minutes" (`WN-244`)',
      );
      expect(
        find.text(l10n.vidLobbyDuration),
        findsNothing,
        reason:
            'the 10-15 minute estimate describes a notarisation, and was shown over a '
            '90-minute consultation too',
      );
    });

    testWidgets('an unreadable schedule omits the line, and still opens', (
      WidgetTester tester,
    ) async {
      // A lobby that refused to open because a date could not be read would trade a
      // missing line for a missing session.
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        lobby(
          _Routes(
            lobbyKind: 'ok',
            livenessVerified: true,
            scheduledAt: null,
            durationMinutes: null,
          ),
        ),
      );
      await tester.pumpAndSettle();

      final SessionLobbyScreen screen = tester.widget<SessionLobbyScreen>(
        find.byType(SessionLobbyScreen),
      );
      expect(screen.scheduledAt, isNull);
      expect(find.byType(SessionLobbyScreen), findsOneWidget);
      expect(find.text(l10n.vidLobbyTitle), findsOneWidget);
      expect(
        find.text(l10n.vidLobbyDuration),
        findsOneWidget,
        reason: 'with no stated length the generic estimate is the honest line',
      );
    });
  });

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
          (String p) => p.endsWith('/sessions/liveness/daily/status'),
        ),
        isTrue,
        reason: 'the lobby ran four checks and the server demanded a fifth',
      );
      expect(
        routes.called.any(
          (String p) => p.endsWith('/sessions/liveness/status'),
        ),
        isFalse,
        reason:
            'the appointment-scoped table is read for guests on an invite token; a '
            'pass written there can never satisfy this gate',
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
        routes.called.any(
          (String p) => p.endsWith('/sessions/liveness/daily/start'),
        ),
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
