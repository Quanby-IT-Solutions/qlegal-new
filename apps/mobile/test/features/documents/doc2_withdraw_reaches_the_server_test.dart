import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/document_preview.dart';
import 'package:mobile/features/documents/presentation/screens/document_preview_screen.dart';

/// QA-DOC-2 F4 — "This cannot be undone" was said about an action that did nothing.
///
/// **Watched on a real phone**: five rows, delete one, four rows, pull to refresh, five
/// rows. The app makes no DELETE request anywhere in the codebase; `remove()` rewrote local
/// state and the cache, and the server never heard about it. What the server does support
/// is `POST /document-review-requests/{id}/cancel`, which refuses anyone but the request's
/// own client and refuses a request past `open`, `pending` or `quote_sent`.
///
/// This file pins the screen's half — the control's existence and what the confirmation
/// promises. That the endpoint is actually called is `document_list_route.dart`'s wiring,
/// and the copy itself is asserted here rather than in `doc3_test.dart` because the reason
/// it changed belongs to this ticket.
///
/// **Its own wrapper, not `pumpComponent`.** The screen puts an `Expanded` inside a
/// `Column`, and `PumpChrome.component` mounts it in a scroll view with unbounded height,
/// where that is an error rather than a layout. `doc3_test.dart` wraps it in a `Scaffold`
/// for the same reason; the difference here is that `onDelete` has to be genuinely null,
/// which that file's helper cannot express.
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

  Widget wrap({required VoidCallback? onDelete}) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: analytics,
      child: Scaffold(
        body: DocumentPreviewScreen(
          document: const PreviewDocument(
            id: 'r1',
            title: 'Deed of Sale.pdf',
            pageCount: 1,
          ),
          onBack: () {},
          onDelete: onDelete,
          onGetHelp: () {},
        ),
      ),
    ),
  );

  testWidgets('DOC2-T10 — a row that cannot be withdrawn offers no control', (
    WidgetTester tester,
  ) async {
    // An appointment or a quicksign project: `cancel` does not cover either.
    await tester.pumpWidget(wrap(onDelete: null));
    await tester.pumpAndSettle();

    expect(
      find.text('Withdraw this request'),
      findsNothing,
      reason:
          'a disabled button invites the user to work out what would enable it, and for '
          'a document that cannot be withdrawn there is no answer to find',
    );
    // Rename used to stand here as proof the screen had rendered. It was withdrawn at
    // `WN-252` — there is no rename route in the contracts, so the control only ever
    // rewrote the local list — which leaves this row with no actions at all. The
    // certified-copy section below it is what the screen still offers.
    expect(find.text('Rename'), findsNothing);
    // The route to a human stays: it is the screen's own affordance, not an action on
    // the row, and SF-26 wants it exactly where the row has nothing to offer.
    expect(find.text('Get help with this'), findsOneWidget);
  });

  testWidgets('DOC2-T11 — the confirmation states what actually happens', (
    WidgetTester tester,
  ) async {
    int asked = 0;
    await tester.pumpWidget(wrap(onDelete: () => asked++));
    await tester.pumpAndSettle();

    await tester.ensureVisible(find.text('Withdraw this request'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Withdraw this request'));
    await tester.pumpAndSettle();

    // SF-24's first clause survives the rewording: the document is named.
    expect(
      find.textContaining('"Deed of Sale.pdf"'),
      findsOneWidget,
      reason: 'SF-24 requires the confirmation to name the specific document',
    );
    expect(
      find.textContaining('cannot be undone'),
      findsNothing,
      reason:
          'the old copy claimed irreversibility for an action the server never heard '
          'about — the row came back on the next refresh',
    );
    expect(
      find.textContaining('marked Cancelled'),
      findsOneWidget,
      reason:
          'cancelling changes the status rather than removing the row, and saying so is '
          'what stops the user hunting for a document they were told was gone',
    );

    expect(asked, 0, reason: 'nothing has happened yet');
    await tester.tap(find.text('Withdraw request'));
    await tester.pumpAndSettle();
    expect(asked, 1, reason: 'confirming reaches the caller exactly once');
  });
}
