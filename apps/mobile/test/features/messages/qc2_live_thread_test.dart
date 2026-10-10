import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;

import 'package:mobile/features/help/presentation/screens/support_chat_screen.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/notifications/data/message_alerts.dart';
import 'package:mobile/features/notifications/data/notification_presenter.dart';
import 'package:mobile/features/notifications/data/notification_store.dart';
import 'package:mobile/features/notifications/data/push_gateway.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/domain/push_payload.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../core/shell/in_memory_secure_store.dart';
import 'support/qchat_harness.dart';

/// QC-2 (PAL-113): the thread updates while the user is looking at it.
void main() {
  group('QC2 — the open thread', () {
    testWidgets('QC2-T01 — a message for the open conversation appears with no '
        'refetch and no user action', (WidgetTester tester) async {
      final FakeQChat qchat = FakeQChat(
        threads: <String, List<DirectMessage>>{
          'c1': <DirectMessage>[dm('m1', content: 'first')],
        },
      );
      final FakeDmEvents events = FakeDmEvents();
      await pumpMessages(
        tester,
        qchat: qchat,
        events: events,
        conversationId: 'c1',
      );
      expect(events.listeners('c1'), 1);

      events.deliver(
        'c1',
        dm('m2', content: 'second', at: DateTime.utc(2026, 10, 10, 10)),
      );
      await tester.pumpAndSettle();

      expect(find.text('second'), findsOneWidget);
      expect(qchat.threadsRead, <String>['c1']);
      // In order: the new message is below the old one.
      expect(
        tester.getTopLeft(find.text('second')).dy,
        greaterThan(tester.getTopLeft(find.text('first')).dy),
      );
      // Read as it lands, so the list carries no badge for it afterwards.
      expect(qchat.markedRead, <String>['c1', 'c1']);
    });

    testWidgets('QC2-T02 — the same message id delivered twice renders once', (
      WidgetTester tester,
    ) async {
      final FakeDmEvents events = FakeDmEvents();
      await pumpMessages(
        tester,
        qchat: FakeQChat(),
        events: events,
        conversationId: 'c1',
      );
      events
        ..deliver('c1', dm('m2', content: 'only once'))
        ..deliver('c1', dm('m2', content: 'only once'));
      await tester.pumpAndSettle();
      expect(find.text('only once'), findsOneWidget);
    });

    testWidgets('QC2-T03 — a message for another conversation never enters '
        'the open thread', (WidgetTester tester) async {
      final FakeDmEvents events = FakeDmEvents();
      await pumpMessages(
        tester,
        qchat: FakeQChat(),
        events: events,
        conversationId: 'c1',
      );
      events.deliver('c2', dm('x1', content: 'not for this thread'));
      await tester.pumpAndSettle();
      expect(find.text('not for this thread'), findsNothing);
      expect(events.listeners('c2'), 0);
    });

    testWidgets('QC2-T04 — a message the socket delivers while the thread is '
        'still loading, and the fetch also returns, renders once', (
      WidgetTester tester,
    ) async {
      final DirectMessage both = dm('m9', content: 'arrived both ways');
      final FakeQChat qchat = FakeQChat(
        threads: <String, List<DirectMessage>>{
          'c1': <DirectMessage>[both],
        },
      )..holdThreads = Completer<void>();
      final FakeDmEvents events = FakeDmEvents();
      await pumpMessages(
        tester,
        qchat: qchat,
        events: events,
        conversationId: 'c1',
      );
      // Subscribed before the fetch returns, so nothing between them is lost.
      expect(events.listeners('c1'), 1);
      events
        ..deliver('c1', both)
        ..deliver('c1', dm('m10', content: 'only by socket'));
      qchat.holdThreads!.complete();
      await tester.pumpAndSettle();

      expect(find.text('arrived both ways'), findsOneWidget);
      expect(find.text('only by socket'), findsOneWidget);
    });

    testWidgets('QC2-T05 — your own message, returned by send and delivered '
        'to the room, renders once', (WidgetTester tester) async {
      final FakeQChat qchat = FakeQChat();
      final FakeDmEvents events = FakeDmEvents();
      await pumpMessages(
        tester,
        qchat: qchat,
        events: events,
        conversationId: 'c1',
      );
      await tester.enterText(find.byType(TextField), 'hello there');
      await tester.tap(find.text('Send'));
      await tester.pumpAndSettle();
      // The fake's send answers id `sent-1`; the room then echoes it.
      events.deliver(
        'c1',
        dm(
          'sent-1',
          senderId: 'me',
          content: 'hello there',
          at: DateTime.utc(2026, 10, 10, 12),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('hello there'), findsOneWidget);
      // Your own message is not marked read on arrival.
      expect(qchat.markedRead, <String>['c1']);
    });

    testWidgets('QC2-T06 — a reader scrolled back is left where they are; a '
        'reader at the end is carried along', (WidgetTester tester) async {
      final FakeQChat qchat = FakeQChat(
        threads: <String, List<DirectMessage>>{
          'c1': <DirectMessage>[
            for (int i = 0; i < 30; i++)
              dm(
                'm$i',
                content: 'message $i',
                at: DateTime.utc(2026, 10, 10, 9, i),
              ),
          ],
        },
      );
      final FakeDmEvents events = FakeDmEvents();
      await pumpMessages(
        tester,
        qchat: qchat,
        events: events,
        conversationId: 'c1',
      );

      ScrollPosition thread() {
        final Iterable<ScrollableState> all = tester.stateList<ScrollableState>(
          find.descendant(
            of: find.byType(SupportChatScreen),
            matching: find.byType(Scrollable),
          ),
        );
        return all
            .map((ScrollableState s) => s.position)
            .reduce(
              (ScrollPosition a, ScrollPosition b) =>
                  a.maxScrollExtent >= b.maxScrollExtent ? a : b,
            );
      }

      // Opens at the end, and follows it.
      expect(thread().pixels, closeTo(thread().maxScrollExtent, 0.5));
      events.deliver(
        'c1',
        dm('n1', content: 'new at the end', at: DateTime.utc(2026, 10, 10, 11)),
      );
      await tester.pumpAndSettle();
      expect(thread().pixels, closeTo(thread().maxScrollExtent, 0.5));

      // Scrolled back into history: not yanked.
      // From the middle of the thread, clear of the pinned composer.
      await tester.dragFrom(
        tester.getCenter(find.byType(SupportChatScreen)) - const Offset(0, 100),
        const Offset(0, 400),
      );
      await tester.pumpAndSettle();
      final double reading = thread().pixels;
      expect(reading, lessThan(thread().maxScrollExtent - 100));
      events.deliver(
        'c1',
        dm('n2', content: 'another', at: DateTime.utc(2026, 10, 10, 12)),
      );
      await tester.pumpAndSettle();
      expect(thread().pixels, closeTo(reading, 0.5));
    });

    testWidgets('QC2-T07 — leaving the thread unsubscribes; a second visit '
        'does not double-deliver', (WidgetTester tester) async {
      final FakeQChat qchat = FakeQChat(
        conversations: const <DmConversation>[
          DmConversation(
            id: 'c1',
            participantIds: <String>['me', 'peer'],
            participantNames: <String>['Maria Client', 'Atty. Reyes'],
          ),
        ],
      );
      final FakeDmEvents events = FakeDmEvents();
      await pumpMessages(tester, qchat: qchat, events: events);

      for (int visit = 0; visit < 2; visit++) {
        await tester.tap(find.text('Atty. Reyes'));
        await tester.pumpAndSettle();
        expect(events.listeners('c1'), 1);
        await tester.tap(find.byType(QBackControl).first);
        await tester.pumpAndSettle();
        expect(events.listeners('c1'), 0);
      }
      expect(events.joined, <String>['c1', 'c1']);
      expect(events.left, <String>['c1', 'c1']);

      await tester.tap(find.text('Atty. Reyes'));
      await tester.pumpAndSettle();
      events.deliver('c1', dm('m1', content: 'third visit'));
      await tester.pumpAndSettle();
      expect(find.text('third visit'), findsOneWidget);

      // The route itself going away cancels too.
      await tester.pumpWidget(const SizedBox());
      expect(events.listeners('c1'), 0);
    });

    testWidgets('QC2-T08 — a conversation update re-reads the list without '
        'moving the rows the reader is looking at', (
      WidgetTester tester,
    ) async {
      const DmConversation a = DmConversation(
        id: 'a',
        participantIds: <String>['me', 'pa'],
        participantNames: <String>['Maria Client', 'Atty. Alpha'],
      );
      const DmConversation b = DmConversation(
        id: 'b',
        participantIds: <String>['me', 'pb'],
        participantNames: <String>['Maria Client', 'Atty. Bravo'],
      );
      final FakeQChat qchat = FakeQChat(
        conversations: const <DmConversation>[a, b],
      );
      final FakeDmEvents events = FakeDmEvents();
      await pumpMessages(tester, qchat: qchat, events: events);
      expect(
        _top('Atty. Alpha', tester),
        lessThan(_top('Atty. Bravo', tester)),
      );

      // Bravo has news, so the server now lists it first; a new one has arrived too.
      qchat.conversationList = const <DmConversation>[
        DmConversation(
          id: 'c',
          participantIds: <String>['me', 'pc'],
          participantNames: <String>['Maria Client', 'Atty. Charlie'],
        ),
        DmConversation(
          id: 'b',
          participantIds: <String>['me', 'pb'],
          participantNames: <String>['Maria Client', 'Atty. Bravo'],
          unreadCount: 1,
          lastMessagePreview: 'news',
        ),
        a,
      ];
      events.update('b');
      await tester.pumpAndSettle();

      expect(find.text('news'), findsOneWidget);
      expect(
        _top('Atty. Alpha', tester),
        lessThan(_top('Atty. Bravo', tester)),
      );
      expect(
        _top('Atty. Charlie', tester),
        lessThan(_top('Atty. Alpha', tester)),
      );
    });
  });

  group('QC2 — the socket', () {
    late _FakeSocket socket;
    late MessageAlerts alerts;

    setUp(() {
      socket = _FakeSocket();
      alerts = MessageAlerts(
        delivery: PushDelivery(
          gateway: PushGateway(NotificationStore(InMemorySecureStore())),
          presenter: _NoPresenter(),
        ),
        readToken: () async => 'tok',
        isUnread: (String _) async => false,
        redactedPreview: () =>
            const LockScreenPreview(title: 'App', body: 'New message'),
        buildPayload: (String id, DateTime at) => PushPayload(
          id: 'dm:$id',
          category: NotificationCategory.message,
          title: 'New message',
          body: '',
          sentAt: at,
        ),
        connect: (String uri, Map<String, Object?> options) => socket,
      );
    });

    test('QC2-T09 — listening joins the room, cancelling leaves it, and only '
        'that conversation\'s messages come through', () async {
      await alerts.start();
      socket.deliver('connect', null);

      final List<DirectMessage> heard = <DirectMessage>[];
      final StreamSubscription<DirectMessage> sub = alerts
          .messagesIn('c1')
          .listen(heard.add);
      expect(socket.log, <String>['join-dm c1']);

      socket
        ..deliver('dm:message', <String, dynamic>{
          'id': 'm1',
          'conversationId': 'c1',
          'senderId': 'peer',
          'senderName': 'Atty. Reyes',
          'type': 'text',
          'content': 'hi',
          'createdAt': '2026-10-10T01:00:00Z',
        })
        ..deliver('dm:message', <String, dynamic>{
          'id': 'x1',
          'conversationId': 'c2',
          'content': 'other',
          'createdAt': '2026-10-10T01:00:00Z',
        });
      await Future<void>.delayed(Duration.zero);
      expect(heard.map((DirectMessage m) => m.id), <String>['m1']);
      expect(heard.single.senderName, 'Atty. Reyes');

      await sub.cancel();
      expect(socket.log.last, 'leave-dm c1');
    });

    test('QC2-T10 — a reconnect joins the open rooms again', () async {
      await alerts.start();
      final StreamSubscription<DirectMessage> sub = alerts
          .messagesIn('c1')
          .listen((_) {});
      // Not connected yet: nothing sent, and the first connect joins it.
      expect(socket.emitted, isEmpty);
      socket.deliver('connect', null);
      expect(socket.emitted, hasLength(1));
      // A dropped connection comes back as a new server-side socket in no room.
      socket.deliver('connect', null);
      expect(socket.log, <String>['join-dm c1', 'join-dm c1']);
      await sub.cancel();
    });

    test(
      'QC2-T11 — two listeners on one room join once and leave once',
      () async {
        await alerts.start();
        socket.deliver('connect', null);
        final StreamSubscription<DirectMessage> one = alerts
            .messagesIn('c1')
            .listen((_) {});
        final StreamSubscription<DirectMessage> two = alerts
            .messagesIn('c1')
            .listen((_) {});
        await one.cancel();
        expect(socket.emitted.map(((String, Object?) e) => e.$1), <String>[
          'join-dm',
        ]);
        await two.cancel();
        expect(socket.emitted.map(((String, Object?) e) => e.$1), <String>[
          'join-dm',
          'leave-dm',
        ]);
      },
    );
  });
}

double _top(String text, WidgetTester tester) =>
    tester.getTopLeft(find.text(text)).dy;

class _NoPresenter implements NotificationPresenter {
  @override
  Future<void> dismissAll() async {}
  @override
  Future<void> dismiss(String payloadId) async {}
  @override
  Future<void> show(PushPayload payload, LockScreenPreview preview) async {}
  @override
  Stream<String> get taps => const Stream<String>.empty();
  @override
  Future<String?> takeLaunchTap() async => null;
}

/// A socket that records what was emitted and delivers events on demand. A delivered
/// `connect` marks it connected, as the real one is when the handler runs.
class _FakeSocket implements io.Socket {
  final Map<String, void Function(Object?)> handlers =
      <String, void Function(Object?)>{};
  final List<(String, Object?)> emitted = <(String, Object?)>[];

  /// What was emitted, as `event conversationId`.
  List<String> get log => <String>[
    for (final (String event, Object? data) in emitted)
      '$event ${(data as Map<Object?, Object?>?)?['conversationId']}',
  ];

  @override
  bool connected = false;

  void deliver(String event, Object? data) {
    if (event == 'connect') connected = true;
    handlers[event]?.call(data);
  }

  @override
  Function() on(String event, dynamic Function(dynamic) handler) {
    handlers[event] = (Object? data) => handler(data);
    return () => handlers.remove(event);
  }

  @override
  void emit(String event, [dynamic data]) => emitted.add((event, data));

  @override
  io.Socket connect() => this;

  @override
  void dispose() {}

  @override
  void clearListeners() => handlers.clear();

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}
