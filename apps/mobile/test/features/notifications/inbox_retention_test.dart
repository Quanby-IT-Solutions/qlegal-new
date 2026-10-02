import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/notifications/data/notification_store.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// NTF-17 — the stored inbox is bounded: read entries age out, unread ones never do.
void main() {
  final DateTime now = DateTime(2026, 10, 2, 12);

  AppNotification note(String id, {required int daysAgo, bool read = true}) =>
      AppNotification(
        id: id,
        category: NotificationCategory.document,
        title: 'Notification $id',
        body: 'Open it to download.',
        receivedAt: now.subtract(
          Duration(days: daysAgo, minutes: id.hashCode % 60),
        ),
        isRead: read,
      );

  Set<String> ids(NotificationInbox inbox) =>
      inbox.notifications.map((AppNotification n) => n.id).toSet();

  test(
    'NTF17-T01 read entries older than 90 days are dropped; unread ones stay',
    () {
      final NotificationInbox inbox = NotificationInbox(<AppNotification>[
        note('recent-read', daysAgo: 10),
        note('old-read', daysAgo: 91),
        note('old-unread', daysAgo: 400, read: false),
        note('edge-read', daysAgo: 89),
      ]);

      final NotificationInbox pruned = inbox.pruned(now);

      expect(ids(pruned), <String>{'recent-read', 'old-unread', 'edge-read'});
      expect(pruned.unreadCount, inbox.unreadCount);
    },
  );

  test(
    'NTF17-T02 past the cap the oldest read entries go first, newest and unread kept',
    () {
      final NotificationInbox inbox = NotificationInbox(<AppNotification>[
        for (int i = 0; i < 110; i++) note('read-$i', daysAgo: i % 60),
        for (int i = 0; i < 5; i++) note('unread-$i', daysAgo: 80, read: false),
      ]);

      final NotificationInbox pruned = inbox.pruned(now);

      expect(pruned.notifications, hasLength(NotificationInbox.retainedLimit));
      expect(pruned.unreadCount, 5, reason: 'no unread entry is ever pruned');
      // Every survivor is at least as new as every dropped read entry.
      final Set<String> dropped = ids(inbox).difference(ids(pruned));
      expect(dropped, hasLength(15));
      final DateTime oldestKeptRead = pruned.notifications
          .where((AppNotification n) => n.isRead)
          .map((AppNotification n) => n.receivedAt)
          .reduce((DateTime a, DateTime b) => a.isBefore(b) ? a : b);
      for (final AppNotification n in inbox.notifications) {
        if (dropped.contains(n.id)) {
          expect(n.isRead, isTrue);
          expect(n.receivedAt.isAfter(oldestKeptRead), isFalse);
        }
      }
    },
  );

  test('more unread entries than the cap are all kept', () {
    final NotificationInbox inbox = NotificationInbox(<AppNotification>[
      for (int i = 0; i < 120; i++) note('unread-$i', daysAgo: 1, read: false),
    ]);
    expect(inbox.pruned(now).notifications, hasLength(120));
  });

  test('an inbox already inside the rule is returned unchanged', () {
    final NotificationInbox inbox = NotificationInbox(<AppNotification>[
      note('a', daysAgo: 1),
      note('b', daysAgo: 2, read: false),
    ]);
    expect(identical(inbox.pruned(now), inbox), isTrue);
  });

  test(
    'NTF17-T03 an oversized stored inbox is pruned on read, and saves are pruned too',
    () async {
      final InMemorySecureStore vault = InMemorySecureStore();
      // Written by a store with no clock problem: an older install's oversized drawer.
      final NotificationStore older = NotificationStore(
        vault,
        now: () => DateTime(2020),
      );
      await older.saveInbox(
        NotificationInbox(<AppNotification>[
          for (int i = 0; i < 130; i++) note('r$i', daysAgo: i % 30),
          note('stale', daysAgo: 200),
          note('waiting', daysAgo: 200, read: false),
        ]),
      );

      final NotificationStore store = NotificationStore(vault, now: () => now);
      final NotificationInbox read = await store.readInbox();
      expect(read.notifications, hasLength(NotificationInbox.retainedLimit));
      expect(ids(read), contains('waiting'));
      expect(ids(read), isNot(contains('stale')));

      await store.saveInbox(read.markAllRead());
      final NotificationInbox reread = await NotificationStore(
        vault,
        now: () => now,
      ).readInbox();
      // 'waiting' was kept only because it was unread. Once read, it is a read entry
      // 200 days old, and the save drops it like any other.
      expect(
        reread.notifications,
        hasLength(NotificationInbox.retainedLimit - 1),
      );
      expect(ids(reread), isNot(contains('waiting')));
      expect(reread.unreadCount, 0);
    },
  );
}
