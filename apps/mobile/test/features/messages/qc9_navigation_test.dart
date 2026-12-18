import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/help/presentation/screens/messages_route.dart';
import 'package:mobile/features/help/presentation/screens/messages_screen.dart';
import 'package:mobile/features/messages/data/qchat.dart';

import 'support/qchat_harness.dart';

/// QC-9 (PAL-120): QChat has a home in navigation.
///
/// D-4 (Miguel, 2026-10-11): an entry on Home with the unread count, not a fifth tab, so
/// Annex A-2's binding bar is unchanged.
void main() {

  DmConversation row(String id, int unread) =>
      DmConversation(id: id, unreadCount: unread);

  // Client home redesign: Home no longer draws a Messages entry; QChat is the bottom
  // bar's tab, with the unread badge (VD-26).
  group('QC9 — the Messages list', () {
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
      // VD-45: the unread count is a small brand-blue pill on the row; the words
      // "2 unread" stay in the row's spoken label.
      expect(find.byKey(const Key('qchat-unread-dot')), findsOneWidget);
      expect(
        find.descendant(
          of: find.byKey(const Key('qchat-unread-dot')),
          matching: find.text('2'),
        ),
        findsOneWidget,
      );
      expect(find.byIcon(Icons.autorenew), findsNothing);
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
}
