import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_screen.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';

/// `WN-284`/`WN-286` — two products, two tabs.
///
/// **A consultation is in this list on purpose**: for the client it is the only handle on
/// the booking there is, and CON-15 gave it its own words. But only two of its states —
/// booked, and complete — say which product they belong to. Waiting for a quote, paid, in
/// session, cancelled and expired are word for word a notarisation's, so one screen asked
/// the user to hold both vocabularies at once and find their own way between them.
///
/// A chip answered "show me consultations" in a tap and still left them mixed by default,
/// which is the part that reads as confusing. A tab is a destination: the list, its
/// statuses, its counts and its sections all mean one thing at a time.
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

  DocumentSummary doc(
    String id,
    PlainStatus status, {
    AppointmentPurpose purpose = AppointmentPurpose.notarization,
    String? title,
  }) => DocumentSummary(
    id: id,
    title: title ?? 'Document $id',
    status: status,
    purpose: purpose,
  );

  final List<DocumentSummary> both = <DocumentSummary>[
    doc('1', PlainStatus.waitingForNotary, title: 'Deed of Sale'),
    doc('2', PlainStatus.notarized, title: 'Affidavit of Loss'),
    doc('3', PlainStatus.cancelled, title: 'Special Power of Attorney'),
    doc(
      '4',
      PlainStatus.consultationBooked,
      purpose: AppointmentPurpose.consultation,
      title: 'Lease review',
    ),
    // The state the filter exists for: a cancelled consultation reads exactly like a
    // cancelled notarisation.
    doc(
      '5',
      PlainStatus.cancelled,
      purpose: AppointmentPurpose.consultation,
      title: 'Estate advice',
    ),
  ];

  Widget wrap(List<DocumentSummary> documents) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: analytics,
      child: Scaffold(
        body: DocumentListScreen(
          list: DocumentList(documents: documents),
          now: DateTime.utc(2026, 9, 7),
          onOpen: (DocumentSummary _) {},
          onGetHelp: (DocumentSummary _) {},
        ),
      ),
    ),
  );

  group('WN284-T01 — the two piles are counted', () {
    test('only purposes the account actually has', () {
      expect(
        DocumentList(documents: both).countsByPurpose,
        <AppointmentPurpose, int>{
          AppointmentPurpose.notarization: 3,
          AppointmentPurpose.consultation: 2,
        },
      );
      expect(
        DocumentList(
          documents: <DocumentSummary>[doc('1', PlainStatus.notarized)],
        ).countsByPurpose,
        <AppointmentPurpose, int>{AppointmentPurpose.notarization: 1},
        reason: 'a chip for a pile the user does not have opens an empty list',
      );
    });

    test('and narrowing keeps the staleness of the list it came from', () {
      final DocumentList stale = DocumentList(
        documents: both,
        isStale: true,
        retrievedAt: DateTime.utc(2026, 9, 7),
      ).wherePurpose(AppointmentPurpose.consultation);

      expect(stale.documents, hasLength(2));
      expect(stale.isStale, isTrue);
    });
  });

  group('WN286-T02 — both tabs, always', () {
    testWidgets('each one carrying how much is behind it', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(both));
      await tester.pump();

      expect(find.text('Notarizations  3'), findsOneWidget);
      expect(find.text('Consultations  2'), findsOneWidget);
    });

    testWidgets('including the one the account has never used', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(<DocumentSummary>[
          doc('1', PlainStatus.waitingForNotary),
          doc('2', PlainStatus.notarized),
        ]),
      );
      await tester.pump();

      expect(
        find.text('Consultations  0'),
        findsOneWidget,
        reason:
            'a filter chip that disappears when its pile is empty is housekeeping; a '
            'tab that comes and goes is a product appearing and vanishing',
      );
    });

    testWidgets('and an unused tab says what the product is', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(<DocumentSummary>[doc('1', PlainStatus.notarized)]),
      );
      await tester.pump();

      await tester.tap(find.text('Consultations  0'));
      await tester.pumpAndSettle();

      expect(
        find.textContaining('No consultations yet'),
        findsOneWidget,
        reason:
            'the user reading this line is the one who has never booked one',
      );
    });

    testWidgets('the screen opens on the product the account actually has', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(<DocumentSummary>[
          doc(
            '1',
            PlainStatus.consultationBooked,
            purpose: AppointmentPurpose.consultation,
            title: 'Lease review',
          ),
        ]),
      );
      await tester.pump();

      expect(
        find.text('Lease review'),
        findsOneWidget,
        reason:
            'opening on an empty Notarizations tab would hide the only thing the '
            'account has',
      );
    });
  });

  group('WN286-T03 — a tab is one product and nothing else', () {
    testWidgets('consultations only, including the ones no status names', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(both));
      await tester.pump();

      await tester.tap(find.text('Consultations  2'));
      await tester.pumpAndSettle();

      expect(find.text('Lease review'), findsOneWidget);
      expect(
        find.text('Estate advice'),
        findsOneWidget,
        reason:
            'a cancelled consultation is the case the status chips cannot find',
      );
      expect(find.text('Deed of Sale'), findsNothing);
      expect(find.text('Affidavit of Loss'), findsNothing);
      expect(find.text('Special Power of Attorney'), findsNothing);
    });

    testWidgets('and the status chips count inside it', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(both));
      await tester.pump();

      await tester.tap(find.text('Consultations  2'));
      await tester.pumpAndSettle();

      // Two cancellations in the account, one of them a consultation. Under this tab the
      // chip describes the list on screen, not the one behind it.
      expect(find.text('Cancelled  1'), findsOneWidget);
      expect(find.text('All  2'), findsOneWidget);
    });

    testWidgets('and going back shows the other product', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(both));
      await tester.pump();

      await tester.tap(find.text('Consultations  2'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Notarizations  3'));
      await tester.pumpAndSettle();

      expect(find.text('Deed of Sale'), findsOneWidget);
      expect(find.text('Lease review'), findsNothing);
    });
  });

  group('WN286-T04 — the screen says what it holds', () {
    testWidgets('the heading line names both products, where both exist', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(both));
      await tester.pump();

      expect(
        find.text('Manage your notarizations and consultations in one place.'),
        findsOneWidget,
      );
    });

    testWidgets('and keeps the reference wording where only one does', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(<DocumentSummary>[doc('1', PlainStatus.notarized)]),
      );
      await tester.pump();

      expect(
        find.text('Manage your notarization requests in one place.'),
        findsOneWidget,
        reason:
            'a client who has never booked a consultation is not told this screen '
            'manages one',
      );
    });
  });

  group('WN284-T05 — a row says which product it is, to a listener', () {
    testWidgets('the word is in the announcement, not on the row', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(both));
      await tester.pump();
      await tester.tap(find.text('Consultations  2'));
      await tester.pumpAndSettle();

      // On screen the tab already says it, and the line became the same word three
      // times under a heading that said it once. A listener moving row by row has no
      // tab in earshot, so the row still introduces itself.
      expect(find.text('Consultation'), findsNothing);
      expect(
        tester.getSemantics(find.text('Lease review')).label,
        startsWith('Consultation. Lease review'),
      );
    });
  });
}
