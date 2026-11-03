import 'dart:async';
import 'dart:typed_data';

import 'package:clock/clock.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/lobby_preview.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_route.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_screen.dart';
import 'package:mobile/features/session/presentation/widgets/session_lobby_sections.dart';

/// `WN-280` — the lobby's two confirmations now have something behind them.
///
/// **The defect this pins.** FR-VID-02 asks "Can you see yourself?" and "can we hear
/// you?", and the screen drew the questions and the buttons and nothing else: no preview,
/// no meter, nothing listening. Both answers were the user's guess about equipment the app
/// had never shown them — and the requirement exists precisely so that the first anyone
/// learns of a dead microphone is not the notary asking why they are silent.
void main() {
  // MQA-10, iOS 11/3: the notary's lobby said "your notary will tell you" and "if your
  // notary cannot hear you". The host is told about their client.
  group('the notes under a test that could not run, for each side', () {
    late AppL10n l10n;
    setUpAll(() async => l10n = await AppL10n.delegate.load(AppLocale.english));
    const LobbyDeviceCheck ran = LobbyDeviceCheck(hasRun: true);

    test('the client hears about their notary', () {
      expect(ran.cameraNoteOf(l10n), l10n.vidSelfViewUnavailable);
      expect(ran.audioNoteOf(l10n), l10n.vidAudioTestUnavailable);
      expect(ran.cameraNoteOf(l10n), contains('your notary'));
    });

    test('the host hears about their client', () {
      expect(
        ran.cameraNoteOf(l10n, isHost: true),
        l10n.vidSelfViewUnavailableHost,
      );
      expect(
        ran.audioNoteOf(l10n, isHost: true),
        l10n.vidAudioTestUnavailableHost,
      );
      for (final String? note in <String?>[
        ran.cameraNoteOf(l10n, isHost: true),
        ran.audioNoteOf(l10n, isHost: true),
      ]) {
        expect(note, contains('your client'));
        expect(note, isNot(contains('your notary')));
      }
    });

    test('before the test has run there is no note for either side', () {
      expect(LobbyDeviceCheck.none.cameraNoteOf(l10n, isHost: true), isNull);
      expect(LobbyDeviceCheck.none.audioNoteOf(l10n, isHost: true), isNull);
    });
  });

  group('WN280-T01 — the test reports what it found, and never guesses', () {
    test('a device that cannot be opened is unavailable, not a pass', () async {
      // No camera and no microphone on the machine the suite runs on: opening either
      // throws, and the honest answer is that the test could not run.
      final LiveKitLobbyPreview preview = LiveKitLobbyPreview();
      await preview.start();

      expect(preview.state.phase, LobbyPreviewPhase.unavailable);
      expect(preview.state.hasCamera, isFalse);
      expect(preview.state.hasMicrophone, isFalse);
      expect(preview.state.hasHeardVoice, isFalse);
    });

    test('stopping hands the devices back and clears what was shown', () async {
      final LiveKitLobbyPreview preview = LiveKitLobbyPreview();
      await preview.start();
      await preview.stop();

      expect(preview.state.phase, LobbyPreviewPhase.idle);
      expect(preview.state.camera, isNull);
      expect(preview.state.level, 0);
    });
  });

  group('WN280-T02 — the meter answers the question the screen asks', () {
    test('a quiet room is not somebody speaking', () {
      final LiveKitLobbyPreview preview = LiveKitLobbyPreview();
      preview.handleBands(<Object?>[0.01, 0.02, 0.0]);

      expect(preview.state.level, closeTo(0.02, 0.0001));
      expect(
        preview.state.hasHeardVoice,
        isFalse,
        reason: 'room noise must not answer "can we hear you?" for the user',
      );
    });

    test('a voice is heard, and stays heard through the pause after it', () {
      final LiveKitLobbyPreview preview = LiveKitLobbyPreview();
      preview.handleBands(<Object?>[0.4]);
      expect(preview.state.hasHeardVoice, isTrue);

      preview.handleBands(<Object?>[0.0]);
      expect(
        preview.state.hasHeardVoice,
        isTrue,
        reason: 'the answer is about the microphone, not about this instant',
      );
    });

    test(
      'a band beyond the scale is clamped rather than drawn off the top',
      () {
        final LiveKitLobbyPreview preview = LiveKitLobbyPreview();
        preview.handleBands(<Object?>[4.2, 'not a number', null]);

        expect(preview.state.level, 1);
      },
    );

    test('frames arrive a hundred a second and the screen does not', () async {
      final LiveKitLobbyPreview preview = LiveKitLobbyPreview();
      final List<LobbyPreviewState> seen = <LobbyPreviewState>[];
      final sub = preview.changes.listen(seen.add);
      addTearDown(sub.cancel);

      DateTime now = DateTime.utc(2026, 10, 6, 9);
      await withClock(Clock(() => now), () async {
        preview.handleBands(<Object?>[0.01]);
        now = now.add(const Duration(milliseconds: 10));
        preview.handleBands(<Object?>[0.02]);
        now = now.add(const Duration(milliseconds: 10));
        preview.handleBands(<Object?>[0.03]);
        // A first voice is an answer, not an animation, and is never held back.
        preview.handleBands(<Object?>[0.6]);
        await Future<void>.delayed(Duration.zero);
      });

      expect(seen.length, 2, reason: 'one meter frame, then the answer');
      expect(seen.last.hasHeardVoice, isTrue);
    });
  });

  group('WN280-T03 — what the two cards say', () {
    late AppL10n l10n;
    setUpAll(() async {
      l10n = await AppL10n.delegate.load(AppLocale.english);
    });

    test('nothing tested claims nothing', () {
      const LobbyDeviceCheck none = LobbyDeviceCheck.none;
      expect(none.cameraNoteOf(l10n), isNull);
      expect(none.audioNoteOf(l10n), isNull);
    });

    test('while it opens, the empty frame is explained', () {
      const LobbyDeviceCheck starting = LobbyDeviceCheck(isStarting: true);
      expect(starting.cameraNoteOf(l10n), l10n.vidSelfViewStarting);
      expect(starting.audioNoteOf(l10n), isNull);
    });

    test('a test that ran and found nothing says so', () {
      const LobbyDeviceCheck ran = LobbyDeviceCheck(hasRun: true);
      expect(ran.cameraNoteOf(l10n), l10n.vidSelfViewUnavailable);
      expect(ran.audioNoteOf(l10n), l10n.vidAudioTestUnavailable);
    });

    test('a live microphone invites speech, then reports hearing it', () {
      const LobbyDeviceCheck listening = LobbyDeviceCheck(
        hasRun: true,
        isMicrophoneLive: true,
      );
      expect(listening.audioNoteOf(l10n), l10n.vidAudioTestSpeak);

      const LobbyDeviceCheck heard = LobbyDeviceCheck(
        hasRun: true,
        isMicrophoneLive: true,
        hasHeardVoice: true,
      );
      expect(heard.audioNoteOf(l10n), l10n.vidAudioTestHeard);
    });
  });

  group('WN280-T04 — the lobby draws the evidence', () {
    const Key cameraKey = Key('fake-camera');

    Widget lobby(LobbyDeviceCheck deviceCheck) => MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: AnalyticsScope(
        service: AnalyticsService(
          sink: RecordingAnalyticsSink(),
          consent: AnalyticsConsent.unknown,
          releaseTag: const ReleaseTag(
            version: '1.0.0',
            build: '1',
            environment: 'test',
          ),
        ),
        child: Scaffold(
          body: SessionLobbyScreen(
            readiness: const SessionReadiness(
              results: <CheckResult>[
                CheckResult.passed(ReadinessCheck.camera),
                CheckResult.passed(ReadinessCheck.microphone),
                CheckResult.passed(ReadinessCheck.connection),
                CheckResult.passed(ReadinessCheck.battery),
              ],
            ),
            scheduledAt: null,
            onJoin: () {},
            onReschedule: () {},
            onRecheck: () {},
            onConfirmSelfView: () {},
            onConfirmAudio: () {},
            onBack: () {},
            deviceCheck: deviceCheck,
          ),
        ),
      ),
    );

    testWidgets('the camera is on screen above the question about it', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        lobby(
          const LobbyDeviceCheck(
            selfView: ColoredBox(key: cameraKey, color: Color(0xFF000000)),
            hasRun: true,
            isMicrophoneLive: true,
          ),
        ),
      );
      await tester.pump();

      final Finder camera = find.byKey(cameraKey);
      expect(camera, findsOneWidget);
      await tester.ensureVisible(camera);
      await tester.pump();
      expect(find.byType(SessionLobbyLevelMeter), findsOneWidget);
      expect(find.text('The bars move while you speak.'), findsOneWidget);
    });

    testWidgets('and says so when it has heard the user', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        lobby(
          const LobbyDeviceCheck(
            hasRun: true,
            isMicrophoneLive: true,
            level: 0.6,
            hasHeardVoice: true,
          ),
        ),
      );
      await tester.pump();

      expect(find.text('We can hear you.'), findsOneWidget);
    });

    testWidgets('a test that could not run never takes the join away', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(lobby(const LobbyDeviceCheck(hasRun: true)));
      await tester.pump();

      expect(find.byType(SessionLobbyLevelMeter), findsNothing);
      // Both confirmations are still offered: a check that could not run says nothing
      // about the equipment, and must not strand a user whose camera is fine.
      for (final String label in <String>[
        'Yes, I can see myself',
        'Yes, I can be heard',
      ]) {
        final Finder button = find.text(label);
        expect(button, findsOneWidget, reason: label);
        await tester.ensureVisible(button);
        await tester.pump();
      }
    });
  });

  group('WN280-T05 — the route actually opens the devices', () {
    late SharedPreferences prefs;

    setUp(() async {
      SharedPreferences.setMockInitialValues(<String, Object>{});
      prefs = await SharedPreferences.getInstance();
    });

    Widget lobby(_Routes routes, _RecordingPreview preview) {
      final Dio dio = Dio()..httpClientAdapter = routes;
      return ProviderScope(
        overrides: [
          dioProvider.overrideWithValue(dio),
          connectivityProbeProvider.overrideWithValue(_OnlineProbe()),
          mediaDeviceProbeProvider.overrideWithValue(const _ProbesPass()),
          batteryProbeProvider.overrideWithValue(const _BatteryOk()),
          sharedPreferencesProvider.overrideWithValue(prefs),
          lobbyPreviewProvider.overrideWithValue(preview),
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

    testWidgets('an open lobby opens them, after the permission prompts', (
      WidgetTester tester,
    ) async {
      final _RecordingPreview preview = _RecordingPreview();
      await tester.pumpWidget(lobby(_Routes(), preview));
      await tester.pumpAndSettle();

      expect(
        preview.starts,
        1,
        reason: 'the two confirmations are asked about these devices',
      );
    });

    testWidgets('and hands them back when the lobby is left', (
      WidgetTester tester,
    ) async {
      final _RecordingPreview preview = _RecordingPreview();
      await tester.pumpWidget(lobby(_Routes(), preview));
      await tester.pumpAndSettle();

      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pumpAndSettle();

      expect(preview.stops, greaterThanOrEqualTo(1));
    });

    testWidgets('an ended appointment opens nothing', (
      WidgetTester tester,
    ) async {
      final _RecordingPreview preview = _RecordingPreview();
      await tester.pumpWidget(
        lobby(_Routes(lobbyKind: 'session_ended'), preview),
      );
      await tester.pumpAndSettle();

      expect(
        preview.starts,
        0,
        reason: 'a finished session asks the user to confirm nothing',
      );
    });

    testWidgets('and the camera goes out with the app', (
      WidgetTester tester,
    ) async {
      final _RecordingPreview preview = _RecordingPreview();
      await tester.pumpWidget(lobby(_Routes(), preview));
      await tester.pumpAndSettle();
      expect(preview.starts, 1);

      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
      await tester.pumpAndSettle();
      expect(preview.stops, 1);

      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pumpAndSettle();
      expect(preview.starts, 2);
    });
  });
}

/// A stand-in for the devices: there is no camera on the machine the suite runs on, and
/// what this file is about is whether the lobby ever asks for one.
class _RecordingPreview implements LobbyPreview {
  int starts = 0;
  int stops = 0;
  final StreamController<LobbyPreviewState> _changes =
      StreamController<LobbyPreviewState>.broadcast();
  LobbyPreviewState _state = const LobbyPreviewState();

  @override
  Stream<LobbyPreviewState> get changes => _changes.stream;

  @override
  LobbyPreviewState get state => _state;

  @override
  Future<void> start() async {
    starts++;
    _state = const LobbyPreviewState(
      phase: LobbyPreviewPhase.running,
      hasMicrophone: true,
    );
    _changes.add(_state);
  }

  @override
  Future<void> stop() async {
    stops++;
    _state = const LobbyPreviewState();
    _changes.add(_state);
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

class _OnlineProbe implements ConnectivityProbe {
  @override
  Future<bool> isReachable() async => true;
  @override
  Future<Reachability> probe() async => Reachability.reachable;
}

/// The lobby's network, answering admitted unless a test says otherwise.
class _Routes implements HttpClientAdapter {
  _Routes({this.lobbyKind = 'ok'});

  final String lobbyKind;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    final String body = switch (options.path) {
      final String p when p.endsWith('/sessions/liveness/daily/status') =>
        '{"isVerified":true,"verifiedAt":null,"transactionId":null}',
      final String p when p.endsWith('/sessions/lobby-check') =>
        '{"kind":"$lobbyKind","detail":"This session has ended."}',
      final String p when p.endsWith('/appointments/appt-1') =>
        '{"id":"appt-1","enpId":"enp-9","status":"confirmed","canStart":true,'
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
