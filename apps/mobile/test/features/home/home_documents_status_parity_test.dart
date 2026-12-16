import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/home/domain/home_summary.dart';
import 'package:mobile/features/home/domain/recent_home_documents.dart';
import 'package:mobile/features/home/presentation/screens/home_dashboard.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

/// Home and Documents describe one document the same way.
///
/// Reported from a device: *"the home screen shows in progress the document but on the
/// document screen already says join now"*. Home flattened every unfinished state into
/// "In Progress", so the one state that asks the user to move **right now** — a notary
/// sitting in a live session — read exactly like the one that asks them to wait. The
/// detail line had already been corrected this way (`HomeDocument.detailOf`); the label
/// and the tone had not.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  DocumentSummary doc(PlainStatus status) => DocumentSummary(
    id: 'a',
    title: 'Deed of Sale',
    status: status,
    updatedAt: DateTime.utc(2026, 8, 20),
  );

  group('the two screens read from one vocabulary', () {
    testWidgets('every status Home can show says what Documents says', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        const SizedBox.shrink(),
        chrome: PumpChrome.page,
        theme: AppTheme.light(),
      );
      final AppL10n l10n = AppL10n.of(tester.element(find.byType(SizedBox)));

      for (final PlainStatus status in PlainStatus.values) {
        final List<HomeDocument> rows = recentHomeDocuments(<DocumentSummary>[
          doc(status),
        ]);
        // Expired and cancelled are left to "See all", which has room to name them.
        if (rows.isEmpty) continue;

        final HomeDocument row = rows.single;
        expect(
          row.labelOf(l10n),
          status.labelOf(l10n),
          reason: 'Home must not rename ${status.name}',
        );
        expect(
          row.tone,
          status.tone,
          reason:
              'a label and a colour disagreeing about urgency is the same defect',
        );
      }
    });

    test('"Join now" survives the trip to Home', () {
      // The reported case, named: a live session is the one state where a user reading
      // "In Progress" loses something — a notary is already waiting for them.
      final HomeDocument row = recentHomeDocuments(<DocumentSummary>[
        doc(PlainStatus.sessionLive),
      ]).single;

      expect(row.plainStatus, PlainStatus.sessionLive);
      expect(
        row.status,
        HomeDocumentStatus.inProgress,
        reason:
            'the two-value badge is still what an unlabelled row falls back to',
      );
    });

    test('a row with no opinion keeps the two-value vocabulary', () {
      // Nothing in the app builds one today, but `plainStatus` is nullable and the
      // fallback is what stops a null from erasing the badge.
      const HomeDocument legacy = HomeDocument(
        id: 'a',
        title: 'Deed of Sale',
        status: HomeDocumentStatus.inProgress,
      );
      expect(legacy.plainStatus, isNull);
      expect(legacy.tone, QStatusTone.inProgress);
    });
  });

  group('the card', () {
    testWidgets('shows the live session, in words and in tone', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        HomeDashboard(
          summary: HomeSummary(
            firstName: 'Maria',
            isVerified: true,
            documents: recentHomeDocuments(<DocumentSummary>[
              doc(PlainStatus.sessionLive),
            ]),
          ),
          onOpenDocument: (HomeDocument _) {},
          onSeeAllDocuments: () {},
        ),
        chrome: PumpChrome.page,
        theme: AppTheme.light(),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(HomeDashboard)),
      );

      final QStatusBadge badge = tester.widget<QStatusBadge>(
        find.byType(QStatusBadge),
      );
      // The badge, not the page: "In Progress" is also the heading this row is grouped
      // under, and the grouping is not the defect — the Documents list groups the same
      // way. What was wrong is the row claiming to be waiting while a notary sat in a
      // session.
      expect(badge.label, l10n.docStatusSessionLive);
      expect(badge.label, isNot(l10n.statusInProgress));
      expect(badge.tone, PlainStatus.sessionLive.tone);
      // Option A5: the row is one line, so the detail sentence under the status is gone;
      // the pill still says the live session in words.
      expect(find.text(l10n.docStatusSessionLiveDetail), findsNothing);
    });

    testWidgets('a quote waiting on Home says so too', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        HomeDashboard(
          summary: HomeSummary(
            firstName: 'Maria',
            isVerified: true,
            documents: recentHomeDocuments(<DocumentSummary>[
              doc(PlainStatus.quoteReady),
            ]),
          ),
          onOpenDocument: (HomeDocument _) {},
          onSeeAllDocuments: () {},
        ),
        chrome: PumpChrome.page,
        theme: AppTheme.light(),
      );
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(HomeDashboard)),
      );

      final QStatusBadge badge = tester.widget<QStatusBadge>(
        find.byType(QStatusBadge),
      );
      expect(badge.label, l10n.docStatusQuoteReady);
      expect(badge.tone, PlainStatus.quoteReady.tone);
    });
  });
}
