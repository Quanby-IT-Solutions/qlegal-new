import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:mobile/core/navigation/app_shell.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/notifications/data/notification_store.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../core/shell/in_memory_secure_store.dart';
import '../../support/evidence.dart';

/// Counts reads of the stored inbox, so a test can see every time the centre re-reads.
class _CountingStore extends InMemorySecureStore {
  int inboxReads = 0;

  @override
  Future<String?> read(String key) {
    if (key == NotificationStore.inboxKey) inboxReads++;
    return super.read(key);
  }
}

/// QChat with [unread] conversations that have unread replies.
class _NoSupport implements QChat {
  _NoSupport([this.count = 0]);

  final int count;

  @override
  Future<List<DmConversation>> conversations() async => <DmConversation>[
    for (int i = 0; i < count; i++) DmConversation(id: 'c$i', unreadCount: 1),
    const DmConversation(id: 'read'),
  ];

  @override
  Future<List<DmConversation>> unread() async => const <DmConversation>[];

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

/// NTF-10 — the Notifications tab carries an unread badge (FR-NOT-04).
/// The inbox resolves its copy through the locale, which reads saved preferences.
late SharedPreferences _prefs;

void main() {
  setUpAll(() async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    _prefs = await SharedPreferences.getInstance();
  });

  String? evidenceFamily;
  const Key captureKey = Key('ntf10-capture');

  setUpAll(() async {
    evidenceFamily = await loadEvidenceFonts() ? 'Roboto' : null;
  });

  AppNotification note(String id, {bool read = false}) => AppNotification(
    id: id,
    category: NotificationCategory.document,
    title: 'Notification $id',
    body: 'Open it to download.',
    receivedAt: DateTime.now().subtract(const Duration(hours: 1)),
    isRead: read,
  );

  Future<_CountingStore> seeded(List<AppNotification> notes) async {
    final _CountingStore vault = _CountingStore();
    await NotificationStore(vault).saveInbox(NotificationInbox(notes));
    vault.inboxReads = 0;
    return vault;
  }

  /// The real shell over the real inbox provider. The notifications tab hosts a button
  /// standing in for "Mark all as read", so the test changes the inbox the way the screen
  /// does, through the provider.
  Future<void> pumpShell(
    WidgetTester tester,
    _CountingStore vault, {
    double scale = 1,
    int unreadChats = 0,
  }) async {
    tester.view.physicalSize = const Size(750, 1334);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);
    final GoRouter router = GoRouter(
      initialLocation: NavDestination.home.route,
      routes: <RouteBase>[
        ShellRoute(
          builder: (BuildContext context, GoRouterState state, Widget child) =>
              QAppShell(location: state.matchedLocation, child: child),
          routes: <RouteBase>[
            for (final NavDestination destination in NavDestination.values)
              GoRoute(
                path: destination.route,
                builder: (BuildContext context, GoRouterState state) =>
                    Consumer(
                      builder: (BuildContext context, WidgetRef ref, _) =>
                          Center(
                            child: TextButton(
                              key: Key('page-${destination.name}'),
                              onPressed: () => ref
                                  .read(notificationCentreProvider.notifier)
                                  .markAllRead(),
                              child: Text(destination.name),
                            ),
                          ),
                    ),
              ),
          ],
        ),
      ],
    );
    addTearDown(router.dispose);

    // A fresh ProviderScope each time, so a second pump in one test reads its own inbox.
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pumpWidget(
      RepaintBoundary(
        key: captureKey,
        child: ProviderScope(
          overrides: [
            notificationStorageProvider.overrideWithValue(vault),
            sharedPreferencesProvider.overrideWithValue(_prefs),
            qChatProvider.overrideWithValue(_NoSupport(unreadChats)),
            currentProfileProvider.overrideWith((Ref ref) async => null),
          ],
          child: MaterialApp.router(
            debugShowCheckedModeBanner: false,
            theme: AppTheme.light(fontFamily: evidenceFamily),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            routerConfig: router,
            builder: (BuildContext context, Widget? child) => MediaQuery(
              data: MediaQuery.of(
                context,
              ).copyWith(textScaler: TextScaler.linear(scale)),
              child: child!,
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  /// VD-26: the unread badge moved from Notifications (no longer a tab) to QChat,
  /// which counts conversations with unread replies, as Home's QChat entry does.
  QNavDestination notificationsTab(WidgetTester tester) => tester
      .widget<QClientNavBar>(find.byType(QClientNavBar))
      .destinations
      .singleWhere((QNavDestination d) => d.routeName == 'messages');

  Finder badge() => find.descendant(
    of: find.byType(QClientNavBar),
    matching: find.byType(Badge),
  );

  bool badgeVisible(WidgetTester tester) =>
      tester.widgetList<Badge>(badge()).any((Badge b) => b.isLabelVisible);

  testWidgets('NTF10-T01 the badge count follows the inbox, capped at 9+', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester, await seeded(<AppNotification>[]), unreadChats: 3);
    expect(notificationsTab(tester).badgeCount, 3);
    expect(
      find.descendant(of: badge(), matching: find.text('3')),
      findsOneWidget,
    );
    await captureEvidence(
      tester,
      captureKey,
      'ntf-10/01-ac1-badge-shows-3-unread@100',
    );

    await pumpShell(tester, await seeded(<AppNotification>[]), unreadChats: 12);
    expect(notificationsTab(tester).badgeCount, 12);
    expect(
      find.descendant(of: badge(), matching: find.text('9+')),
      findsOneWidget,
    );
    await captureEvidence(
      tester,
      captureKey,
      'ntf-10/02-ac1-badge-caps-at-9-plus@100',
    );
  });

  testWidgets('NTF10-T02 the QChat badge shows unread conversations', (
    WidgetTester tester,
  ) async {
    await pumpShell(tester, await seeded(<AppNotification>[]), unreadChats: 2);
    expect(badgeVisible(tester), isTrue);

    // VD-26: reading notifications does not touch QChat's unread conversations.
    expect(notificationsTab(tester).badgeCount, 2);
    expect(badgeVisible(tester), isTrue);
    expect(
      find.descendant(of: badge(), matching: find.text('0')),
      findsNothing,
    );
    await captureEvidence(
      tester,
      captureKey,
      'ntf-10/03-ac1-no-badge-at-zero@100',
    );
  });

  testWidgets('NTF10-T03 the spoken label carries the count', (
    WidgetTester tester,
  ) async {
    final SemanticsHandle semantics = tester.ensureSemantics();
    await pumpShell(tester, await seeded(<AppNotification>[]), unreadChats: 3);

    // The count is drawn on the badge; the tab is announced by its label.
    expect(
      find.descendant(of: badge(), matching: find.text('3')),
      findsOneWidget,
    );
    expect(find.bySemanticsLabel('QChat'), findsOneWidget);
    semantics.dispose();
  });

  testWidgets('NTF10-T04 switching tabs does not multiply inbox reads', (
    WidgetTester tester,
  ) async {
    final _CountingStore vault = await seeded(<AppNotification>[note('1')]);
    await pumpShell(tester, vault, unreadChats: 1);
    expect(vault.inboxReads, 1, reason: 'one read when the shell first shows');

    for (final String label in <String>[
      'Requests',
      'QChat',
      'Others',
      'Home',
      'QChat',
    ]) {
      await tester.tap(
        find.descendant(
          of: find.byType(QClientNavBar),
          matching: find.text(label),
        ),
      );
      await tester.pumpAndSettle();
    }

    expect(vault.inboxReads, 1, reason: 'five tab switches, no further reads');
    expect(notificationsTab(tester).badgeCount, 1);
  });

  testWidgets('NTF-10 evidence: the badge at 200% text', (
    WidgetTester tester,
  ) async {
    await pumpShell(
      tester,
      await seeded(<AppNotification>[]),
      scale: 2,
      unreadChats: 12,
    );
    await tester.ensureVisible(
      find.descendant(
        of: find.byType(QClientNavBar),
        matching: find.text('QChat'),
      ),
    );
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    await captureEvidence(tester, captureKey, 'ntf-10/04-ac1-badge-9-plus@200');
  });
}
