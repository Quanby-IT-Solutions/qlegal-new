import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/http_session_runtime.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/data/session_runtime.dart';
import 'package:mobile/features/session/data/session_video.dart';
import 'package:mobile/features/session/data/socket_session_events.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';

/// `QA-SESS-2` AC3 / F2 — a weak connection offers a way through it.
///
/// **The criterion had no trigger at all.** AC3 asks that a poor connection engage an
/// audio-only fallback. The only thing that could ask for one keyed on
/// `CheckFailure.connectionWeak`, and `ConnectionCheck.measure()` returns exactly two
/// things — `offline` and `unknown` — so the value existed solely in its own declaration
/// and a dead comparison. The fallback was unreachable by any route a user could take.
///
/// The measurement now comes from the server's own view of this participant's link, which
/// is the only party that can see it. **The response is an offer, not an action** (decided
/// with Miguel, 2026-09-22): a remote notarial act requires the notary to be able to see
/// the principal, so video disappearing on its own changes the nature of the proceeding
/// without anyone choosing it.
void main() {
  const String uuid = '11111111-2222-3333-4444-555555555555';
  const JoinTicket ticket = JoinTicket(
    token: 'jwt',
    livekitUrl: 'wss://livekit.example',
    roomName: 'qlegal-apt-$uuid',
    sessionRoomId: uuid,
    displayName: 'Client',
  );

  Widget harness(SessionVideo video, SocketSessionEvents events) =>
      ProviderScope(
        overrides: [
          sessionRuntimeProvider.overrideWithValue(_QuietRuntime()),
          sessionVideoProvider.overrideWithValue(video),
          sessionEventsProvider.overrideWithValue(events),
        ],
        child: MaterialApp(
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
            child: const NotarialSessionRoute(ticket: ticket),
          ),
        ),
      );

  testWidgets('a weak link offers audio only, and does not take it', (
    WidgetTester tester,
  ) async {
    final _DrivenVideo video = _DrivenVideo();
    final _SilentEvents events = _SilentEvents();
    addTearDown(video.close);
    addTearDown(events.close);

    await tester.pumpWidget(harness(video, events));
    await tester.pumpAndSettle();

    // A notary in the room, or the phase maps to notaryNotJoinedYet and its overlay
    // legitimately suppresses this banner.
    video.emit(
      const VideoRoomState(
        phase: VideoPhase.connected,
        hasSeenAnyone: true,
        participants: <VideoParticipant>[_notary],
        isConnectionWeak: true,
      ),
    );
    await tester.pump();
    await tester.pump();

    expect(
      find.text('Your connection is weak'),
      findsOneWidget,
      reason: 'AC3 asks that a degraded connection be met with a fallback',
    );
    expect(find.text('Switch to audio only'), findsOneWidget);
    expect(
      video.cameraCalls,
      isEmpty,
      reason:
          'nothing may drop the principal out of view on its own — the notary '
          'has to be able to see them, and giving that up is the user\'s call',
    );

    await tester.tap(find.text('Switch to audio only'));
    await tester.pump();

    // Hoisted out of the call: the two Dart formatters on this machine disagree about
    // how to wrap a collection literal inside an argument list, and this file has to
    // satisfy both (`fvm` pins 3.12.2, the repo is formatted with the bare 3.13.1).
    const List<bool> stoppedPublishing = <bool>[false];
    expect(
      video.cameraCalls,
      stoppedPublishing,
      reason: 'the offer, once taken, actually stops publishing video',
    );
  });

  testWidgets('the banner does not cover the video the way an interruption does', (
    WidgetTester tester,
  ) async {
    // The session is still running while the link is weak: the notary is there and the act
    // is proceeding. Hiding the video behind this would be the frozen-frame problem
    // FR-VID-07 solves, applied to a session that has not been interrupted.
    final _DrivenVideo video = _DrivenVideo();
    final _SilentEvents events = _SilentEvents();
    addTearDown(video.close);
    addTearDown(events.close);

    await tester.pumpWidget(harness(video, events));
    await tester.pumpAndSettle();
    video.emit(
      const VideoRoomState(
        phase: VideoPhase.reconnecting,
        isConnectionWeak: true,
      ),
    );
    await tester.pump();
    await tester.pump();

    expect(
      find.text('Reconnecting…'),
      findsOneWidget,
      reason: 'a real interruption still wins the screen',
    );
    expect(
      find.text('Your connection is weak'),
      findsNothing,
      reason:
          'advice about steadying a session is noise while that session is not '
          'running at all',
    );
  });

  group('the sustained-poor measurement itself', () {
    test('a blip is not a weak connection', () {
      // Quality dips to poor for a second or two routinely on a mobile network. A banner
      // on every dip is one nobody reads by the time it is true.
      expect(
        LiveKitSessionVideo.weakConnectionGrace,
        greaterThanOrEqualTo(const Duration(seconds: 5)),
        reason:
            'the grace period is the feature; without it this is a flicker, not '
            'a warning',
      );
    });
  });
}

/// The other party, so the phase is a running session rather than one still waiting.
const VideoParticipant _notary = VideoParticipant(
  identity: 'notary-1',
  name: 'Atty. Reyes',
  isLocal: false,
  isSpeaking: false,
  hasVideo: false,
  isMuted: false,
);

/// A room this test drives directly, recording what the screen asked of it.
class _DrivenVideo implements SessionVideo {
  final StreamController<VideoRoomState> _feed =
      StreamController<VideoRoomState>.broadcast();
  VideoRoomState _state = const VideoRoomState();

  /// Every `setCamera` the screen asked for, in order. Empty is the assertion that
  /// matters most here.
  final List<bool> cameraCalls = <bool>[];

  void emit(VideoRoomState next) {
    _state = next;
    _feed.add(next);
  }

  void close() => unawaited(_feed.close());

  @override
  Stream<VideoRoomState> get changes => _feed.stream;
  @override
  VideoRoomState get state => _state;
  @override
  Future<void> connect(JoinTicket ticket, {bool publishCamera = true}) async {}
  @override
  Future<void> disconnect() async {}
  @override
  Future<void> setCamera({required bool on}) async => cameraCalls.add(on);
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

class _QuietRuntime implements SessionRuntime {
  @override
  Future<List<SessionMessage>> messages(String sessionRoomId) async =>
      const <SessionMessage>[];

  @override
  Future<SessionMessage> sendMessage(String sessionRoomId, String body) async =>
      SessionMessage(
        id: 'm-1',
        senderId: 'me',
        senderName: 'You',
        body: body,
        sentAt: DateTime.utc(2026),
      );

  @override
  Future<RemoteSessionState> state(String sessionRoomId) async =>
      const RemoteSessionState(id: 'sr-1', status: RemoteSessionStatus.active);

  @override
  noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _SilentEvents extends SocketSessionEvents {
  _SilentEvents() : super(readToken: () async => 'jwt');

  final StreamController<SessionEvent> feed =
      StreamController<SessionEvent>.broadcast();

  void close() => unawaited(feed.close());

  @override
  Stream<SessionEvent> get events => feed.stream;
  @override
  Stream<SessionMessage> get chat => const Stream<SessionMessage>.empty();
  @override
  Future<void> connect(String roomName) async {}
  @override
  Future<void> disconnect() async {}
}
