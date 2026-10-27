import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;

import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/notifications/data/message_alerts.dart';
import 'package:mobile/features/notifications/data/notification_presenter.dart';
import 'package:mobile/features/notifications/data/notification_store.dart';
import 'package:mobile/features/notifications/data/push_gateway.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/domain/push_payload.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// The server's view: conversation c1 has unread messages.
class _Support implements QChat {
  final List<String> markedRead = <String>[];

  @override
  Future<List<DmConversation>> unread() async => <DmConversation>[
    DmConversation(
      id: 'c1',
      unreadCount: 2,
      lastMessageAt: DateTime(2026, 10, 5, 14),
      participantIds: const <String>['enp-1'],
      participantNames: const <String>['Test Account Two'],
    ),
  ];

  @override
  Future<void> markRead(String conversationId) async =>
      markedRead.add(conversationId);

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _FakeSocket implements io.Socket {
  final Map<String, void Function(Object?)> handlers =
      <String, void Function(Object?)>{};

  void deliver(String event, Object? data) => handlers[event]?.call(data);

  @override
  Function() on(String event, dynamic Function(dynamic) handler) {
    handlers[event] = (Object? data) => handler(data);
    return () => handlers.remove(event);
  }

  @override
  io.Socket connect() => this;

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Presenter implements NotificationPresenter {
  @override
  Future<void> show(PushPayload payload, LockScreenPreview preview) async {}

  @override
  Future<void> dismiss(String payloadId) async {}

  @override
  Future<void> dismissAll() async {}

  @override
  Stream<String> get taps => const Stream<String>.empty();

  @override
  Future<String?> takeLaunchTap() async => null;
}

AppNotification _document({bool read = false}) => AppNotification(
  id: 'doc-1',
  category: NotificationCategory.document,
  title: 'Your document is ready',
  body: 'Open it to download.',
  receivedAt: DateTime(2026, 10, 5, 9),
  isRead: read,
);

/// A message card; read, it is what a phone stored after "Mark all as read".
AppNotification _messageCard({required bool read}) => AppNotification(
  id: supportConversationNotificationId('c1'),
  category: NotificationCategory.message,
  title: 'New message from Test Account Two',
  body: '',
  receivedAt: DateTime(2026, 10, 5, 8),
  isRead: read,
);

/// NTF-23 — a message card is the unread state of its conversation: it is never stored,
/// "Mark all as read" does not clear it (only opening the conversation does), and the
/// centre rebuilds when a message arrives.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  late InMemorySecureStore vault;
  late _Support support;
  late ProviderContainer c;

  setUp(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    final SharedPreferences prefs = await SharedPreferences.getInstance();
    vault = InMemorySecureStore();
    support = _Support();
    c = ProviderContainer(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(prefs),
        notificationStorageProvider.overrideWithValue(vault),
        qChatProvider.overrideWithValue(support),
        currentProfileProvider.overrideWith((Ref ref) async => null),
      ],
    );
    addTearDown(c.dispose);
  });

  AppNotification messageCard(NotificationInbox inbox) =>
      inbox.notifications.singleWhere(
        (AppNotification n) => n.category == NotificationCategory.message,
      );

  test('a stored "read" copy no longer hides an unread conversation', () async {
    await NotificationStore(
      vault,
    ).saveInbox(NotificationInbox(<AppNotification>[_messageCard(read: true)]));

    final NotificationInbox inbox = await c.read(
      notificationCentreProvider.future,
    );

    expect(messageCard(inbox).isRead, isFalse);
  });

  test(
    '"Mark all as read" leaves message cards unread and tells no server',
    () async {
      await NotificationStore(
        vault,
      ).saveInbox(NotificationInbox(<AppNotification>[_document()]));
      await c.read(notificationCentreProvider.future);

      await c.read(notificationCentreProvider.notifier).markAllRead();
      final NotificationInbox after = c.read(notificationCentreProvider).value!;

      expect(
        after.notifications
            .singleWhere((AppNotification n) => n.id == 'doc-1')
            .isRead,
        isTrue,
      );
      expect(messageCard(after).isRead, isFalse);
      expect(support.markedRead, isEmpty);
    },
  );

  test('no message card is ever written to the stored inbox', () async {
    await c.read(notificationCentreProvider.future);
    final String cardId = supportConversationNotificationId('c1');

    await c.read(notificationCentreProvider.notifier).markRead(cardId);
    await c.read(notificationCentreProvider.notifier).markAllRead();

    final NotificationInbox stored = await NotificationStore(vault).readInbox();
    expect(
      stored.notifications.where(
        (AppNotification n) => n.category == NotificationCategory.message,
      ),
      isEmpty,
    );
  });

  test('"Mark all as read" is offered only when it can clear something', () {
    final NotificationInbox onlyMessages = NotificationInbox(<AppNotification>[
      _messageCard(read: false),
    ]);
    final NotificationInbox withDocument = NotificationInbox(<AppNotification>[
      _messageCard(read: false),
      _document(),
    ]);

    expect(onlyMessages.markableUnreadCount, 0);
    expect(withDocument.markableUnreadCount, 1);
  });

  test(
    'a conversation update is reported, so the centre can rebuild',
    () async {
      final _FakeSocket socket = _FakeSocket();
      final List<String> updated = <String>[];
      final MessageAlerts alerts = MessageAlerts(
        delivery: PushDelivery(
          gateway: PushGateway(NotificationStore(InMemorySecureStore())),
          presenter: _Presenter(),
        ),
        readHeaders: () async => const <String, String>{
          'Authorization': 'Bearer tok',
        },
        isUnread: (String _) async => false,
        redactedPreview: () =>
            const LockScreenPreview(title: 'NotarioPH', body: 'New message'),
        buildPayload: (String id, DateTime at) => PushPayload(
          id: supportConversationNotificationId(id),
          category: NotificationCategory.message,
          title: 'New message',
          body: '',
          sentAt: at,
        ),
        onConversationUpdated: updated.add,
        connect: (String uri, Map<String, Object?> options) => socket,
      );
      await alerts.start();

      socket.deliver(MessageAlerts.conversationUpdated, <String, Object?>{
        'conversationId': 'c1',
      });

      expect(updated, <String>['c1']);
    },
  );
}
