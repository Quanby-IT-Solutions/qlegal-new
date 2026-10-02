import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_screen.dart';

import '../../support/evidence.dart';

/// NTF-7 — the Unread filter's empty state says "all caught up", not "nothing arrived".
void main() {
  String? evidenceFamily;
  const Key captureKey = Key('ntf7-capture');
  final DateTime now = DateTime(2026, 10, 2, 12);

  setUpAll(() async {
    evidenceFamily = await loadEvidenceFonts() ? 'Roboto' : null;
  });

  AppNotification read(String id, String title, int hour) => AppNotification(
    id: id,
    category: NotificationCategory.document,
    title: title,
    body: 'Open it to download.',
    receivedAt: DateTime(2026, 10, 2, hour),
    isRead: true,
  );

  final NotificationInbox allRead = NotificationInbox(<AppNotification>[
    read('n1', 'Your document is ready', 10),
    read('n2', 'Your notary is ready', 9),
    read('n3', 'Your document was signed', 8),
  ]);

  Future<void> pumpCentre(
    WidgetTester tester,
    NotificationInbox inbox, {
    double scale = 1,
  }) async {
    tester.view.physicalSize = const Size(750, 1334);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      RepaintBoundary(
        key: captureKey,
        child: MaterialApp(
          debugShowCheckedModeBanner: false,
          theme: AppTheme.light(fontFamily: evidenceFamily),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          builder: (BuildContext context, Widget? child) => MediaQuery(
            data: MediaQuery.of(
              context,
            ).copyWith(textScaler: TextScaler.linear(scale)),
            child: child!,
          ),
          home: Scaffold(
            body: NotificationCentreScreen(
              inbox: inbox,
              now: now,
              onOpen: (AppNotification _) {},
              onMarkAllRead: () {},
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  AppL10n l10nOf(WidgetTester tester) =>
      tester.element(find.byType(NotificationCentreScreen)).l10n;

  Future<void> tapChip(WidgetTester tester, String key) async {
    final Finder chip = find.descendant(
      of: find.byKey(Key(key)),
      matching: find.byType(ChoiceChip),
    );
    await tester.ensureVisible(chip);
    await tester.tap(chip);
    await tester.pumpAndSettle();
  }

  testWidgets(
    'NTF7-T01 all read + Unread filter: caught-up copy, not the never-arrived copy',
    (WidgetTester tester) async {
      await pumpCentre(tester, allRead);
      await tapChip(tester, 'notification-filter-unread');

      final AppL10n l10n = l10nOf(tester);
      expect(find.text(l10n.notNoUnreadTitle), findsOneWidget);
      expect(find.text(l10n.notNoUnreadBody), findsOneWidget);
      expect(find.text(l10n.notEmptyTitle), findsNothing);
      expect(find.text(l10n.notEmptyBody), findsNothing);
      // The way back is still on screen.
      expect(find.byKey(const Key('notification-filters')), findsOneWidget);
      expect(find.text('Your document is ready'), findsNothing);
      await captureEvidence(
        tester,
        captureKey,
        'ntf-7/01-ac2-unread-filter-all-caught-up@100',
      );
    },
  );

  testWidgets(
    'NTF7-T02 an empty inbox keeps the never-arrived copy, no chips',
    (WidgetTester tester) async {
      await pumpCentre(tester, NotificationInbox(<AppNotification>[]));

      final AppL10n l10n = l10nOf(tester);
      expect(find.text(l10n.notEmptyTitle), findsOneWidget);
      expect(find.text(l10n.notNoUnreadTitle), findsNothing);
      expect(find.byKey(const Key('notification-filters')), findsNothing);
      await captureEvidence(
        tester,
        captureKey,
        'ntf-7/02-ac1-empty-inbox-unchanged@100',
      );
    },
  );

  testWidgets('NTF7-T03 switching back to All restores every row', (
    WidgetTester tester,
  ) async {
    await pumpCentre(tester, allRead);
    await tapChip(tester, 'notification-filter-unread');
    await tapChip(tester, 'notification-filter-all');

    for (final AppNotification notification in allRead.notifications) {
      expect(find.text(notification.title), findsOneWidget);
    }
    expect(find.byKey(const Key('notification-no-unread')), findsNothing);
    await captureEvidence(
      tester,
      captureKey,
      'ntf-7/03-ac2-all-restores-rows@100',
    );
  });

  testWidgets('NTF-7 evidence: caught-up state at 200%', (
    WidgetTester tester,
  ) async {
    await pumpCentre(tester, allRead, scale: 2);
    await tapChip(tester, 'notification-filter-unread');
    await tester.ensureVisible(find.byKey(const Key('notification-no-unread')));
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    await captureEvidence(
      tester,
      captureKey,
      'ntf-7/04-ac2-unread-filter-all-caught-up@200',
    );
  });
}
