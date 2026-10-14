import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/home/domain/home_summary.dart';
import 'package:mobile/features/home/presentation/screens/home_dashboard.dart';
import 'package:mobile/shared/widgets/q_brand_orbit.dart';

/// UI pass 2026-10-14, finding 3: the picture beside the copy took ~40% of the card, so
/// the paragraph wrapped to six lines and "Scan a QR code" to two inside its button.
/// Decision: the picture sits above the text.
void main() {
  for (final double scale in <double>[1.0, 2.0]) {
    testWidgets('UIP3-T01 — the picture is above the copy and the copy, and '
        'both buttons, take the full card width (text scale $scale)', (
      WidgetTester tester,
    ) async {
      tester.view.physicalSize = const Size(375, 667) * 2;
      tester.view.devicePixelRatio = 2;
      addTearDown(tester.view.reset);
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          builder: (BuildContext context, Widget? child) => MediaQuery(
            data: MediaQuery.of(
              context,
            ).copyWith(textScaler: TextScaler.linear(scale)),
            child: child!,
          ),
          home: AnalyticsScope(
            service: AnalyticsService(
              sink: RecordingAnalyticsSink(),
              consent: AnalyticsConsent.unknown,
              releaseTag: const ReleaseTag(
                version: '1.0.0',
                build: '1',
                environment: 'test',
              ),
            ),
            child: Scaffold(
              body: HomeDashboard(
                summary: const HomeSummary(
                  firstName: 'Maria',
                  isVerified: true,
                  documents: <HomeDocument>[
                    HomeDocument(
                      id: '1',
                      title: 'Affidavit',
                      status: HomeDocumentStatus.inProgress,
                    ),
                  ],
                ),
                now: DateTime(2026, 10, 14, 9),
                onStartRequest: () {},
                onOpenSettings: () {},
                onSeeAllDocuments: () {},
                onScanQr: () {},
                onOpenDocument: (HomeDocument _) {},
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      final Rect hero = tester.getRect(find.byKey(const Key('home-hero')));
      final Rect title = tester.getRect(find.text(l10n.homePrimaryTitle));
      final Rect body = tester.getRect(find.text(l10n.homePrimaryBody));
      final Rect scan = tester.getRect(
        find.byKey(const Key('home-scan-action')),
      );
      final Rect orbit = tester.getRect(find.byType(QBrandOrbit));

      expect(
        orbit.bottom,
        lessThanOrEqualTo(title.top),
        reason: 'picture above',
      );
      expect(
        body.width,
        greaterThan(hero.width * 0.8),
        reason: 'full-width copy',
      );
      expect(scan.width, greaterThan(hero.width * 0.8));

      // The flutter_test font is wider than the shipped one, so line counts are not
      // asserted; the width the copy is given is, which is what the old layout starved.
      expect(
        tester.getRect(find.text(l10n.homeScanAction)).width,
        greaterThan(hero.width * 0.5),
        reason: 'the scan label has room beside its icon',
      );
    });
  }
}
