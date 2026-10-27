import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/features/notifications/data/message_alerts.dart';
import 'package:mobile/features/notifications/data/notification_presenter.dart';
import 'package:mobile/features/notifications/data/notification_store.dart';
import 'package:mobile/features/notifications/data/push_gateway.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/domain/push_payload.dart';

import '../../core/shell/in_memory_secure_store.dart';

class _Presenter implements NotificationPresenter {
  @override
  Future<void> dismissAll() async {}

  final List<LockScreenPreview> shown = <LockScreenPreview>[];

  @override
  Future<void> show(PushPayload payload, LockScreenPreview preview) async =>
      shown.add(preview);

  @override
  Future<void> dismiss(String payloadId) async {}

  /// Nothing taps a recorded notification: these suites are about what is *shown*.
  /// Declared explicitly rather than inherited, so a presenter that should deliver taps
  /// and does not is a compile error here rather than a silent empty stream.
  @override
  Stream<String> get taps => const Stream<String>.empty();

  @override
  Future<String?> takeLaunchTap() async => null;
}

/// A socket that records what it was asked, and can deliver an event on demand.
class _FakeSocket implements io.Socket {
  final Map<String, void Function(Object?)> handlers =
      <String, void Function(Object?)>{};
  Map<String, Object?> options = <String, Object?>{};

  @override
  bool connected = false;
  bool disposed = false;

  void deliver(String event, Object? data) => handlers[event]?.call(data);

  @override
  Function() on(String event, dynamic Function(dynamic) handler) {
    handlers[event] = (Object? data) => handler(data);
    return () => off(event);
  }

  @override
  io.Socket connect() {
    connected = true;
    return this;
  }

  @override
  void dispose() => disposed = true;

  @override
  void off(String event, [dynamic Function(dynamic)? handler]) =>
      handlers.remove(event);

  @override
  void clearListeners() => handlers.clear();

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

/// `WN-150` — a message arriving anywhere in the app.
void main() {
  late _Presenter presenter;
  late _FakeSocket socket;
  late MessageAlerts alerts;
  late NotificationStore store;

  const LockScreenPreview redacted = LockScreenPreview(
    title: 'QLegal',
    body: 'You have a new message.',
  );

  bool unreadAnswer = true;

  setUp(() {
    unreadAnswer = true;
    presenter = _Presenter();
    socket = _FakeSocket();
    store = NotificationStore(InMemorySecureStore());
    alerts = MessageAlerts(
      delivery: PushDelivery(gateway: PushGateway(store), presenter: presenter),
      readHeaders: () async => const <String, String>{
        'Authorization': 'Bearer tok',
      },
      // The conversation has something unread unless a test says otherwise; `WN-268`'s
      // own cases override it.
      isUnread: (String _) async => unreadAnswer,
      redactedPreview: () => redacted,
      buildPayload: (String id, DateTime at) => PushPayload(
        id: 'dm:$id',
        category: NotificationCategory.message,
        title: 'New message',
        body: 'The Q-Legal team sent you a message.',
        sentAt: at,
      ),
      connect: (String uri, Map<String, Object?> options) {
        socket.options = options;
        return socket;
      },
      now: () => DateTime.utc(2026, 8, 31, 10),
    );
  });

  group('NOT1-T15 — a message reaches the phone without push', () {
    test('the channel opens with the token in a header, never a query', () async {
      // SEC-03: a query string lands in access logs and this token is a session
      // capability — the same rule SocketSessionEvents follows.
      await alerts.start();

      expect(socket.connected, isTrue);
      expect(
        socket.options['extraHeaders'],
        containsPair('Authorization', 'Bearer tok'),
      );
      expect(socket.options.toString(), isNot(contains('?token')));
    });

    test('the namespace is the gateway\'s, not the API path', () async {
      // **The defect that made this silent** (`WN-151`). `ApiConstants.baseUrl` ends in
      // `/api`, and Socket.IO reads a URI\'s path as the **namespace** — so
      // `'$baseUrl/events'` asked for `/api/events` while the gateway declares `/events`
      // at the root, and every connection was refused as an unknown namespace. Verified
      // against the running server: `/socket.io/` handshakes with 200, `/api/socket.io/`
      // is a 404.
      //
      // `SocketSessionEvents` had the same line, so WIR-18\'s session channel had never
      // connected either.
      final Uri namespace = Uri.parse(MessageAlerts.namespaceUrl);

      expect(namespace.path, '/events');
      expect(
        namespace.path,
        isNot(contains('/api')),
        reason: 'the API path is not a Socket.IO namespace',
      );
      expect(
        namespace.origin,
        Uri.parse(ApiConstants.baseUrl).origin,
        reason: 'same host and port as the API, only without its path',
      );
    });

    test('a conversation update raises one notification', () async {
      await alerts.start();
      socket.deliver(MessageAlerts.conversationUpdated, <Object?, Object?>{
        'conversationId': 'c1',
        'lastMessagePreview': 'Your documents are ready to sign',
        'lastMessageAt': '2026-08-31T10:00:00Z',
      });
      await Future<void>.delayed(Duration.zero);

      expect(presenter.shown, hasLength(1));
    });

    test('the preview never carries the message (FR-NOT-06)', () async {
      // The server sends `lastMessagePreview` and this deliberately drops it. Once a
      // notification is handed to the OS the app no longer decides who reads it, and a
      // preview on a lock screen tells the room what the user is doing.
      await alerts.start();
      socket.deliver(MessageAlerts.conversationUpdated, <Object?, Object?>{
        'conversationId': 'c1',
        'lastMessagePreview': 'Deed of Sale — 14 Mabini St is ready',
      });
      await Future<void>.delayed(Duration.zero);

      expect(presenter.shown.single.body, redacted.body);
      expect(presenter.shown.single.body, isNot(contains('Mabini')));
    });

    test('an event with no conversation is ignored, not guessed at', () async {
      await alerts.start();
      for (final Object? junk in <Object?>[
        null,
        'nonsense',
        <Object?, Object?>{},
        <Object?, Object?>{'conversationId': ''},
      ]) {
        socket.deliver(MessageAlerts.conversationUpdated, junk);
      }
      await Future<void>.delayed(Duration.zero);

      expect(presenter.shown, isEmpty);
    });

    test('closing the channel says so, whatever the transport does', () async {
      // **The defect this pins** (`WN-154`). The closure was first reported from the
      // socket's `onDisconnect`, and `stop` removes every handler before disposing — so a
      // channel that closed correctly printed nothing. A device log then showed
      // `[session] signed out` with no closure after it, which reads exactly like the
      // sign-out listener never firing, and sent the investigation at the wrong half of
      // the app.
      //
      // Whether *we* closed the channel is `stop`'s own fact, not something to learn from
      // a callback it has just deleted.
      final List<String> printed = <String>[];
      final DebugPrintCallback original = debugPrint;
      debugPrint = (String? message, {int? wrapWidth}) =>
          printed.add(message ?? '');
      addTearDown(() => debugPrint = original);

      await alerts.start();
      await alerts.stop();

      expect(
        printed,
        contains('[messages] channel closed'),
        reason: 'a closure nobody can observe is how WN-151 hid for two epics',
      );
    });

    test('signing out closes the channel', () async {
      // A signed-out device must stop being told things.
      await alerts.start();
      await alerts.stop();

      expect(socket.disposed, isTrue);
      expect(socket.handlers, isEmpty);
    });

    test('`WN-268` — your own message raises no banner', () async {
      // `dm:conversation-updated` goes to the sender as well as the peer — it is a "your
      // list changed" signal, and web invalidates a query on it. Raising a banner meant
      // pressing "Chat with us" notified the user about the context note they had just
      // sent themselves. Nothing is unread in a conversation you just wrote to.
      unreadAnswer = false;
      await alerts.start();
      socket.deliver('dm:conversation-updated', <String, Object?>{
        'conversationId': 'conv-7',
      });
      await Future<void>.delayed(Duration.zero);

      expect(presenter.shown, isEmpty);
    });

    test('and a reply from somebody else still does', () async {
      unreadAnswer = true;
      await alerts.start();
      socket.deliver('dm:conversation-updated', <String, Object?>{
        'conversationId': 'conv-7',
      });
      await Future<void>.delayed(Duration.zero);

      expect(presenter.shown, hasLength(1));
    });

    test('no session means no channel, and that is not a fault', () async {
      final _FakeSocket unused = _FakeSocket();
      await MessageAlerts(
        delivery: PushDelivery(
          gateway: PushGateway(store),
          presenter: presenter,
        ),
        readHeaders: () async => const <String, String>{},
        isUnread: (String _) async => true,
        redactedPreview: () => redacted,
        buildPayload: (String id, DateTime at) => PushPayload(
          id: id,
          category: NotificationCategory.message,
          title: 't',
          body: 'b',
          sentAt: at,
        ),
        connect: (String uri, Map<String, Object?> options) => unused,
      ).start();

      expect(unused.connected, isFalse);
    });
  });
}
