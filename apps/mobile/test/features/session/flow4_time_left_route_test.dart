import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/http_session_runtime.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/data/session_runtime.dart';
import 'package:mobile/features/session/data/session_video.dart';
import 'package:mobile/features/session/data/socket_session_events.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';
import 'package:mobile/services/api/api_client.dart';

/// FLOW-4 (PAL-191) — the room's countdown comes from the join ticket's `meetingEndsAt`,
/// and moves when the notary adds a block (`session:meeting-time-block`).
class _Runtime implements SessionRuntime {
  /// Set before the room empties; every read after that waits on it.
  Completer<RemoteSessionStatus>? pending;
  int reads = 0;

  /// What the server answers when no read is being held.
  RemoteSessionStatus status = RemoteSessionStatus.active;

  @override
  Future<RemoteSessionState> state(String sessionRoomId) async {
    reads++;
    final RemoteSessionStatus status = pending == null
        ? this.status
        : await pending!.future;
    return RemoteSessionState(id: sessionRoomId, status: status);
  }

  @override
  Future<List<SessionMessage>> messages(String sessionRoomId) async =>
      const <SessionMessage>[];

  @override
  noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Video implements SessionVideo {
  final StreamController<VideoRoomState> _changes =
      StreamController<VideoRoomState>.broadcast();
  VideoRoomState _state = const VideoRoomState(phase: VideoPhase.idle);

  void emit(VideoRoomState next) {
    _state = next;
    _changes.add(next);
  }

  @override
  Stream<VideoRoomState> get changes => _changes.stream;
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

/// The socket, with its events stream in the test's hands.
class _Events extends SocketSessionEvents {
  _Events() : super(readHeaders: () async => const <String, String>{});

  final StreamController<MeetingTimeBlock> blocks =
      StreamController<MeetingTimeBlock>.broadcast();

  @override
  Stream<MeetingTimeBlock> get meetingTimeBlocks => blocks.stream;
}

const VideoParticipant _me = VideoParticipant(
  identity: 'client',
  name: 'Maria',
  isLocal: true,
  isSpeaking: false,
  hasVideo: true,
  isMuted: false,
);
const VideoParticipant _notary = VideoParticipant(
  identity: 'enp',
  name: 'Atty. Reyes',
  isLocal: false,
  isSpeaking: false,
  hasVideo: true,
  isMuted: false,
);

void main() {
  Future<void> pumpRoute(
    WidgetTester tester, {
    required _Events events,
    DateTime? meetingEndsAt,
  }) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final Dio dio = Dio()
      ..interceptors.add(
        InterceptorsWrapper(
          onRequest: (RequestOptions o, RequestInterceptorHandler h) =>
              h.resolve(
                Response<Object?>(requestOptions: o, data: <String, Object?>{}),
              ),
        ),
      );
    final _Video video = _Video();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          dioProvider.overrideWithValue(dio),
          sessionRuntimeProvider.overrideWithValue(_Runtime()),
          sessionVideoProvider.overrideWithValue(video),
          sessionEventsProvider.overrideWithValue(events),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: NotarialSessionRoute(
            appointmentId: 'appt-1',
            ticket: JoinTicket(
              token: 'jwt',
              livekitUrl: 'wss://example.test',
              roomName: 'room',
              sessionRoomId: 'session',
              displayName: 'Maria',
              participantRole: 'client',
              meetingEndsAt: meetingEndsAt,
            ),
          ),
        ),
      ),
    );
    await tester.pump();
    video.emit(
      const VideoRoomState(
        phase: VideoPhase.connected,
        participants: <VideoParticipant>[_me, _notary],
        hasSeenAnyone: true,
      ),
    );
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
  }

  Future<void> tearDown(WidgetTester tester) async {
    await tester.pumpWidget(const SizedBox());
    await tester.pump(const Duration(seconds: 1));
  }

  testWidgets('a REN ticket counts down; a block added moves it', (
    WidgetTester tester,
  ) async {
    final _Events events = _Events();
    await pumpRoute(
      tester,
      events: events,
      meetingEndsAt: DateTime.now().add(
        const Duration(minutes: 4, seconds: 30),
      ),
    );
    expect(find.byKey(const Key('session-time-left')), findsOneWidget);
    expect(
      find.textContaining('4 minutes left. Finish signing'),
      findsOneWidget,
    );

    // Another session's block is not this one's.
    events.blocks.add(
      MeetingTimeBlock(
        meetingEndsAt: DateTime.now().add(const Duration(minutes: 30)),
        appointmentId: 'someone-else',
        sessionRoomId: 'elsewhere',
      ),
    );
    await tester.pump();
    await tester.pump();
    expect(find.byKey(const Key('session-time-warning')), findsOneWidget);

    events.blocks.add(
      MeetingTimeBlock(
        meetingEndsAt: DateTime.now().add(
          const Duration(minutes: 34, seconds: 30),
        ),
        sessionRoomId: 'session',
      ),
    );
    await tester.pump();
    await tester.pump();
    expect(find.byKey(const Key('session-time-warning')), findsNothing);
    expect(find.textContaining(RegExp(r'^34:\d\d left$')), findsOneWidget);
    await tearDown(tester);
  });

  testWidgets('a ticket with no booked end keeps the elapsed time', (
    WidgetTester tester,
  ) async {
    await pumpRoute(tester, events: _Events());
    expect(find.byKey(const Key('session-time-left')), findsNothing);
    expect(find.byKey(const Key('session-time-warning')), findsNothing);
    await tearDown(tester);
  });
}
