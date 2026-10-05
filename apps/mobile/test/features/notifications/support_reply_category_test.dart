import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/help/data/support_messages.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/notifications/data/notification_store.dart';
import 'package:mobile/features/notifications/data/push_gateway.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/domain/push_payload.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_screen.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// Answers `unread()` with a fixed list; everything else is unused here.
class _Support implements SupportMessages {
  _Support(this.unreadConversations);
  final List<SupportConversation> unreadConversations;

  @override
  Future<List<SupportConversation>> unread() async => unreadConversations;

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

/// NTF-5 — FR-NOT-05: a support reply is one category, `message`, everywhere.
/// The inbox resolves its copy through the locale, which reads saved preferences.
late SharedPreferences _prefs;

void main() {
  setUpAll(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    _prefs = await SharedPreferences.getInstance();
  });

  final AppL10n l10n = lookupAppL10n(AppLocale.english);
  final DateTime at = DateTime.utc(2026, 10, 1, 4);
  const LockScreenPreview redacted = LockScreenPreview(title: '', body: '');
  final SupportConversation conversation = SupportConversation(
    id: 'c1',
    unreadCount: 1,
    lastMessageAt: at,
  );

  late InMemorySecureStore vault;
  late NotificationStore store;

  setUp(() {
    vault = InMemorySecureStore();
    store = NotificationStore(vault);
  });

  Future<void> switchOff(NotificationCategory category) => store
      .savePreferences(const NotificationPreferences().toggle(category, false));

  ProviderContainer centre() {
    final ProviderContainer c = ProviderContainer(
      overrides: [
        notificationStorageProvider.overrideWithValue(vault),
        sharedPreferencesProvider.overrideWithValue(_prefs),
        supportMessagesProvider.overrideWithValue(
          _Support(<SupportConversation>[conversation]),
        ),
        currentProfileProvider.overrideWith((Ref ref) async => null),
      ],
    );
    addTearDown(c.dispose);
    return c;
  }

  List<AppNotification> cardsFor(NotificationInbox inbox, String id) => inbox
      .notifications
      .where(
        (AppNotification n) =>
            supportConversationIdFromNotificationId(n.id) == id,
      )
      .toList();

  test('NTF5-T01 the banner and the card for one reply carry one category', () {
    final PushPayload banner = supportMessagePayload('c1', at, l10n);
    final AppNotification card = supportReplyNotification(
      conversation,
      title: 'New message',
    );

    expect(banner.category, card.category);
    expect(card.category, NotificationCategory.message);
    // And one id, so the merge collapses them into one card (`WN-256`).
    expect(banner.id, card.id);
  });

  group('NTF5-T02 Messages off', () {
    test('no banner', () async {
      await switchOff(NotificationCategory.message);
      final PushDecision decision = await PushGateway(store).receive(
        supportMessagePayload('c1', at, l10n),
        at: at,
        locked: false,
        redacted: redacted,
      );
      expect(decision.shouldDisplay, isFalse);
      expect(decision.suppressedBy, PushSuppression.categoryOff);
    });

    test('the card is still in the centre, as a message', () async {
      await switchOff(NotificationCategory.message);
      final NotificationInbox inbox = await centre().read(
        notificationCentreProvider.future,
      );
      final List<AppNotification> cards = cardsFor(inbox, 'c1');
      expect(cards, hasLength(1));
      expect(cards.single.category, NotificationCategory.message);
    });

    testWidgets('drawn with the message icon, not the profile one', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: Scaffold(
            body: NotificationCentreScreen(
              inbox: NotificationInbox(<AppNotification>[
                supportReplyNotification(conversation, title: 'New message'),
              ]),
              now: at,
              onOpen: (AppNotification _) {},
              onMarkAllRead: () {},
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      bool icon(String asset) => tester
          .widgetList<QIcon>(find.byType(QIcon))
          .any((QIcon i) => i.asset == asset);
      expect(icon(QIcons.chat), isTrue);
      expect(icon(QIcons.profile), isFalse);
    });
  });

  group('NTF5-T03 Your account off leaves support replies alone', () {
    test('the banner still shows', () async {
      await switchOff(NotificationCategory.account);
      final PushDecision decision = await PushGateway(store).receive(
        supportMessagePayload('c1', at, l10n),
        at: at,
        locked: false,
        redacted: redacted,
      );
      expect(decision.shouldDisplay, isTrue);
    });

    test('and so does the card', () async {
      await switchOff(NotificationCategory.account);
      final NotificationInbox inbox = await centre().read(
        notificationCentreProvider.future,
      );
      expect(cardsFor(inbox, 'c1'), hasLength(1));
    });
  });

  group('NTF5-T04 one conversation, one card, across the change', () {
    test(
      'stored cards under the old id and category collapse into one',
      () async {
        // What a phone can hold today: a pre-`WN-256` card keyed `dm:c1`, and a card saved
        // as `account` when mark-read wrote the merged list back.
        await store.saveInbox(
          NotificationInbox(<AppNotification>[
            AppNotification(
              id: 'dm:c1',
              category: NotificationCategory.account,
              title: 'Old',
              body: '',
              receivedAt: at.subtract(const Duration(days: 2)),
              isRead: true,
            ),
            AppNotification(
              id: supportConversationNotificationId('c1'),
              category: NotificationCategory.account,
              title: 'Saved',
              body: '',
              receivedAt: at.subtract(const Duration(hours: 1)),
            ),
            AppNotification(
              id: 'doc-1',
              category: NotificationCategory.document,
              title: 'Your document is ready',
              body: '',
              receivedAt: at,
            ),
          ]),
        );

        final NotificationInbox inbox = await centre().read(
          notificationCentreProvider.future,
        );

        final List<AppNotification> cards = cardsFor(inbox, 'c1');
        expect(cards, hasLength(1));
        expect(cards.single.category, NotificationCategory.message);
        // Everything that is not a support card is left exactly as it was.
        expect(
          inbox.notifications.where((AppNotification n) => n.id == 'doc-1'),
          hasLength(1),
        );
      },
    );

    test('a read conversation keeps its card, read, under message', () {
      final NotificationInbox canonical = withCanonicalSupportCards(
        NotificationInbox(<AppNotification>[
          AppNotification(
            id: 'dm:c2',
            category: NotificationCategory.account,
            title: 'Old',
            body: '',
            receivedAt: at,
            isRead: true,
          ),
        ]),
      );
      final AppNotification card = canonical.notifications.single;
      expect(card.id, supportConversationNotificationId('c2'));
      expect(card.category, NotificationCategory.message);
      expect(card.isRead, isTrue);
    });
  });
}
