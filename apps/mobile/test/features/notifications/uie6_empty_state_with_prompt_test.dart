import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_screen.dart';

/// UI pass 1014 finding 6: the permission card and the empty state under it said the same
/// sentence twice.
void main() {
  Future<AppL10n> pump(WidgetTester tester, {required bool asking}) async {
    tester.view.physicalSize = const Size(750, 1334);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: Scaffold(
          body: NotificationCentreScreen(
            inbox: NotificationInbox(<AppNotification>[]),
            now: DateTime(2026, 10, 14, 12),
            onOpen: (AppNotification _) {},
            onMarkAllRead: () {},
            prePromptMoment: asking
                ? PermissionMoment.notificationCentreOpened
                : null,
            onAllowNotifications: asking ? () {} : null,
            onDeclineNotifications: asking ? () {} : null,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    return tester.element(find.byType(NotificationCentreScreen)).l10n;
  }

  testWidgets(
    'UIE6-T01 while the permission card shows, the empty body does not repeat it',
    (WidgetTester tester) async {
      final AppL10n l10n = await pump(tester, asking: true);
      expect(find.text(l10n.notPrePromptBody), findsOneWidget);
      expect(find.text(l10n.notEmptyTitle), findsOneWidget);
      expect(find.text(l10n.notEmptyBodyWhileAsking), findsOneWidget);
      expect(find.text(l10n.notEmptyBody), findsNothing);
    },
  );

  testWidgets('UIE6-T02 without the card, the empty state keeps its own text', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await pump(tester, asking: false);
    expect(find.text(l10n.notEmptyBody), findsOneWidget);
    expect(find.text(l10n.notEmptyBodyWhileAsking), findsNothing);
  });
}
