import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_screen.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// `NPH-UI-1` — one logo per tabbed screen.
///
/// `QScreenHeader` draws the lockup itself, and the documents list and notification
/// centre also drew a bare lockup above it, so both screens showed the logo twice once
/// the header arrived. Each screen now draws the header when it has a bell or avatar to
/// place, and the bare lockup only when it does not. Both branches are pinned here.
void main() {
  late AnalyticsService analytics;

  setUp(() {
    analytics = AnalyticsService(
      sink: RecordingAnalyticsSink(),
      consent: AnalyticsConsent.unknown,
      releaseTag: const ReleaseTag(
        version: '1.0.0',
        build: '1',
        environment: 'test',
      ),
    );
  });

  Widget app(Widget screen) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: analytics,
      child: Scaffold(body: screen),
    ),
  );

  Widget documents({VoidCallback? onOpenProfile}) => DocumentListScreen(
    list: const DocumentList(
      documents: <DocumentSummary>[
        DocumentSummary(
          id: '1',
          title: 'Affidavit of Loss',
          status: PlainStatus.waitingForNotary,
        ),
      ],
    ),
    now: DateTime.utc(2026, 9, 25),
    onOpen: (DocumentSummary _) {},
    onGetHelp: (DocumentSummary _) {},
    onOpenNotifications: onOpenProfile,
    onOpenProfile: onOpenProfile,
    initials: 'MI',
  );

  Widget notifications({VoidCallback? onOpenProfile}) =>
      NotificationCentreScreen(
        inbox: NotificationInbox.empty,
        now: DateTime.utc(2026, 9, 25),
        onOpen: (AppNotification _) {},
        onMarkAllRead: () {},
        onOpenProfile: onOpenProfile,
        initials: 'MI',
      );

  group('the documents list draws one logo', () {
    testWidgets('with the header bar', (WidgetTester tester) async {
      await tester.pumpWidget(app(documents(onOpenProfile: () {})));
      await tester.pump();

      expect(find.byType(QScreenHeader), findsOneWidget);
      expect(find.byType(QBrandLockup), findsOneWidget);
    });

    testWidgets('and the header names this brand to a screen reader', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle semantics = tester.ensureSemantics();
      await tester.pumpWidget(app(documents(onOpenProfile: () {})));
      await tester.pump();

      expect(find.bySemanticsLabel('NotarioPH'), findsOneWidget);
      expect(find.bySemanticsLabel('Quanby Legal'), findsNothing);
      semantics.dispose();
    });

    testWidgets('without it', (WidgetTester tester) async {
      await tester.pumpWidget(app(documents()));
      await tester.pump();

      expect(find.byType(QScreenHeader), findsNothing);
      expect(find.byType(QBrandLockup), findsOneWidget);
    });
  });

  group('the notification centre draws one logo', () {
    testWidgets('with the header bar, above the eyebrow', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(app(notifications(onOpenProfile: () {})));
      await tester.pump();

      expect(find.byType(QScreenHeader), findsOneWidget);
      expect(find.byType(QBrandLockup), findsOneWidget);
      expect(
        tester.getBottomLeft(find.byType(QScreenHeader)).dy,
        lessThanOrEqualTo(tester.getTopLeft(find.text('Stay informed')).dy),
        reason: 'the eyebrow belongs under the header, not between two logos',
      );
    });

    testWidgets('without it', (WidgetTester tester) async {
      await tester.pumpWidget(app(notifications()));
      await tester.pump();

      expect(find.byType(QScreenHeader), findsNothing);
      expect(find.byType(QBrandLockup), findsOneWidget);
    });
  });
}
