import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_screen.dart';

/// UI pass 1014 finding 8: a lawyer's notification centre used client copy, and a long
/// row title was squeezed into a four-line strip by the time beside it.
void main() {
  Future<AppL10n> pump(
    WidgetTester tester, {
    required NotificationInbox inbox,
    bool lawyer = false,
    bool asking = false,
  }) async {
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
            inbox: inbox,
            // Noon in Manila, as a UTC instant so the runner's zone cannot move it.
            now: DateTime.utc(2026, 10, 14, 4),
            onOpen: (AppNotification _) {},
            onMarkAllRead: () {},
            isLawyer: lawyer,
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
    'UIE8-T01 a lawyer sees lawyer permission copy, not the client sentence',
    (WidgetTester tester) async {
      final AppL10n l10n = await pump(
        tester,
        inbox: NotificationInbox(<AppNotification>[]),
        lawyer: true,
        asking: true,
      );
      expect(find.text(l10n.notPrePromptBodyLawyer), findsOneWidget);
      expect(find.text(l10n.notCategoryLawyer), findsOneWidget);
      expect(find.text(l10n.notPrePromptBody), findsNothing);
      expect(find.textContaining('your notary is ready'), findsNothing);
      expect(find.text(l10n.notEmptyBodyWhileAsking), findsOneWidget);
    },
  );

  testWidgets(
    'UIE8-T02 a lawyer empty state is about requests, a client keeps the old text',
    (WidgetTester tester) async {
      AppL10n l10n = await pump(
        tester,
        inbox: NotificationInbox(<AppNotification>[]),
        lawyer: true,
      );
      expect(find.text(l10n.notEmptyBodyLawyer), findsOneWidget);
      expect(find.text(l10n.notEmptyBody), findsNothing);

      l10n = await pump(tester, inbox: NotificationInbox(<AppNotification>[]));
      expect(find.text(l10n.notEmptyBody), findsOneWidget);
    },
  );

  testWidgets('UIE8-T03 the client pre-prompt is unchanged', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await pump(
      tester,
      inbox: NotificationInbox(<AppNotification>[]),
      asking: true,
    );
    expect(find.text(l10n.notPrePromptBody), findsOneWidget);
    expect(find.text(l10n.notPrePromptBodyLawyer), findsNothing);
  });

  testWidgets(
    'UIE8-T04 a long row title uses the width and the time sits below it',
    (WidgetTester tester) async {
      const String title = '4 unread messages from enp test';
      await pump(
        tester,
        inbox: NotificationInbox(<AppNotification>[
          AppNotification(
            id: 'support-reply-c1',
            category: NotificationCategory.message,
            title: title,
            body: '',
            // 10:07 in Manila.
            receivedAt: DateTime.utc(2026, 10, 14, 2, 7),
          ),
        ]),
        lawyer: true,
      );
      final Rect titleBox = tester.getRect(find.text(title));
      final Finder stampFinder = find.textContaining('10:07');
      expect(stampFinder, findsOneWidget);
      final Rect stampBox = tester.getRect(stampFinder);
      // The time shares the title's column but not its line: below it, left-aligned with
      // it, so the title keeps the whole column (the old row gave a share of it away).
      expect(stampBox.top, greaterThanOrEqualTo(titleBox.bottom));
      expect(stampBox.left, titleBox.left);
      expect(titleBox.width, greaterThan(150));
    },
  );

  group('UIE8-T05 who a conversation card names', () {
    DmConversation conversation(List<String> ids, List<String> names) =>
        DmConversation(
          id: 'c1',
          unreadCount: 4,
          lastMessageAt: DateTime(2026, 10, 14, 10),
          participantIds: ids,
          participantNames: names,
        );
    final AppL10n en = lookupAppL10n(AppLocale.english);

    test('a conversation listing only the reader names no one', () {
      final DmConversation c = conversation(
        <String>['enp-1'],
        <String>['enp test'],
      );
      final String? peer = NotificationCentre.peerNameOf(c, 'enp-1');
      expect(peer, isNull);
      expect(
        NotificationCentre.supportReplyLine(en, peer, 4),
        '4 unread messages',
      );
    });

    test('the other participant is still named', () {
      final DmConversation c = conversation(
        <String>['enp-1', 'cl-1'],
        <String>['enp test', 'Client Testing'],
      );
      expect(NotificationCentre.peerNameOf(c, 'enp-1'), 'Client Testing');
      expect(
        NotificationCentre.supportReplyLine(en, 'Client Testing', 4),
        '4 unread messages from Client Testing',
      );
    });

    test('one unread message with no name keeps the neutral line', () {
      expect(
        NotificationCentre.supportReplyLine(en, null, 1),
        en.notMessageFromUnknown,
      );
    });
  });
}
