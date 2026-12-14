import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/data/session_video.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';

/// `WN-201` — asking for help must not end a notarial session.
///
/// `onHelp` used `context.go`, which replaces the route stack. The session screen was
/// disposed, and `dispose` leaves the LiveKit room — so a client who tapped Help mid-act
/// was dropped out of a legal proceeding by the control that exists to reassure them.
class _RecordingVideo implements SessionVideo {
  final StreamController<VideoRoomState> _changes =
      StreamController<VideoRoomState>.broadcast();
  int disconnects = 0;
  VideoRoomState _state = const VideoRoomState();

  @override
  Stream<VideoRoomState> get changes => _changes.stream;

  @override
  VideoRoomState get state => _state;

  @override
  Future<void> connect(JoinTicket ticket, {bool publishCamera = true}) async {
    _state = const VideoRoomState(
      phase: VideoPhase.connected,
      participants: <VideoParticipant>[
        VideoParticipant(
          identity: 'enp',
          name: 'Atty. Vega',
          isLocal: false,
          isSpeaking: false,
          hasVideo: false,
          isMuted: false,
        ),
      ],
    );
    if (!_changes.isClosed) _changes.add(_state);
  }

  @override
  Future<void> disconnect() async => disconnects++;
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
  const JoinTicket ticket = JoinTicket(
    token: 'jwt',
    livekitUrl: 'wss://livekit.example',
    roomName: 'qlegal-apt-1',
    sessionRoomId: 'sr-1',
    displayName: 'Client',
  );

  testWidgets('tapping Help keeps the session alive', (
    WidgetTester tester,
  ) async {
    final _RecordingVideo video = _RecordingVideo();
    final GoRouter router = GoRouter(
      initialLocation: '/live',
      routes: <RouteBase>[
        GoRoute(
          path: '/live',
          builder: (BuildContext context, GoRouterState state) =>
              const NotarialSessionRoute(ticket: ticket),
        ),
        GoRoute(
          path: AppRoutes.help,
          builder: (BuildContext context, GoRouterState state) =>
              const Scaffold(body: Text('help page')),
        ),
      ],
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [sessionVideoProvider.overrideWithValue(video)],
        child: MaterialApp.router(
          routerConfig: router,
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          builder: (BuildContext context, Widget? child) => AnalyticsScope(
            service: AnalyticsService(
              sink: RecordingAnalyticsSink(),
              consent: AnalyticsConsent.unknown,
              releaseTag: const ReleaseTag(
                version: '1.0.0',
                build: '1',
                environment: 'test',
              ),
            ),
            child: child!,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(video.disconnects, 0, reason: 'nothing has left yet');

    await tester.tap(find.byKey(const Key('session-tab-more')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('session-control-help')));
    await tester.pumpAndSettle();

    expect(
      video.disconnects,
      0,
      reason:
          'the room must survive: a client who asks for help has not left the '
          'notarisation, and dropping them is the opposite of reassurance',
    );
    // **And it does not navigate at all** (`WN-203`). Help now opens `SupportScope`'s
    // sheet over the session; the earlier `push` could not reach `/help` because that is
    // a branch of the bottom-nav shell, so the button did nothing. Staying put is the
    // assertion — arriving on the help page would mean the session had been left behind.
    expect(
      find.text('help page'),
      findsNothing,
      reason: 'the session is not navigated away from',
    );
    expect(find.text('Live session'), findsOneWidget);
  });
}
