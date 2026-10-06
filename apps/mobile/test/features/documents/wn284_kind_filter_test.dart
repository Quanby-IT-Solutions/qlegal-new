import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_screen.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';

/// `WN-284` — the list holds two products and could only filter one of them.
///
/// **A consultation is in this list on purpose**: for the client it is the only handle on
/// the booking there is, and CON-15 gave it its own words. But only two of its states —
/// booked, and complete — say which product they belong to. Waiting for a quote, paid, in
/// session, cancelled and expired are word for word a notarisation's, so "show me my
/// consultations" had no answer on this screen, and a cancelled consultation was
/// indistinguishable from a cancelled notarisation.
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

  group('WN284-T02 — the row is drawn only where there is a choice', () {
    testWidgets('an account with both products gets the row', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(both));
      await tester.pump();

      // One row: All, then the two products, then the statuses. The chip draws its
      // label beside its count — the eye gets the short form, the ear gets the sentence.
      expect(find.text('All  5'), findsOneWidget);
      expect(find.text('Notarizations  3'), findsOneWidget);
      expect(find.text('Consultations  2'), findsOneWidget);
    });

    testWidgets('an account with one does not', (WidgetTester tester) async {
      await tester.pumpWidget(
        wrap(<DocumentSummary>[
          doc('1', PlainStatus.waitingForNotary),
          doc('2', PlainStatus.notarized),
        ]),
      );
      await tester.pump();

      expect(find.textContaining('Consultations'), findsNothing);
      expect(
        find.textContaining('Everything'),
        findsNothing,
        reason:
            'one kind means one chip beside it, which is two ways to do nothing',
      );
    });
  });

  group('WN284-T03 — choosing a product narrows the list', () {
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

    testWidgets('and every chip still counts its own pile', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(both));
      await tester.pump();

      await tester.tap(find.text('Consultations  2'));
      await tester.pumpAndSettle();

      // Every chip keeps saying how many rows it would show — a count that followed the
      // selection would read zero on every chip but the one already chosen.
      expect(find.text('Cancelled  2'), findsOneWidget);
      expect(find.text('All  5'), findsOneWidget);
      expect(find.text('Consultations  2'), findsOneWidget);
    });

    testWidgets('and going back to All restores the rest', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(both));
      await tester.pump();

      await tester.tap(find.text('Consultations  2'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('All  5'));
      await tester.pumpAndSettle();

      expect(find.text('Deed of Sale'), findsOneWidget);
      expect(find.text('Lease review'), findsOneWidget);
    });
  });

  group('WN284-T04 — the screen says what it holds', () {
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

  group('WN284-T05 — a row says which product it is', () {
    testWidgets('a consultation names itself above its title', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(both));
      await tester.pump();

      // Two consultations, each labelled; nothing added to the three notarisations.
      expect(find.text('Consultation'), findsNWidgets(2));
    });
  });
}
