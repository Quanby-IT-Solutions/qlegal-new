import 'dart:async';

import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/help/presentation/screens/messages_route.dart';
import 'package:mobile/features/help/presentation/screens/support_chat_screen.dart';
import 'package:mobile/features/messages/data/dm_events.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/notifications/data/message_alerts.dart';
import 'package:mobile/features/notifications/data/notification_presenter.dart';
import 'package:mobile/features/notifications/data/notification_store.dart';
import 'package:mobile/features/notifications/data/push_gateway.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/domain/push_payload.dart';

import '../../core/shell/in_memory_secure_store.dart';
import 'support/qchat_harness.dart';

/// QC-6 (PAL-117): the thread shows when a message was read.
///
/// The server emits `dm:read` with `{conversationId, readerUserId, readAt}` to the
/// conversation's room and to the other participant (`messages.service.ts` `markRead`),
/// and its message list already sets `isRead` on the viewer's own messages from the
/// other person's last read. So a thread opens with the right state, and the event keeps
/// it right while the thread is open.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);
  final DateTime nine = DateTime.utc(2026, 10, 10, 9);
  final DateTime ten = DateTime.utc(2026, 10, 10, 10);
  final DateTime eleven = DateTime.utc(2026, 10, 10, 11);

  DmRead readBy(String reader, DateTime at, {String conversation = 'c1'}) =>
      DmRead(conversationId: conversation, readerUserId: reader, readAt: at);

  group('QC6-T01 — a read marks the right set', () {
    final List<DirectMessage> thread = <DirectMessage>[
      dm('mine-9', senderId: 'me', at: nine),
      dm('theirs-10', at: ten),
      dm('mine-10', senderId: 'me', at: ten),
      dm('mine-11', senderId: 'me', at: eleven),
    ];

    test('every outgoing message at or before the time, and nothing else', () {
      final List<DirectMessage> after = withPeerRead(
        thread,
        readBy('peer', ten),
        selfId: 'me',
      );
      expect(
        <String, bool>{for (final DirectMessage m in after) m.id: m.isRead},
        <String, bool>{
          'mine-9': true,
          'theirs-10': false,
          'mine-10': true,
          'mine-11': false,
        },
      );
    });

    test('the user\'s own read marks nothing', () {
      expect(
        identical(
          withPeerRead(thread, readBy('me', eleven), selfId: 'me'),
          thread,
        ),
        isTrue,
      );
    });

    test('a platform note is never marked', () {
      final DirectMessage note = DirectMessage(
        id: 'note',
        senderId: 'me',
        senderName: 'NotarioPH',
        content: 'A note',
        sentAt: nine,
        isSystem: true,
      );
      expect(
        withPeerRead(
          <DirectMessage>[note],
          readBy('peer', eleven),
          selfId: 'me',
        ).single.isRead,
        isFalse,
      );
    });

    test('the same read twice returns the same list (no rebuild)', () {
      final List<DirectMessage> once = withPeerRead(
        thread,
        readBy('peer', ten),
        selfId: 'me',
      );
      expect(
        identical(withPeerRead(once, readBy('peer', ten), selfId: 'me'), once),
        isTrue,
      );
    });
  });

  group(
    'QC6-T02 — exactly one marker, on the newest read outgoing message',
    () {
      test('newest read one, even with a newer unread one after it', () {
        expect(
          seenMarkerId(<DirectMessage>[
            dm('a', senderId: 'me', at: nine, isRead: true),
            dm('b', senderId: 'me', at: ten, isRead: true),
            dm('c', senderId: 'me', at: eleven),
          ], 'me'),
          'b',
        );
      });

      test('none for a thread with nothing of the user\'s read', () {
        expect(
          seenMarkerId(<DirectMessage>[
            dm('a', senderId: 'me', at: nine),
            dm('b', at: ten, isRead: true),
          ], 'me'),
          isNull,
        );
      });

      test('an incoming message never carries it, read or not', () {
        expect(
          seenMarkerId(<DirectMessage>[
            dm('a', senderId: 'me', at: nine, isRead: true),
            dm('b', at: ten, isRead: true),
          ], 'me'),
          'a',
        );
      });
    },
  );

  group('QC6 — the open thread', () {
    testWidgets('QC6-T03 — one "Seen" renders, and moves when a read arrives', (
      WidgetTester tester,
    ) async {
      final FakeDmEvents events = FakeDmEvents();
      await pumpMessages(
        tester,
        qchat: FakeQChat(
          threads: <String, List<DirectMessage>>{
            'c1': <DirectMessage>[
              dm(
                'm1',
                senderId: 'me',
                content: 'first',
                at: nine,
                isRead: true,
              ),
              dm('p1', content: 'reply', at: ten, isRead: true),
              dm('m2', senderId: 'me', content: 'second', at: eleven),
            ],
          },
        ),
        events: events,
        conversationId: 'c1',
      );

      expect(find.text(l10n.msgSeen), findsOneWidget);
      double seenTop() => tester.getTopLeft(find.text(l10n.msgSeen)).dy;
      expect(seenTop(), greaterThan(tester.getTopLeft(find.text('first')).dy));
      expect(seenTop(), lessThan(tester.getTopLeft(find.text('reply')).dy));

      events.read('c1', 'peer', eleven);
      await tester.pumpAndSettle();

      expect(find.text(l10n.msgSeen), findsOneWidget);
      expect(seenTop(), greaterThan(tester.getTopLeft(find.text('second')).dy));
    });

    testWidgets('QC6-T04 — an unread thread renders none, and neither does an '
        'incoming message the user has read', (WidgetTester tester) async {
      await pumpMessages(
        tester,
        qchat: FakeQChat(
          threads: <String, List<DirectMessage>>{
            'c1': <DirectMessage>[
              dm('p1', content: 'from them', at: nine, isRead: true),
              dm('m1', senderId: 'me', content: 'not read yet', at: ten),
            ],
          },
        ),
        conversationId: 'c1',
      );
      expect(find.text(l10n.msgSeen), findsNothing);
    });

    testWidgets('QC6-T05 — the user\'s own read, and a read of another '
        'conversation, mark nothing', (WidgetTester tester) async {
      final FakeDmEvents events = FakeDmEvents();
      await pumpMessages(
        tester,
        qchat: FakeQChat(
          threads: <String, List<DirectMessage>>{
            'c1': <DirectMessage>[
              dm('m1', senderId: 'me', content: 'mine', at: nine),
            ],
          },
        ),
        events: events,
        conversationId: 'c1',
      );
      events
        ..read('c1', 'me', eleven)
        ..read('c2', 'peer', eleven);
      await tester.pumpAndSettle();
      expect(find.text(l10n.msgSeen), findsNothing);
    });

    testWidgets('QC6-T06 — a read heard while the thread is still loading is '
        'applied when it lands', (WidgetTester tester) async {
      final FakeDmEvents events = FakeDmEvents();
      final FakeQChat qchat = FakeQChat(
        threads: <String, List<DirectMessage>>{
          'c1': <DirectMessage>[
            dm('m1', senderId: 'me', content: 'mine', at: nine),
          ],
        },
      )..holdThreads = Completer<void>();
      await pumpMessages(
        tester,
        qchat: qchat,
        events: events,
        conversationId: 'c1',
      );
      events.read('c1', 'peer', ten);
      await tester.pump();
      qchat.holdThreads!.complete();
      await tester.pumpAndSettle();
      expect(find.text(l10n.msgSeen), findsOneWidget);
    });

    testWidgets('QC6-T07 — a screen reader hears "Seen" once, as part of the '
        'message', (WidgetTester tester) async {
      final SemanticsHandle semantics = tester.ensureSemantics();
      await pumpMessages(
        tester,
        qchat: FakeQChat(
          threads: <String, List<DirectMessage>>{
            'c1': <DirectMessage>[
              dm('m1', senderId: 'me', content: 'mine', at: nine, isRead: true),
            ],
          },
        ),
        conversationId: 'c1',
      );
      expect(
        find.bySemanticsLabel(
          RegExp(
            '^${l10n.reqReviewYou}\\. mine\\. .*\\. '
            '${l10n.msgSeen}\$',
          ),
        ),
        findsOneWidget,
      );
      expect(find.bySemanticsLabel(l10n.msgSeen), findsNothing);
      semantics.dispose();
    });
  });

  group('QC6 — the socket', () {
    test('QC6-T08 — dm:read comes through as a read; a payload missing its '
        'time is dropped', () async {
      final FakeSocket socket = FakeSocket();
      final MessageAlerts alerts = MessageAlerts(
        delivery: PushDelivery(
          gateway: PushGateway(NotificationStore(InMemorySecureStore())),
          presenter: NoPresenter(),
        ),
        readHeaders: () async => const <String, String>{
          'Authorization': 'Bearer tok',
        },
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
      await alerts.start();
      final List<DmRead> heard = <DmRead>[];
      final StreamSubscription<DmRead> sub = alerts.reads.listen(heard.add);

      socket
        ..deliver('dm:read', <String, dynamic>{
          'conversationId': 'c1',
          'readerUserId': 'peer',
          'readAt': '2026-10-10T10:00:00.000Z',
        })
        ..deliver('dm:read', <String, dynamic>{
          'conversationId': 'c1',
          'readerUserId': 'peer',
        });
      await Future<void>.delayed(Duration.zero);

      expect(heard, hasLength(1));
      expect(heard.single.readerUserId, 'peer');
      expect(heard.single.readAt, ten);
      // Read on the user room: no thread has to be open, so no room is joined.
      expect(socket.emitted, isEmpty);
      await sub.cancel();
    });
  });
}
