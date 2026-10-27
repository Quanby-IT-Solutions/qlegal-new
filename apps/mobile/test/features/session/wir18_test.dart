import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;

import 'package:mobile/features/session/data/session_runtime.dart';
import 'package:mobile/features/session/data/socket_session_events.dart';

/// A socket that never touches a network: it records what was asked of it, and lets a test
/// deliver an event exactly as the gateway would.
class _FakeSocket implements io.Socket {
  _FakeSocket(this.url, this.options);

  final String url;
  final Map<String, Object?> options;

  final Map<String, void Function(Object?)> handlers =
      <String, void Function(Object?)>{};
  final List<(String, Object?)> emitted = <(String, Object?)>[];

  /// The real `Socket` has this field too, and the fake tracks it for the same reason.
  @override
  bool connected = false;

  bool disposed = false;

  void deliver(String event, Object? data) => handlers[event]?.call(data);

  // `onConnect`, `onDisconnect` and `onConnectError` are extensions that delegate to
  // `on`, so overriding this one is enough for all of them.
  @override
  Function() on(String event, dynamic Function(dynamic) handler) {
    handlers[event] = (Object? data) => handler(data);
    return () {};
  }

  @override
  io.Socket connect() {
    connected = true;
    return this;
  }

  @override
  void emit(String event, [dynamic data]) => emitted.add((event, data));

  @override
  void dispose() {
    disposed = true;
    connected = false;
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => null;
}

/// WIR-18 — INT-05, FR-VID-05, FR-GEN-10, NFR-REL-05.
void main() {
  late _FakeSocket socket;

  SocketSessionEvents eventsWith({
    String? token = 'tok-1',
    String cookie = '',
  }) => SocketSessionEvents(
    readHeaders: () async => <String, String>{
      if (token != null) 'Authorization': 'Bearer $token',
      if (cookie.isNotEmpty) 'Cookie': cookie,
    },
    connect: (String url, Map<String, Object?> options) =>
        socket = _FakeSocket(url, options),
  );

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 1 — the handshake authenticates with the same token as the HTTP client.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR18-T01 — the handshake', () {
    test('connects to the /events namespace on the gateway path', () async {
      final SocketSessionEvents events = eventsWith();
      await events.connect('room-1');
      expect(SocketSessionEvents.namespaceUrl, endsWith('/events'));
      expect(socket.url, SocketSessionEvents.namespaceUrl);
      expect(socket.options['path'], '/socket.io');
      await events.dispose();
    });

    test('the token travels as a header, never as a query parameter', () async {
      // A query string lands in server access logs, and this token is a session
      // capability (SEC-03).
      final SocketSessionEvents events = eventsWith();
      await events.connect('room-1');
      final Map<String, String> headers =
          socket.options['extraHeaders']! as Map<String, String>;
      expect(headers['Authorization'], 'Bearer tok-1');
      expect(socket.url, isNot(contains('tok-1')));
      await events.dispose();
    });

    test('the session cookie travels on the handshake too (MQA-5 F1)', () async {
      // The deployed backend has no bearer plugin and disconnects a bearer-only
      // handshake; the cookie is the credential it accepts, as it is for HTTP.
      final SocketSessionEvents events = eventsWith(
        cookie: 'better-auth.session_token=c-1',
      );
      await events.connect('room-1');
      final Map<String, String> headers =
          socket.options['extraHeaders']! as Map<String, String>;
      expect(headers['Cookie'], 'better-auth.session_token=c-1');
      expect(headers['Authorization'], 'Bearer tok-1');
      expect(socket.url, isNot(contains('c-1')));
      await events.dispose();
    });

    test('no token means no connection attempt', () async {
      // The gateway disconnects an unauthenticated handshake, and reporting a connection
      // that will be dropped a moment later would show a live view that is not live.
      final SocketSessionEvents events = eventsWith(token: null);
      await expectLater(events.connect('room-1'), throwsA(isA<Object>()));
      expect(events.state, LiveChannelState.unavailable);
      await events.dispose();
    });

    test('it joins the room only once connected', () async {
      final SocketSessionEvents events = eventsWith();
      await events.connect('room-1');
      // Nothing is emitted before the socket says it is up: a join sent into a socket that
      // has not connected is a join the gateway never sees.
      expect(socket.emitted, isEmpty);

      socket.deliver('connect', null);
      expect(socket.emitted.single.$1, LiveEvents.joinSession);
      expect(socket.emitted.single.$2, <String, Object?>{'roomId': 'room-1'});
      await events.dispose();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 2 — the UI updates without a poll.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR18-T02 — FR-VID-05: events arrive, nothing is polled', () {
    test('the notary pausing and resuming are two different events', () async {
      final SocketSessionEvents events = eventsWith();
      final Future<List<SessionEvent>> collected = events.events
          .take(2)
          .toList();
      await events.connect('room-1');
      socket
        ..deliver('connect', null)
        ..deliver(LiveEvents.meetingPaused, <String, Object?>{
          'sessionRoomId': 'room-1',
        })
        ..deliver(LiveEvents.meetingResumed, <String, Object?>{
          'sessionRoomId': 'room-1',
        });

      expect(await collected, <SessionEvent>[
        SessionEvent.notaryDropped,
        SessionEvent.notaryJoined,
      ]);
      await events.dispose();
    });

    test('an ended appointment ends the session here too', () async {
      final SocketSessionEvents events = eventsWith();
      final Future<SessionEvent> first = events.events.first;
      await events.connect('room-1');
      socket
        ..deliver('connect', null)
        ..deliver(LiveEvents.appointmentUpdated, <String, Object?>{
          'sessionRoomId': 'room-1',
          'status': 'ended',
        });
      expect(await first, SessionEvent.sessionEnded);
      await events.dispose();
    });

    test('an ordinary appointment update is not an ending', () async {
      final SocketSessionEvents events = eventsWith();
      final List<SessionEvent> seen = <SessionEvent>[];
      final StreamSubscription<SessionEvent> sub = events.events.listen(
        seen.add,
      );
      await events.connect('room-1');
      socket
        ..deliver('connect', null)
        ..deliver(LiveEvents.appointmentUpdated, <String, Object?>{
          'sessionRoomId': 'room-1',
          'status': 'confirmed',
        });
      await Future<void>.delayed(Duration.zero);
      expect(seen, isEmpty);
      await sub.cancel();
      await events.dispose();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // The technical note — a client that trusts the server's addressing is one bug away.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR18-T03 — another user\'s event is not acted on', () {
    test('an event addressed elsewhere is dropped', () async {
      // `emitToUserScoped` already rejects cross-user emits and records the attempt. This
      // is the second, independent check.
      final SocketSessionEvents events = eventsWith()..trustOnly('user-a');
      final List<SessionEvent> seen = <SessionEvent>[];
      final StreamSubscription<SessionEvent> sub = events.events.listen(
        seen.add,
      );
      await events.connect('room-1');
      socket
        ..deliver('connect', null)
        ..deliver(LiveEvents.meetingPaused, <String, Object?>{
          'sessionRoomId': 'room-1',
          'userId': 'user-b',
        });
      await Future<void>.delayed(Duration.zero);
      expect(seen, isEmpty);
      await sub.cancel();
      await events.dispose();
    });

    test('an event for another room is dropped too', () async {
      final SocketSessionEvents events = eventsWith();
      await events.connect('room-1');
      expect(
        events.accepts(<String, Object?>{'sessionRoomId': 'room-2'}),
        isFalse,
      );
      expect(
        events.accepts(<String, Object?>{'sessionRoomId': 'room-1'}),
        isTrue,
      );
      await events.dispose();
    });

    test('a payload with no addressing is accepted', () async {
      // Dropping unaddressed events would silence the gateway's own broadcasts.
      final SocketSessionEvents events = eventsWith();
      await events.connect('room-1');
      expect(events.accepts(null), isTrue);
      expect(events.accepts(<String, Object?>{}), isTrue);
      await events.dispose();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────────────
  // AC 3 and AC 5 — backoff, and an honest disconnected state.
  // ───────────────────────────────────────────────────────────────────────────────────
  group('WIR18-T04 — a drop is stated, never papered over', () {
    test('reconnection is on, with backoff and jitter', () async {
      final SocketSessionEvents events = eventsWith();
      await events.connect('room-1');
      expect(socket.options['reconnection'], isTrue);
      expect(
        socket.options['reconnectionDelay'],
        SocketSessionEvents.reconnectionDelay.inMilliseconds,
      );
      expect(
        socket.options['reconnectionDelayMax'],
        SocketSessionEvents.reconnectionDelayMax.inMilliseconds,
      );
      // Jittered for the same reason NetworkPolicy jitters: the failure is correlated, and
      // every device retrying in the same window is a self-inflicted outage.
      expect(socket.options['randomizationFactor'], 0.5);
      await events.dispose();
    });

    test('a drop reports reconnecting, not live', () async {
      final SocketSessionEvents events = eventsWith();
      final Future<List<LiveChannelState>> states = events.channelState
          .take(3)
          .toList();
      await events.connect('room-1');
      socket
        ..deliver('connect', null)
        ..deliver('disconnect', null);
      expect(await states, <LiveChannelState>[
        LiveChannelState.connecting,
        LiveChannelState.live,
        LiveChannelState.reconnecting,
      ]);
      // And it is not live while reconnecting, which is what stops the screen claiming a
      // view it does not have.
      expect(events.state.isLive, isFalse);
      await events.dispose();
    });

    test('a socket that cannot connect at all reports unavailable', () async {
      final SocketSessionEvents events = eventsWith();
      await events.connect('room-1');
      socket.deliver('connect_error', 'refused');
      expect(events.state, LiveChannelState.unavailable);
      expect(events.state.isLive, isFalse);
      await events.dispose();
    });

    test('nothing polls', () async {
      // The whole point: no timer, no repeated fetch. The only thing ever sent is the
      // join, and the leave on the way out.
      final SocketSessionEvents events = eventsWith();
      await events.connect('room-1');
      socket.deliver('connect', null);
      await Future<void>.delayed(const Duration(milliseconds: 20));
      expect(socket.emitted.map(((String, Object?) e) => e.$1), <String>[
        LiveEvents.joinSession,
      ]);
      await events.dispose();
    });

    test('leaving says so, and releases the socket', () async {
      final SocketSessionEvents events = eventsWith();
      await events.connect('room-1');
      socket.deliver('connect', null);
      await events.disconnect();
      expect(socket.emitted.last.$1, LiveEvents.leaveSession);
      expect(socket.disposed, isTrue);
      expect(events.state, LiveChannelState.unavailable);
      await events.dispose();
    });
  });

  group('WIR18-T05 — the event names are the gateway\'s own', () {
    test('each is spelled as the server emits it', () {
      // A misspelling here is a subscription that silently never fires, which looks
      // exactly like a server that never emitted.
      expect(LiveEvents.joinSession, 'join-session');
      expect(LiveEvents.leaveSession, 'leave-session');
      expect(LiveEvents.joined, 'ws:joined');
      expect(LiveEvents.error, 'ws:error');
      expect(LiveEvents.recordingNotice, 'session:recording-notice');
      expect(LiveEvents.meetingPaused, 'session:meeting-paused');
      expect(LiveEvents.meetingResumed, 'session:meeting-resumed');
      expect(LiveEvents.sessionChat, 'session:chat');
      expect(LiveEvents.appointmentUpdated, 'appointments:updated');
      expect(LiveEvents.directMessage, 'dm:message');
    });
  });

  group('WIR18-T09 — the chat event is delivered (`WN-205`)', () {
    test('a message on session:chat reaches the stream', () async {
      // **`session:chat` was declared in `LiveEvents` and never subscribed.** The name sat
      // there from the start, nothing listened, and a message the notary typed reached the
      // device and was dropped — the client was never shown it and never told one had
      // arrived. Nothing covered this until it was broken on purpose and no test noticed.
      final SocketSessionEvents events = eventsWith();
      await events.connect('room-1');
      final Future<SessionMessage> first = events.chat.first;

      socket.deliver('session:chat', <String, Object?>{
        'id': 'm-1',
        'senderUserId': 'enp-1',
        'senderName': 'Atty. Vega',
        'body': 'Please hold up your ID',
        'createdAt': '2026-09-02T04:00:00.000Z',
      });

      final SessionMessage message = await first;
      expect(message.id, 'm-1');
      expect(message.body, 'Please hold up your ID');
      expect(message.senderName, 'Atty. Vega');
    });

    test('an unreadable payload is not emitted as a blank message', () async {
      // An empty bubble in the record of a legal proceeding is worse than no bubble.
      final SocketSessionEvents events = eventsWith();
      await events.connect('room-1');
      final List<SessionMessage> seen = <SessionMessage>[];
      final StreamSubscription<SessionMessage> sub = events.chat.listen(
        seen.add,
      );

      socket.deliver('session:chat', <String, Object?>{'id': 'm-2'});
      socket.deliver('session:chat', 'not a map');
      await Future<void>.delayed(Duration.zero);

      expect(seen, isEmpty);
      await sub.cancel();
    });
  });
}
