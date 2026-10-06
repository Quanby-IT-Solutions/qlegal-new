import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/help/data/support_messages.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/help/presentation/screens/messages_route.dart';
import 'package:mobile/features/notifications/data/device_notification_presenter.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';
import 'package:mobile/features/notifications/data/notification_presenter.dart';
import 'package:mobile/features/notifications/data/notification_store.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/domain/push_payload.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// Records what it was asked to clear; shows nothing.
class _RecordingPresenter implements NotificationPresenter {
  @override
  Future<void> dismissAll() async {}

  final List<String> dismissed = <String>[];

  @override
  Future<void> dismiss(String payloadId) async => dismissed.add(payloadId);

  @override
  Future<void> show(PushPayload payload, LockScreenPreview preview) async {}

  @override
  Stream<String> get taps => const Stream<String>.empty();

  @override
  Future<String?> takeLaunchTap() async => null;
}

/// A thread that loads, with nothing else to say.
class _Support implements SupportMessages {
  @override
  Future<List<DirectMessage>> messages(String conversationId) async =>
      const <DirectMessage>[];

  @override
  Future<List<SupportConversation>> conversations() async =>
      const <SupportConversation>[];

  @override
  Future<List<SupportConversation>> unread() async =>
      const <SupportConversation>[];

  @override
  Future<void> markRead(String conversationId) async {}

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Denied implements NotificationPermission {
  @override
  Future<NotificationAuthorization> status() async =>
      NotificationAuthorization.denied;

  @override
  Future<NotificationAuthorization> request() async =>
      NotificationAuthorization.denied;

  @override
  Future<bool> openSettings() async => false;
}

/// NTF-11 — reading something in the app clears its banner from the lock screen.
/// The inbox resolves its copy through the locale, which reads saved preferences.
late SharedPreferences _prefs;

void main() {
  setUpAll(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    _prefs = await SharedPreferences.getInstance();
  });

  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  testWidgets(
    'NTF11-T01 opening a conversation clears its banner, once, under the id it was shown with',
    (WidgetTester tester) async {
      final _RecordingPresenter presenter = _RecordingPresenter();
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            notificationPresenterProvider.overrideWithValue(presenter),
            sharedPreferencesProvider.overrideWithValue(_prefs),
            supportMessagesProvider.overrideWithValue(_Support()),
            notificationStorageProvider.overrideWithValue(
              InMemorySecureStore(),
            ),
            currentProfileProvider.overrideWith((Ref ref) async => null),
          ],
          child: MaterialApp(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            home: Scaffold(
              body: MessagesRoute(onBack: () {}, conversationId: 'c1'),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // The id the banner for this conversation is raised under (the plugin keys both
      // show and cancel on its hash).
      final String shownAs = supportMessagePayload(
        'c1',
        DateTime(2026, 10, 2),
        l10n,
      ).id;
      expect(presenter.dismissed, <String>[shownAs]);
      expect(
        shownAs.hashCode,
        supportConversationNotificationId('c1').hashCode,
      );
    },
  );

  test(
    'NTF11-T02 clearing a banner that is not showing is a no-op, not an error',
    () async {
      // No plugin behind it in a test, so every platform call fails: the presenter's
      // contract is that a missing banner is never an error for the caller.
      final DeviceNotificationPresenter presenter = DeviceNotificationPresenter(
        permission: _Denied(),
        channelNameOf: (NotificationCategory category) => category.name,
      );
      addTearDown(presenter.dispose);
      await expectLater(
        presenter.dismiss(supportConversationNotificationId('nothing-here')),
        completes,
      );
    },
  );

  group('NTF11-T03 opening a card in the centre', () {
    late _RecordingPresenter presenter;
    late ProviderContainer container;

    setUp(() async {
      presenter = _RecordingPresenter();
      final InMemorySecureStore vault = InMemorySecureStore();
      await NotificationStore(vault).saveInbox(
        NotificationInbox(<AppNotification>[
          AppNotification(
            id: 'doc-1',
            category: NotificationCategory.document,
            title: 'Your document is ready',
            body: 'Open it to download.',
            receivedAt: DateTime(2026, 10, 2, 9),
          ),
          AppNotification(
            id: supportConversationNotificationId('c1'),
            category: NotificationCategory.message,
            title: 'New message',
            body: '',
            receivedAt: DateTime(2026, 10, 2, 9),
          ),
        ]),
      );
      container = ProviderContainer(
        overrides: [
          notificationPresenterProvider.overrideWithValue(presenter),
          notificationStorageProvider.overrideWithValue(vault),
          sharedPreferencesProvider.overrideWithValue(_prefs),
          supportMessagesProvider.overrideWithValue(_Support()),
          currentProfileProvider.overrideWith((Ref ref) async => null),
        ],
      );
      addTearDown(container.dispose);
      await container.read(notificationCentreProvider.future);
    });

    test('clears a document banner under the card id', () async {
      await container
          .read(notificationCentreProvider.notifier)
          .markRead('doc-1');
      expect(presenter.dismissed, <String>['doc-1']);
    });

    test(
      'leaves a support reply to the thread, so one tap never clears twice',
      () async {
        await container
            .read(notificationCentreProvider.notifier)
            .markRead(supportConversationNotificationId('c1'));
        expect(presenter.dismissed, isEmpty);
      },
    );
  });
}
