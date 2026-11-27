import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_screen.dart';

/// `NPH-UI-3` — no "See all" link on the document list.
///
/// The link sat beside a section heading that already showed every document in it, so
/// the only thing it could do was narrow the list to one status: a control labelled
/// "See all" that hid documents. The filter chips do the narrowing, so the link is gone.
void main() {
  testWidgets('a list with several statuses offers no See all link', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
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
            body: DocumentListScreen(
              list: const DocumentList(
                documents: <DocumentSummary>[
                  DocumentSummary(
                    id: '1',
                    title: 'Affidavit of Loss',
                    status: PlainStatus.waitingForNotary,
                  ),
                  DocumentSummary(
                    id: '2',
                    title: 'Deed of Sale',
                    status: PlainStatus.quoteReady,
                  ),
                ],
              ),
              now: DateTime.utc(2026, 9, 25),
              onOpen: (DocumentSummary _) {},
              onGetHelp: (DocumentSummary _) {},
            ),
          ),
        ),
      ),
    );
    await tester.pump();

    // Both documents are on screen under their section heading, unfiltered...
    expect(find.text('In Progress'), findsOneWidget);
    expect(find.text('Affidavit of Loss'), findsOneWidget);
    expect(find.text('Deed of Sale'), findsOneWidget);
    // ...and nothing labelled "See all" offers to hide one of them.
    expect(find.textContaining('See all'), findsNothing);
  });
}
