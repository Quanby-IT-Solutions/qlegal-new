import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/evidence.dart';

/// NTF-9 — the centre's pull-to-refresh sits on a sliver scrollable, as `QRefreshable`
/// requires, without losing anything below the fold from the semantics tree.
void main() {
  String? evidenceFamily;
  const Key captureKey = Key('ntf9-capture');
  final DateTime now = DateTime(2026, 10, 2, 12);

  setUpAll(() async {
    evidenceFamily = await loadEvidenceFonts() ? 'Roboto' : null;
  });

  NotificationInbox inboxOf(int count) => NotificationInbox(<AppNotification>[
    for (int i = 1; i <= count; i++)
      AppNotification(
        id: 'n$i',
        category: NotificationCategory.document,
        title: 'Document number $i is ready',
        body: 'Open it to download.',
        receivedAt: now.subtract(Duration(hours: i)),
        isRead: i > 2,
      ),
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
              onRefresh: () async {},
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets(
    'NTF9-T01 the refreshable child is a sliver scrollable, not a SingleChildScrollView',
    (WidgetTester tester) async {
      await pumpCentre(tester, inboxOf(3));

      final Finder refreshable = find.byType(QRefreshable);
      expect(
        find.descendant(
          of: refreshable,
          matching: find.byType(SingleChildScrollView),
        ),
        findsNothing,
      );
      final ListView list = tester.widget<ListView>(
        find.descendant(of: refreshable, matching: find.byType(ListView)),
      );
      expect(list.physics, isA<AlwaysScrollableScrollPhysics>());
      expect(list.scrollCacheExtent, QRefreshable.unboundedCacheExtent);
      expect(
        (list.childrenDelegate as SliverChildListDelegate).addSemanticIndexes,
        isFalse,
      );
    },
  );

  testWidgets(
    'NTF9-T02 a row far below the fold stays in the semantics tree at 310%',
    (WidgetTester tester) async {
      final SemanticsHandle semantics = tester.ensureSemantics();
      await pumpCentre(tester, inboxOf(12), scale: 3.1);

      final Finder last = find.text('Document number 12 is ready');
      expect(last, findsOneWidget);
      // Far outside the 667-point viewport, where a default 250-point cache extent would
      // have dropped it from the tree.
      expect(tester.getRect(last).top, greaterThan(667 + 250));
      expect(
        find.bySemanticsLabel(RegExp('Document number 12 is ready')),
        findsOneWidget,
      );
      expect(tester.takeException(), isNull);
      semantics.dispose();
    },
  );

  testWidgets('NTF-9 evidence: the centre at 100%, unchanged', (
    WidgetTester tester,
  ) async {
    await pumpCentre(tester, inboxOf(3));
    await captureEvidence(
      tester,
      captureKey,
      'ntf-9/01-ac2-centre-at-100-unchanged@100',
    );
  });
}
