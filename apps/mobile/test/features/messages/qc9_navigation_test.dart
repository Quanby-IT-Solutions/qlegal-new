import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/help/presentation/screens/messages_route.dart';
import 'package:mobile/features/help/presentation/screens/messages_screen.dart';
import 'package:mobile/features/home/domain/home_summary.dart';
import 'package:mobile/features/home/presentation/screens/home_dashboard.dart';
import 'package:mobile/features/home/presentation/screens/home_route.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

import 'support/qchat_harness.dart';

/// QC-9 (PAL-120): QChat has a home in navigation.
///
/// D-4 (Miguel, 2026-10-11): an entry on Home with the unread count, not a fifth tab, so
/// Annex A-2's binding bar is unchanged.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  DmConversation row(String id, int unread) =>
      DmConversation(id: id, unreadCount: unread);

  group('QC9 — the Home entry', () {
    Widget dashboard({VoidCallback? onOpen, int? unread}) => MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: AnalyticsScope(
        service: AnalyticsService.disabled(),
        child: Scaffold(
          body: HomeDashboard(
            summary: const HomeSummary(firstName: 'Maria'),
            now: DateTime(2026, 10, 11, 9),
            onStartRequest: () {},
            onOpenSettings: () {},
            onSeeAllDocuments: () {},
            onOpenDocument: (_) {},
            onOpenMessages: onOpen,
            unreadConversations: unread,
          ),
        ),
      ),
    );

    testWidgets('QC9-T01 — shows the count in words, says it, and opens on one '
        'tap', (WidgetTester tester) async {
      final SemanticsHandle semantics = tester.ensureSemantics();
      int opened = 0;
      await tester.pumpWidget(dashboard(onOpen: () => opened++, unread: 3));
      await tester.pumpAndSettle();

      final Finder entry = find.byKey(const Key('home-messages'));
      expect(entry, findsOneWidget);
      expect(
        find.descendant(
          of: entry,
          matching: find.text(l10n.homeMessagesUnreadConversations(3)),
        ),
        findsOneWidget,
      );
      expect(
        // One stop between parts, and none doubled at the end (QC-DEV-2).
        find.bySemanticsLabel(
          'Messages. New messages in 3 conversations. Chat with your notary or '
          'our support team',
        ),
        findsOneWidget,
      );
      await tester.ensureVisible(entry);
      // ensureVisible scrolls without drawing; the tap needs the frame it scrolled to.
      await tester.pumpAndSettle();
      await tester.tap(entry);
      expect(opened, 1);
      semantics.dispose();
    });

    testWidgets('unread wears an unread icon, not the "loading" arrows '
        '(MQA, 2026-10-30)', (WidgetTester tester) async {
      await tester.pumpWidget(dashboard(onOpen: () {}, unread: 3));
      await tester.pumpAndSettle();
      final Finder entry = find.byKey(const Key('home-messages'));
      expect(
        find.descendant(
          of: entry,
          matching: find.byIcon(Icons.mark_chat_unread_outlined),
        ),
        findsOneWidget,
      );
      expect(
        find.descendant(of: entry, matching: find.byIcon(Icons.autorenew)),
        findsNothing,
      );
    });

    testWidgets('the Messages list marks an unread conversation the same way', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: AnalyticsScope(
            service: AnalyticsService.disabled(),
            child: MessagesScreen(
              conversations: <DmConversation>[
                DmConversation(
                  id: 'c-1',
                  unreadCount: 2,
                  participantNames: const <String>['Atty. Maria Santos'],
                  participantIds: const <String>['enp-1'],
                ),
              ],
              selfId: 'client-1',
              onOpen: (_) {},
              onBack: () {},
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text(l10n.msgUnreadBadge(2)), findsOneWidget);
      expect(find.byIcon(Icons.mark_chat_unread_outlined), findsOneWidget);
      expect(find.byIcon(Icons.autorenew), findsNothing);
    });

    testWidgets('QC9-T02 — no badge for zero or an unknown count; no entry '
        'without a way in', (WidgetTester tester) async {
      await tester.pumpWidget(dashboard(onOpen: () {}, unread: 0));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('home-messages')), findsOneWidget);
      expect(find.textContaining('New messages'), findsNothing);

      await tester.pumpWidget(dashboard(onOpen: () {}));
      await tester.pumpAndSettle();
      expect(find.textContaining('New messages'), findsNothing);

      await tester.pumpWidget(dashboard());
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('home-messages')), findsNothing);
    });
  });

  group('QC9-T03 — the count is the server\'s, summed', () {
    test(
      'summed across conversations, and asked again on live events',
      () async {
        final FakeQChat qchat = FakeQChat(
          conversations: <DmConversation>[
            row('a', 2),
            row('b', 3),
            row('c', 0),
          ],
        );
        final FakeDmEvents events = FakeDmEvents();
        final ProviderContainer container = ProviderContainer(
          overrides: [
            qChatProvider.overrideWithValue(qchat),
            dmEventsProvider.overrideWithValue(events),
          ],
        );
        addTearDown(container.dispose);
        final ProviderSubscription<AsyncValue<int>> sub = container.listen(
          unreadConversationsProvider,
          (_, _) {},
        );
        addTearDown(sub.close);

        expect(await container.read(unreadConversationsProvider.future), 2);

        // A conversation changed on the server: its new count, not a local +1.
        qchat.conversationList = <DmConversation>[row('a', 1), row('b', 0)];
        events.update('b');
        await Future<void>.delayed(Duration.zero);
        expect(await container.read(unreadConversationsProvider.future), 1);

        // A read reported on the connection asks again too.
        qchat.conversationList = <DmConversation>[row('a', 0)];
        events.read('a', 'me', DateTime.utc(2026, 10, 11));
        await Future<void>.delayed(Duration.zero);
        expect(await container.read(unreadConversationsProvider.future), 0);
      },
    );
  });

  group('QC9-T04 — from the real Home route', () {
    Future<void> pumpHome(
      WidgetTester tester, {
      required UserProfile? profile,
    }) async {
      final GoRouter router = GoRouter(
        routes: <RouteBase>[
          GoRoute(
            path: '/',
            builder: (_, _) => const Scaffold(
              body: HomeRoute(summary: HomeSummary(firstName: 'Maria')),
            ),
          ),
          GoRoute(
            path: AppRoutes.messages,
            builder: (_, _) => const Scaffold(body: Text('messages-screen')),
          ),
        ],
      );
      addTearDown(router.dispose);
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            qChatProvider.overrideWithValue(
              FakeQChat(
                conversations: <DmConversation>[row('a', 2), row('b', 3)],
              ),
            ),
            dmEventsProvider.overrideWithValue(FakeDmEvents()),
            currentProfileProvider.overrideWith((Ref ref) async => profile),
            documentListControllerProvider.overrideWith(_NoDocuments.new),
          ],
          child: MaterialApp.router(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            routerConfig: router,
            builder: (BuildContext context, Widget? child) => AnalyticsScope(
              service: AnalyticsService.disabled(),
              child: child!,
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('signed in: conversations with unread messages, and one tap to '
        'Messages', (WidgetTester tester) async {
      await pumpHome(tester, profile: qchatSelf);
      final Finder entry = find.byKey(const Key('home-messages'));
      expect(
        // Two conversations hold the five unread messages (MQA-13).
        find.descendant(
          of: entry,
          matching: find.text(l10n.homeMessagesUnreadConversations(2)),
        ),
        findsOneWidget,
      );
      await tester.ensureVisible(entry);
      // ensureVisible scrolls without drawing; the tap needs the frame it scrolled to.
      await tester.pumpAndSettle();
      await tester.tap(entry);
      await tester.pumpAndSettle();
      expect(find.text('messages-screen'), findsOneWidget);
    });

    testWidgets('no session: no entry to a gated screen', (
      WidgetTester tester,
    ) async {
      await pumpHome(tester, profile: null);
      expect(find.byKey(const Key('home-messages')), findsNothing);
    });
  });
}

class _NoDocuments extends DocumentListController {
  @override
  Future<DocumentList> build() async => const DocumentList(documents: []);
}
