import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_screen.dart';

/// `WN-227` — the document list is one scroll, and the filter that fixes it.
///
/// The screen drew every document in two long sections, so "which of mine is waiting on a
/// quote?" was answered by reading every row to the bottom. These tests cover the counting
/// (which must not follow the filter), the narrowing, and the two states that only appear
/// once a filter exists: a pile that empties under you, and a search that crosses a filter.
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

  DocumentSummary doc(String id, PlainStatus status, {String? title}) =>
      DocumentSummary(id: id, title: title ?? 'Document $id', status: status);

  final List<DocumentSummary> mixed = <DocumentSummary>[
    doc('1', PlainStatus.waitingForNotary),
    doc('2', PlainStatus.waitingForNotary),
    doc('3', PlainStatus.quoteReady, title: 'Deed of Sale'),
    doc('4', PlainStatus.readyToSign),
    doc('5', PlainStatus.notarized),
    doc('6', PlainStatus.cancelled),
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

  group('the piles are counted, not guessed', () {
    test('one entry per status actually present, in lifecycle order', () {
      final Map<PlainStatus, int> counts = DocumentList(
        documents: mixed,
      ).countsByStatus;

      expect(counts, <PlainStatus, int>{
        PlainStatus.waitingForNotary: 2,
        PlainStatus.quoteReady: 1,
        PlainStatus.readyToSign: 1,
        PlainStatus.notarized: 1,
        PlainStatus.cancelled: 1,
      });
      expect(
        counts.keys.toList(),
        <PlainStatus>[
          PlainStatus.waitingForNotary,
          PlainStatus.quoteReady,
          PlainStatus.readyToSign,
          PlainStatus.notarized,
          PlainStatus.cancelled,
        ],
        reason:
            'the order a document travels in, so the row reads left to right',
      );
      expect(
        counts.containsKey(PlainStatus.expired),
        isFalse,
        reason:
            'a chip for a pile you do not have is a control that can only empty '
            'the screen',
      );
    });

    test(
      'an unrecognised status is counted under the label it already shows',
      () {
        // `labelOf` renders both as "Being checked". Two chips with one label would split
        // one pile in a way the user can see and cannot explain.
        final Map<PlainStatus, int> counts = DocumentList(
          documents: <DocumentSummary>[
            doc('1', PlainStatus.beingChecked),
            doc('2', PlainStatus.unknown),
          ],
        ).countsByStatus;

        expect(counts, <PlainStatus, int>{PlainStatus.beingChecked: 2});
        expect(
          DocumentList(
            documents: <DocumentSummary>[
              doc('1', PlainStatus.beingChecked),
              doc('2', PlainStatus.unknown),
            ],
          ).whereStatus(PlainStatus.beingChecked).documents,
          hasLength(2),
        );
      },
    );

    test('no filter returns the list untouched', () {
      final DocumentList list = DocumentList(documents: mixed);
      expect(list.whereStatus(null).documents, hasLength(6));
      expect(list.whereStatus(PlainStatus.quoteReady).documents, hasLength(1));
    });
  });

  group('the row narrows the list', () {
    testWidgets('every pile gets a chip, with its count, plus All', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(mixed));
      await tester.pump();

      // **Short on the eye, full in the ear** (`WN-284`). Thirteen statuses carrying
      // their full sentence wrapped this row to four lines on a 390pt phone, so the chip
      // takes the two-word form and the screen reader is given the whole status.
      expect(find.text('All  6'), findsOneWidget);
      expect(find.text('Waiting  2'), findsOneWidget);
      expect(find.text('Quote  1'), findsOneWidget);
      expect(find.text('Cancelled  1'), findsOneWidget);

      expect(
        tester.getSemantics(find.text('Quote  1')).label,
        'Your quote is ready, 1 of them',
      );
    });

    testWidgets('every chip is announced with the words it shows (label in name)', (
      WidgetTester tester,
    ) async {
      // MQA-13 N (iOS, 2026-11-06): the chip showing "Time passed" was announced
      // "Session time has passed, 5 of them". Voice Control matches the visible words,
      // so "tap Time passed" found nothing (WCAG 2.5.3). The full status may still be
      // spoken; the visible words have to be in it.
      final List<DocumentSummary> everyPile = <DocumentSummary>[
        for (final (int i, PlainStatus s) in PlainStatus.values.indexed)
          if (s != PlainStatus.unknown) doc('$i', s),
      ];
      tester.view.physicalSize = const Size(1600, 4000);
      addTearDown(tester.view.reset);
      await tester.pumpWidget(wrap(everyPile));
      await tester.pump();

      final AppL10n l10n = tester.element(find.byType(DocumentListScreen)).l10n;
      for (final PlainStatus s in PlainStatus.values) {
        if (s == PlainStatus.unknown) continue;
        final String visible = s.chipLabelOf(l10n);
        final Finder chip = find.text('$visible  1');
        if (chip.evaluate().isEmpty) continue;
        final String spoken = tester.getSemantics(chip).label;
        expect(
          spoken.toLowerCase(),
          contains(visible.toLowerCase()),
          reason: '"$visible" is announced as "$spoken"',
        );
      }
      expect(
        tester.getSemantics(find.text('Time passed  1')).label,
        startsWith('Time passed'),
      );
    });

    testWidgets('choosing one shows only that pile', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(mixed));
      await tester.pump();

      // Everything is on screen to begin with — otherwise the assertion below proves
      // nothing about the filter.
      expect(find.text('Deed of Sale'), findsOneWidget);
      expect(find.text('Document 1'), findsOneWidget);

      await tester.tap(find.text('Quote  1'));
      await tester.pumpAndSettle();

      expect(find.text('Deed of Sale'), findsOneWidget);
      expect(
        find.text('Document 1'),
        findsNothing,
        reason: 'a document waiting on a notary is not one waiting on the user',
      );
      expect(
        find.text('In Progress'),
        findsNothing,
        reason: 'the chip already names the one status on screen',
      );
    });

    testWidgets('All brings everything back', (WidgetTester tester) async {
      await tester.pumpWidget(wrap(mixed));
      await tester.pump();

      await tester.tap(find.text('Cancelled  1'));
      await tester.pumpAndSettle();
      expect(find.text('Document 1'), findsNothing);

      await tester.tap(find.text('All  6'));
      await tester.pumpAndSettle();
      expect(find.text('Document 1'), findsOneWidget);
      expect(find.text('In Progress'), findsOneWidget);
    });

    testWidgets('one pile draws no row at all', (WidgetTester tester) async {
      // A single chip beside "All" is two controls that do the same thing.
      await tester.pumpWidget(
        wrap(<DocumentSummary>[
          doc('1', PlainStatus.waitingForNotary),
          doc('2', PlainStatus.waitingForNotary),
        ]),
      );
      await tester.pump();

      expect(find.text('All  2'), findsNothing);
      expect(find.text('Waiting  2'), findsNothing);
      expect(find.text('Document 1'), findsOneWidget);
    });
  });

  group('the states only a filter can produce', () {
    testWidgets('a search that excludes the filtered pile falls back to all', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(mixed));
      await tester.pump();

      await tester.tap(find.text('Quote  1'));
      await tester.pumpAndSettle();
      expect(find.text('Deed of Sale'), findsOneWidget);

      // "Document" matches every row except the quoted one, so the selected pile empties.
      await tester.enterText(find.byType(TextField), 'Document');
      await tester.pumpAndSettle();

      expect(
        find.text('Deed of Sale'),
        findsNothing,
        reason: 'the search excluded it',
      );
      expect(
        find.text('Document 1'),
        findsOneWidget,
        reason:
            'a filter with nothing left in it falls back to all, rather than '
            'leaving an empty screen under a chip insisting something is selected',
      );
      expect(
        find.text('Quote  1'),
        findsNothing,
        reason: 'the chip goes with the pile it counted',
      );
    });

    testWidgets('counts follow the search, not the filter', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(mixed));
      await tester.pump();

      await tester.tap(find.text('Waiting  2'));
      await tester.pumpAndSettle();

      expect(
        find.text('All  6'),
        findsOneWidget,
        reason:
            'counting the filtered list would leave every chip but the selected '
            'one reading zero — the one number on the row that cannot be useful',
      );
      expect(find.text('Cancelled  1'), findsOneWidget);
    });
  });
}
