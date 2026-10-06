import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_screen.dart';

/// `WN-283` — the inbox draws a page, not an account.
///
/// **NTF-17 bounds this list on one side only.** Read entries age out and the oldest go
/// first past `retainedLimit`; unread ones are never pruned, and the retention note says
/// so deliberately — an unread entry is something the user has not seen yet. A phone that
/// has been collecting notifications nobody opened therefore holds every one of them, and
/// the centre drew all of them into one `Column` on every build.
void main() {
  final DateTime now = DateTime(2026, 10, 6, 12);

  NotificationInbox inboxOf(int count) => NotificationInbox(<AppNotification>[
    for (int i = 1; i <= count; i++)
      AppNotification(
        id: 'n$i',
        category: NotificationCategory.document,
        title: 'Notice number $i',
        body: 'Open it to read.',
        // Dated apart so they land in one section in a known order.
        receivedAt: now.subtract(Duration(minutes: i)),
        isRead: false,
      ),
  ]);

  Widget wrap(NotificationInbox inbox) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(
      body: NotificationCentreScreen(
        inbox: inbox,
        now: now,
        onOpen: (AppNotification _) {},
        onMarkAllRead: () {},
      ),
    ),
  );

  testWidgets('a long inbox puts twenty rows in the tree', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(wrap(inboxOf(80)));
    await tester.pump();

    expect(find.text('Notice number 1'), findsOneWidget);
    expect(find.text('Notice number 20'), findsOneWidget);
    expect(find.text('Notice number 21'), findsNothing);
    expect(find.text('Showing 20 of 80 notifications.'), findsOneWidget);
  });

  testWidgets('the control draws the next page', (WidgetTester tester) async {
    await tester.pumpWidget(wrap(inboxOf(80)));
    await tester.pump();

    await tester.ensureVisible(find.text('Show more notifications'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Show more notifications'));
    await tester.pumpAndSettle();

    expect(find.text('Notice number 40'), findsOneWidget);
    expect(find.text('Showing 40 of 80 notifications.'), findsOneWidget);
  });

  testWidgets('an inbox that fits says nothing about paging', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(wrap(inboxOf(5)));
    await tester.pump();

    expect(find.text('Notice number 5'), findsOneWidget);
    expect(find.textContaining('Showing'), findsNothing);
  });
}
