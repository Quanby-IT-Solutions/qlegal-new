import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/data/session_video.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_screen.dart';

/// PAL-17 (QA-SESS-1) AC2 — a device with no camera can still reach its session.
///
/// **What was wrong.** The criterion asks that a user with no camera or microphone sees the
/// audio-only notices and that disabled controls say why. Half of it was already true: the
/// session screen shows `vidAudioOnlyNotice` and labels the control "No camera" the moment
/// a camera fails to publish, which `VID2-T09` proves. The other half was that **nobody
/// could ever get there** — a failed camera check blocks the lobby's Join, so the user was
/// stopped on the one screen whose job is to get them past exactly that. The escape hatch
/// existed in the widget and was wired to `null`, with its trigger keyed on a connection
/// state `ConnectionCheck.measure()` cannot produce (F5).
///
/// **What the existing suite could not catch.** `VID1-T04` renders the card by supplying
/// the callback itself, so it proves the widget draws and never that the app supplies one.
/// A passing test for a state the app cannot reach is the shape of this whole finding.
class _RecordingVideo implements SessionVideo {
  final StreamController<VideoRoomState> _changes =
      StreamController<VideoRoomState>.broadcast();

  /// What the last `connect` was asked to publish. Null until one happens.
  bool? publishedCamera;

  VideoRoomState _state = const VideoRoomState();

  @override
  Stream<VideoRoomState> get changes => _changes.stream;

  @override
  VideoRoomState get state => _state;

  @override
  Future<void> connect(JoinTicket ticket, {bool publishCamera = true}) async {
    publishedCamera = publishCamera;
    _state = VideoRoomState(
      phase: VideoPhase.connected,
      isCameraOn: publishCamera,
      // The real room keeps the camera *available* on an audio-only join — the user chose
      // not to publish, which is not the same as not having one.
      hasCamera: true,
    );
    if (!_changes.isClosed) _changes.add(_state);
  }

  @override
  Future<void> disconnect() async {}
  @override
  Future<void> setCamera({required bool on}) async {}
  @override
  Future<void> setScreenShare({
    required bool on,
    required String notificationTitle,
    required String notificationBody,
  }) async {}
  @override
  Future<void> setMicrophone({required bool on}) async {}
  @override
  Future<void> setSpeaker({required bool on}) async {}
  @override
  Future<void> flipCamera() async {}
}

void main() {
  late AnalyticsService analytics;
  final DateTime scheduled = DateTime.utc(2026, 8, 26, 6);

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

  CheckResult failed(ReadinessCheck check, CheckFailure failure) =>
      CheckResult(check: check, state: CheckState.failed, failure: failure);

  /// A lobby whose camera is refused and whose everything else is fine.
  SessionReadiness noCamera({
    bool audio = true,
    bool selfView = false,
    List<CheckResult>? and,
  }) => SessionReadiness(
    results: <CheckResult>[
      failed(ReadinessCheck.camera, CheckFailure.permissionDenied),
      const CheckResult.passed(ReadinessCheck.microphone),
      const CheckResult.passed(ReadinessCheck.connection),
      const CheckResult.passed(ReadinessCheck.battery),
      ...?and,
    ],
    hasConfirmedAudio: audio,
    hasConfirmedSelfView: selfView,
  );

  Widget lobby({
    required SessionReadiness readiness,
    VoidCallback? onJoin,
    VoidCallback? onAudioOnly,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: analytics,
      child: Scaffold(
        body: SessionLobbyScreen(
          readiness: readiness,
          scheduledAt: scheduled,
          isAvailable: true,
          onJoin: onJoin ?? () {},
          onReschedule: () {},
          onRecheck: () {},
          onConfirmSelfView: () {},
          onConfirmAudio: () {},
          onBack: () {},
          onOpenSettings: () {},
          onJoinAudioOnly: onAudioOnly ?? () {},
          onGetHelp: () {},
        ),
      ),
    ),
  );

  group('AOJ — the lobby offers the session it already knows how to run', () {
    testWidgets('AOJ-01 a refused camera offers audio-only, in its own words', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(lobby(readiness: noCamera()));
      await tester.pump();

      expect(find.text('No camera available'), findsOneWidget);
      expect(
        find.textContaining('the session still counts'),
        findsOneWidget,
        reason:
            'a client mid-notarisation refuses the fallback unless told it is still valid',
      );
      expect(
        find.text('Your connection looks weak'),
        findsNothing,
        reason:
            'the old card had one sentence for both reasons, and it was the wrong one here',
      );
    });

    testWidgets('AOJ-02 the action is live and reaches the caller', (
      WidgetTester tester,
    ) async {
      int joined = 0;
      await tester.pumpWidget(
        lobby(readiness: noCamera(), onAudioOnly: () => joined++),
      );
      await tester.pump();

      await tester.ensureVisible(find.text('Join with audio only'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Join with audio only'));
      await tester.pumpAndSettle();
      expect(joined, 1);
    });

    testWidgets('AOJ-03 the self-view confirmation is never asked for', (
      WidgetTester tester,
    ) async {
      // The decisive one. `canJoin` requires both confirmations, and "Yes, I can see
      // myself" is not something a user without a camera can honestly give — so requiring
      // it would make this button the very thing the screen exists to prevent (WN-089).
      int joined = 0;
      await tester.pumpWidget(
        lobby(
          readiness: noCamera(selfView: false),
          onAudioOnly: () => joined++,
        ),
      );
      await tester.pump();

      await tester.ensureVisible(find.text('Join with audio only'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Join with audio only'));
      await tester.pumpAndSettle();
      expect(joined, 1);
    });

    testWidgets('AOJ-04 without the audio confirmation it says so, and does '
        'not ask to be seen', (WidgetTester tester) async {
      int joined = 0;
      await tester.pumpWidget(
        lobby(readiness: noCamera(audio: false), onAudioOnly: () => joined++),
      );
      await tester.pump();

      await tester.ensureVisible(find.text('Join with audio only'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Join with audio only'));
      await tester.pumpAndSettle();
      expect(joined, 0, reason: 'nothing confirms the microphone works yet');

      expect(
        find.text('Confirm you can be heard before joining.'),
        findsOneWidget,
      );
      expect(
        find.text('Confirm you can be seen and heard before joining.'),
        findsNothing,
        reason:
            'asking a user with no camera to confirm they can be seen is F2 one control along',
      );
    });

    testWidgets('AOJ-05 with the microphone gone too, nothing is offered', (
      WidgetTester tester,
    ) async {
      // "Audio only" with no audio is a lie. The product's answer to that case is a
      // person — `vidNoMediaNotice` says exactly that, and Get help is already on screen.
      await tester.pumpWidget(
        lobby(
          readiness: SessionReadiness(
            results: <CheckResult>[
              failed(ReadinessCheck.camera, CheckFailure.permissionDenied),
              failed(ReadinessCheck.microphone, CheckFailure.permissionDenied),
              const CheckResult.passed(ReadinessCheck.connection),
            ],
            hasConfirmedAudio: true,
          ),
        ),
      );
      await tester.pump();

      expect(find.text('No camera available'), findsNothing);
      expect(find.text('Join with audio only'), findsNothing);
    });

    testWidgets('AOJ-06 a failure audio-only cannot get around still blocks it', (
      WidgetTester tester,
    ) async {
      // Dropping video does nothing about an identity check the server will refuse on.
      int joined = 0;
      await tester.pumpWidget(
        lobby(
          readiness: noCamera(
            and: <CheckResult>[
              failed(ReadinessCheck.liveness, CheckFailure.livenessRequired),
            ],
          ),
          onAudioOnly: () => joined++,
        ),
      );
      await tester.pump();

      await tester.ensureVisible(find.text('Join with audio only'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Join with audio only'));
      await tester.pumpAndSettle();
      expect(joined, 0);
      expect(
        find.text('Fix the Identity check check above before joining.'),
        findsWidgets,
        reason: 'SF-08 — it names which check refused, not that it refused',
      );
    });

    testWidgets('AOJ-07 offline blocks it, because offline blocks everything', (
      WidgetTester tester,
    ) async {
      int joined = 0;
      await tester.pumpWidget(
        lobby(
          readiness: SessionReadiness(
            results: <CheckResult>[
              failed(ReadinessCheck.camera, CheckFailure.permissionDenied),
              const CheckResult.passed(ReadinessCheck.microphone),
              failed(ReadinessCheck.connection, CheckFailure.offline),
            ],
            hasConfirmedAudio: true,
          ),
          onAudioOnly: () => joined++,
        ),
      );
      await tester.pump();

      await tester.ensureVisible(find.text('Join with audio only'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Join with audio only'));
      await tester.pumpAndSettle();
      expect(joined, 0);
    });

    testWidgets('AOJ-08 the primary Join is untouched and still names the camera', (
      WidgetTester tester,
    ) async {
      // Two actions, deliberately: "Join now" keeps meaning "join with video", and the
      // fallback is a separate thing the user chooses. Its F2 sentence is unchanged.
      int joined = 0;
      await tester.pumpWidget(
        lobby(readiness: noCamera(selfView: true), onJoin: () => joined++),
      );
      await tester.pump();

      await tester.ensureVisible(find.text('Join session'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Join session'));
      await tester.pumpAndSettle();
      expect(joined, 0);
      expect(
        find.text('Fix the Camera check above before joining.'),
        findsWidgets,
      );
    });

    testWidgets('AOJ-09 nothing is offered while the checks are still running', (
      WidgetTester tester,
    ) async {
      // A failure that may not survive the next probe is not a reason to send someone
      // into a notarial act without video.
      await tester.pumpWidget(
        lobby(
          readiness: SessionReadiness(
            results: <CheckResult>[
              failed(ReadinessCheck.camera, CheckFailure.permissionDenied),
              const CheckResult.checking(ReadinessCheck.microphone),
            ],
            hasConfirmedAudio: true,
          ),
        ),
      );
      await tester.pump();

      expect(find.text('Join with audio only'), findsNothing);
    });

    testWidgets('AOJ-10 a working camera is offered nothing', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        lobby(
          readiness: const SessionReadiness(
            results: <CheckResult>[
              CheckResult.passed(ReadinessCheck.camera),
              CheckResult.passed(ReadinessCheck.microphone),
              CheckResult.passed(ReadinessCheck.connection),
            ],
            hasConfirmedAudio: true,
            hasConfirmedSelfView: true,
          ),
        ),
      );
      await tester.pump();

      expect(find.text('No camera available'), findsNothing);
      expect(find.text('Join with audio only'), findsNothing);
    });
  });

  group('AOJ — the choice survives the handoff into the session', () {
    const JoinTicket ticket = JoinTicket(
      token: 'jwt',
      livekitUrl: 'wss://livekit.example',
      roomName: 'qlegal-apt-1',
      sessionRoomId: 'sr-1',
      displayName: 'Client',
    );

    Future<_RecordingVideo> pumpSession(
      WidgetTester tester, {
      required bool withCamera,
    }) async {
      final _RecordingVideo video = _RecordingVideo();
      await tester.pumpWidget(
        ProviderScope(
          overrides: [sessionVideoProvider.overrideWithValue(video)],
          child: MaterialApp.router(
            routerConfig: GoRouter(
              initialLocation: '/live',
              routes: <RouteBase>[
                GoRoute(
                  path: '/live',
                  builder: (BuildContext context, GoRouterState state) =>
                      NotarialSessionRoute(
                        ticket: ticket,
                        withCamera: withCamera,
                      ),
                ),
              ],
            ),
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            builder: (BuildContext context, Widget? child) =>
                AnalyticsScope(service: analytics, child: child!),
          ),
        ),
      );
      await tester.pumpAndSettle();
      return video;
    }

    testWidgets('AOJ-11 an audio-only join never opens the camera', (
      WidgetTester tester,
    ) async {
      // **Not published, rather than published and muted.** Muting would still open the
      // camera, which is the one thing a user who chose to join without it asked us not
      // to do.
      final _RecordingVideo video = await pumpSession(
        tester,
        withCamera: false,
      );
      expect(video.publishedCamera, isFalse);
    });

    testWidgets('AOJ-12 an ordinary join still publishes it', (
      WidgetTester tester,
    ) async {
      final _RecordingVideo video = await pumpSession(tester, withCamera: true);
      expect(video.publishedCamera, isTrue);
    });
  });
}
