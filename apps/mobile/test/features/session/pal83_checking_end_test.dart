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

/// PAL-83 (CON-DEV-4): when the other party leaves the room, the client is told "checking"
/// until the server answers, and "their connection dropped" only if it is still live.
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

  final StreamController<SessionEvent> feed =
      StreamController<SessionEvent>.broadcast();

  @override
  Stream<SessionEvent> get events => feed.stream;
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
  Future<(_Runtime, _Video)> pumpRoute(
    WidgetTester tester, {
    SocketSessionEvents? events,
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
    final _Runtime runtime = _Runtime();
    final _Video video = _Video();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          dioProvider.overrideWithValue(dio),
          sessionRuntimeProvider.overrideWithValue(runtime),
          sessionVideoProvider.overrideWithValue(video),
          sessionEventsProvider.overrideWithValue(
            events ??
                SocketSessionEvents(
                  readHeaders: () async => const <String, String>{},
                ),
          ),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: const NotarialSessionRoute(
            ticket: JoinTicket(
              token: 'jwt',
              livekitUrl: 'wss://example.test',
              roomName: 'room',
              sessionRoomId: 'session',
              displayName: 'Maria',
              participantRole: 'client',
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
    await tester.pump();
    return (runtime, video);
  }

  Future<void> notaryLeaves(WidgetTester tester, _Video video) async {
    video.emit(
      const VideoRoomState(
        phase: VideoPhase.connected,
        participants: <VideoParticipant>[_me],
        hasSeenAnyone: true,
      ),
    );
    await tester.pump();
    await tester.pump();
  }

  Future<void> tearDown(WidgetTester tester) async {
    await tester.pumpWidget(const SizedBox());
    await tester.pump(const Duration(seconds: 1));
  }

  testWidgets('PAL83-T01: the notary leaving shows "checking", and an ended '
      'session never shows "dropped"', (WidgetTester tester) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    final (_Runtime runtime, _Video video) = await pumpRoute(tester);
    final int before = runtime.reads;
    runtime.pending = Completer<RemoteSessionStatus>();

    await notaryLeaves(tester, video);
    expect(runtime.reads, before + 1, reason: 'asked the server at once');
    expect(find.text(l10n.vidNotaryCheckingEndTitle), findsOneWidget);
    expect(find.text(l10n.vidNotaryDroppedTitle), findsNothing);

    runtime.pending!.complete(RemoteSessionStatus.completed);
    await tester.pump();
    await tester.pump();
    expect(find.text(l10n.vidNotaryCheckingEndTitle), findsNothing);
    expect(find.text(l10n.vidNotaryDroppedTitle), findsNothing);
    await tearDown(tester);
  });

  testWidgets('PAL83-T03: once the server has ended the session, the other party '
      'leaving the room does not bring the call back', (WidgetTester tester) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    final _Events events = _Events();
    final (_Runtime runtime, _Video video) = await pumpRoute(
      tester,
      events: events,
    );

    // The end reaches the client first, through the socket; the server confirms it.
    runtime.status = RemoteSessionStatus.completed;
    events.feed.add(SessionEvent.sessionEnded);
    await tester.pump();
    await tester.pump();
    expect(find.text(l10n.vidNotaryCheckingEndTitle), findsNothing);

    // Then the lawyer's leaving empties the room. Any read it starts is held open, so a
    // screen that went back to the call would be caught still saying "checking".
    final int reads = runtime.reads;
    runtime.pending = Completer<RemoteSessionStatus>();
    await notaryLeaves(tester, video);
    expect(find.text(l10n.vidNotaryCheckingEndTitle), findsNothing);
    expect(find.text(l10n.vidNotaryDroppedTitle), findsNothing);
    expect(runtime.reads, reads, reason: 'an ended session asks nothing more');
    runtime.pending!.complete(RemoteSessionStatus.completed);
    await tearDown(tester);
  });

  testWidgets('PAL83-T02: a session the server says is still live falls back '
      'to "dropped"', (WidgetTester tester) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    final (_Runtime runtime, _Video video) = await pumpRoute(tester);
    runtime.pending = Completer<RemoteSessionStatus>();

    await notaryLeaves(tester, video);
    expect(find.text(l10n.vidNotaryCheckingEndTitle), findsOneWidget);

    runtime.pending!.complete(RemoteSessionStatus.active);
    await tester.pump();
    await tester.pump();
    expect(find.text(l10n.vidNotaryCheckingEndTitle), findsNothing);
    expect(find.text(l10n.vidNotaryDroppedTitle), findsOneWidget);
    await tearDown(tester);
  });
}
