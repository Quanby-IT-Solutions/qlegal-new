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

/// `QA-SESS-2` — the live session has to tell the truth about its own state.
///
/// Three of the findings from the 2026-09-22 live run share one shape: **the screen draws a
/// value that nothing in the app ever writes.** Each one is individually small and together
/// they make the session screen unreadable during exactly the moments it matters.
///
/// - **F3** — the header's elapsed clock. A twenty-minute act read `00:00:00` throughout,
///   and VoiceOver announced it as "in session for 0 seconds". Watched on the device: still
///   zero at three minutes, still zero at fourteen.
/// - **F1** — the reconnecting overlay's attempt counter, fixed at "Attempt 0 of 3", so a
///   user could not tell a retry in progress from one that had given up.
/// - **F4** — every connection event the gateway publishes was dropped by a listener that
///   returned early on anything but signing, including the notary ending the session.
///
/// F5 is the same family: `notaryName` is never passed by anything, so the pre-video
/// placeholder rendered an empty string.
void main() {
  const String uuid = '11111111-2222-3333-4444-555555555555';
  const JoinTicket ticket = JoinTicket(
    token: 'jwt',
    livekitUrl: 'wss://livekit.example',
    roomName: 'qlegal-apt-$uuid',
    sessionRoomId: uuid,
    displayName: 'Client',
  );

  Widget harness({
    required SessionVideo video,
    required SessionRuntime runtime,
    required SocketSessionEvents events,
  }) => ProviderScope(
    overrides: [
      sessionRuntimeProvider.overrideWithValue(runtime),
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

  group('F3 — the session clock', () {
    testWidgets('advances while the call is up', (WidgetTester tester) async {
      final _StreamingVideo video = _StreamingVideo();
      final _CountingRuntime runtime = _CountingRuntime();
      final _FeedEvents events = _FeedEvents();
      addTearDown(video.dispose);
      addTearDown(events.shutDown);

      await tester.pumpWidget(
        harness(video: video, runtime: runtime, events: events),
      );
      await tester.pumpAndSettle();

      video.emit(
        const VideoRoomState(
          phase: VideoPhase.connected,
          hasSeenAnyone: true,
          participants: <VideoParticipant>[],
        ),
      );
      await tester.pump();
      expect(
        find.text('00:00:00'),
        findsOneWidget,
        reason: 'the clock starts at zero, which was never the defect',
      );

      // Three real seconds of session. The clock is derived from wall-clock readings
      // rather than accumulated per tick, so the assertion is on it having moved at all.
      await tester.pump(const Duration(seconds: 1));
      await tester.pump(const Duration(seconds: 1));
      await tester.pump(const Duration(seconds: 1));

      expect(
        find.text('00:00:00'),
        findsNothing,
        reason:
            'the header drew an elapsed time that nothing ever advanced; a '
            'twenty-minute notarial act read 00:00:00 from start to finish',
      );
    });

    testWidgets('does not restart when the connection blips', (
      WidgetTester tester,
    ) async {
      // A reconnect is not a new session. Restarting here would shorten the recorded
      // duration of a legal proceeding every time the network hiccuped.
      final _StreamingVideo video = _StreamingVideo();
      final _FeedEvents events = _FeedEvents();
      addTearDown(video.dispose);
      addTearDown(events.shutDown);

      await tester.pumpWidget(
        harness(video: video, runtime: _CountingRuntime(), events: events),
      );
      await tester.pumpAndSettle();
      video.emit(const VideoRoomState(phase: VideoPhase.connected));
      await tester.pump();
      await tester.pump(const Duration(seconds: 2));

      final String beforeDrop = _clockText(tester);
      video.emit(const VideoRoomState(phase: VideoPhase.reconnecting));
      await tester.pump();
      video.emit(const VideoRoomState(phase: VideoPhase.connected));
      await tester.pump(const Duration(seconds: 1));

      expect(
        _clockText(tester).compareTo(beforeDrop) >= 0,
        isTrue,
        reason:
            'the act ran through the reconnect, so the clock must not rewind',
      );
    });
  });

  group('F1 — the reconnect attempt counter', () {
    testWidgets('shows the attempt the media client is actually on', (
      WidgetTester tester,
    ) async {
      final _StreamingVideo video = _StreamingVideo();
      final _FeedEvents events = _FeedEvents();
      addTearDown(video.dispose);
      addTearDown(events.shutDown);

      await tester.pumpWidget(
        harness(video: video, runtime: _CountingRuntime(), events: events),
      );
      await tester.pump();

      // What livekit_client reports on RoomAttemptReconnectEvent: its own progress,
      // through its own retry policy. Deliberately not 3, so a counter still reading the
      // app's hardcoded maxReconnectAttempts fails this.
      video.emit(
        const VideoRoomState(
          phase: VideoPhase.reconnecting,
          reconnectAttempt: 2,
          reconnectAttemptLimit: 9,
        ),
      );
      // Twice: the first delivers the room event and schedules the rebuild, the second
      // performs it.
      await tester.pump();
      await tester.pump();

      expect(
        find.text('Attempt 2 of 9'),
        findsOneWidget,
        reason:
            'reconnectAttempt had no writer anywhere in the app, so this read '
            '"Attempt 0 of 3" for the whole of every reconnect',
      );
    });

    testWidgets('falls back to the app expectation before the client reports', (
      WidgetTester tester,
    ) async {
      final _StreamingVideo video = _StreamingVideo();
      final _FeedEvents events = _FeedEvents();
      addTearDown(video.dispose);
      addTearDown(events.shutDown);

      await tester.pumpWidget(
        harness(video: video, runtime: _CountingRuntime(), events: events),
      );
      await tester.pumpAndSettle();
      video.emit(
        const VideoRoomState(
          phase: VideoPhase.reconnecting,
          reconnectAttempt: 1,
        ),
      );
      await tester.pump();
      await tester.pump();

      expect(find.text('Attempt 1 of 3'), findsOneWidget);
    });
  });

  group('F4 — the connection events are no longer thrown away', () {
    testWidgets('the notary ending the session reaches the client', (
      WidgetTester tester,
    ) async {
      final _StreamingVideo video = _StreamingVideo();
      final _CountingRuntime runtime = _CountingRuntime();
      final _FeedEvents events = _FeedEvents();
      addTearDown(video.dispose);
      addTearDown(events.shutDown);

      await tester.pumpWidget(
        harness(video: video, runtime: runtime, events: events),
      );
      await tester.pumpAndSettle();
      final int readsOnEntry = runtime.stateReads;

      events.feed.add(SessionEvent.sessionEnded);
      await tester.pumpAndSettle();

      expect(
        runtime.stateReads,
        greaterThan(readsOnEntry),
        reason:
            'the listener returned early on anything but signingChanged, so a '
            'notary ending the act from the web left the phone on a live screen. '
            'The event is a nudge: the server is asked, never trusted blind',
      );
    });

    testWidgets('signing changes still get through', (
      WidgetTester tester,
    ) async {
      // The one event that always worked must keep working: this repair widened a
      // listener, and widening one is how the original case gets dropped.
      final _StreamingVideo video = _StreamingVideo();
      final _CountingRuntime runtime = _CountingRuntime();
      final _FeedEvents events = _FeedEvents();
      addTearDown(video.dispose);
      addTearDown(events.shutDown);

      await tester.pumpWidget(
        harness(video: video, runtime: runtime, events: events),
      );
      await tester.pumpAndSettle();

      events.feed.add(SessionEvent.signingChanged);
      await tester.pumpAndSettle();

      expect(tester.takeException(), isNull);
    });
  });

  group('F5 — the placeholder before the first frame', () {
    testWidgets('says what is happening rather than nothing at all', (
      WidgetTester tester,
    ) async {
      final _StreamingVideo video = _StreamingVideo();
      final _FeedEvents events = _FeedEvents();
      addTearDown(video.dispose);
      addTearDown(events.shutDown);

      await tester.pumpWidget(
        harness(video: video, runtime: _CountingRuntime(), events: events),
      );
      await tester.pumpAndSettle();
      video.emit(const VideoRoomState(phase: VideoPhase.connected));
      await tester.pump();

      expect(
        find.text('Waiting for your notary to join'),
        findsWidgets,
        reason:
            'nothing passes notaryName, so this rendered Text("") — a blank grey '
            'panel while the user waited for the call to appear',
      );
    });
  });
}

String _clockText(WidgetTester tester) {
  for (final Text text in tester.widgetList<Text>(find.byType(Text))) {
    final String? data = text.data;
    if (data != null && RegExp(r'^\d{2}:\d{2}:\d{2}$').hasMatch(data)) {
      return data;
    }
  }
  fail('no session clock on screen');
}

/// A room whose state this test drives by hand.
class _StreamingVideo implements SessionVideo {
  final StreamController<VideoRoomState> _feed =
      StreamController<VideoRoomState>.broadcast();
  VideoRoomState _state = const VideoRoomState();

  void emit(VideoRoomState next) {
    _state = next;
    _feed.add(next);
  }

  void dispose() => unawaited(_feed.close());

  @override
  Stream<VideoRoomState> get changes => _feed.stream;
  @override
  VideoRoomState get state => _state;
  @override
  Future<void> connect(JoinTicket ticket, {bool publishCamera = true}) async {}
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

/// Counts the reads, which is how "the event reached the route" is observed.
class _CountingRuntime implements SessionRuntime {
  int stateReads = 0;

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
  Future<RemoteSessionState> state(String sessionRoomId) async {
    stateReads++;
    return const RemoteSessionState(
      id: 'sr-1',
      status: RemoteSessionStatus.active,
    );
  }

  @override
  noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

/// The realtime channel, with a hand-fed event stream.
class _FeedEvents extends SocketSessionEvents {
  _FeedEvents() : super(readToken: () async => 'jwt');

  final StreamController<SessionEvent> feed =
      StreamController<SessionEvent>.broadcast();

  void shutDown() => unawaited(feed.close());

  @override
  Stream<SessionEvent> get events => feed.stream;

  @override
  Stream<SessionMessage> get chat => const Stream<SessionMessage>.empty();

  @override
  Future<void> connect(String roomName) async {}

  @override
  Future<void> disconnect() async {}
}
