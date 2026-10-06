import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/shell/draft_store.dart';
import 'package:mobile/features/documents/data/document_list_cache.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// `WN-283` — a long document list is a list, not a wall.
///
/// **What was wrong.** Every row was a child of one `Column` inside a
/// `SingleChildScrollView`: a user with three hundred documents had three hundred cards
/// built before the first paint, rebuilt on every keystroke in the search field, and held
/// for as long as the tab lived — which `WN-161` made forever. There was no paging, no
/// count, and no end to the scroll; the screen got slower in proportion to how much the
/// product had been used.
///
/// The window is a window, not a lazy builder, on purpose: these screens pass
/// `QRefreshable.unboundedCacheExtent` so that nothing below the fold leaves the semantics
/// tree (SF-03), and a lazily-built list would undo exactly that. What is drawn is real
/// and reachable; what is not drawn is reported, with the control that draws it.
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

  /// `count` documents, numbered so a row can be found by name.
  List<DocumentSummary> manyDocuments(
    int count, {
    PlainStatus status = PlainStatus.waitingForNotary,
  }) => <DocumentSummary>[
    for (int i = 1; i <= count; i++)
      DocumentSummary(id: 'd$i', title: 'Document $i', status: status),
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

  group('WN283-T01 — the first paint draws a page, not an account', () {
    testWidgets('a hundred documents put twenty rows in the tree', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(manyDocuments(100)));
      await tester.pump();

      expect(find.text('Document 1'), findsOneWidget);
      expect(find.text('Document 20'), findsOneWidget);
      expect(
        find.text('Document 21'),
        findsNothing,
        reason: 'the twenty-first row is the first one the window withholds',
      );
      expect(find.text('Document 100'), findsNothing);
    });

    testWidgets('and says how much of the list that is', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(manyDocuments(100)));
      await tester.pump();

      expect(find.text('Showing 20 of 100 documents.'), findsOneWidget);
      expect(find.text('Show more documents'), findsOneWidget);
    });

    testWidgets('a list that fits says nothing about paging', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(manyDocuments(6)));
      await tester.pump();

      expect(find.text('Document 6'), findsOneWidget);
      expect(
        find.textContaining('Showing'),
        findsNothing,
        reason: 'a count under a complete list is a number with nothing to say',
      );
      expect(find.text('Show more documents'), findsNothing);
    });
  });

  group('WN283-T02 — the rest is one tap, and one scroll, away', () {
    testWidgets('the control draws the next page', (WidgetTester tester) async {
      await tester.pumpWidget(wrap(manyDocuments(100)));
      await tester.pump();

      await tester.ensureVisible(find.text('Show more documents'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Show more documents'));
      await tester.pumpAndSettle();

      expect(find.text('Document 40'), findsOneWidget);
      expect(find.text('Document 41'), findsNothing);
      expect(find.text('Showing 40 of 100 documents.'), findsOneWidget);
    });

    testWidgets('and the scroll draws it without being asked', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(manyDocuments(100)));
      await tester.pump();

      // Down the list, until the end of the drawn page is within reach of the window's
      // slack. Dragged in stages because one fling past the end is clamped, and the
      // listener answers a scroll position rather than a gesture.
      for (int i = 0; i < 4; i++) {
        await tester.drag(find.byType(ListView), const Offset(0, -1200));
        await tester.pumpAndSettle();
      }

      expect(
        find.text('Document 21'),
        findsOneWidget,
        reason:
            'reaching the end of a page and finding a button is what the scroll is '
            'for — the button stays for anyone who never makes the gesture',
      );
    });

    testWidgets('the window starts again when the list is narrowed', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(manyDocuments(100)));
      await tester.pump();

      await tester.ensureVisible(find.text('Show more documents'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Show more documents'));
      await tester.pumpAndSettle();
      expect(find.text('Showing 40 of 100 documents.'), findsOneWidget);

      await tester.enterText(find.byType(TextField).first, 'Document');
      await tester.pumpAndSettle();

      // Counted from the top again rather than from page two of the list the user was
      // reading before they typed.
      expect(find.text('Showing 20 of 100 documents.'), findsOneWidget);
    });
  });

  group('WN283-T03 — the scrollable is the one the pull needs', () {
    testWidgets('a ListView, never a SingleChildScrollView', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(manyDocuments(30)));
      await tester.pump();

      // `QRefreshable`'s doc comment: a `SingleChildScrollView` under it clamps the
      // bouncing overscroll back into range on every relayout, which on iOS reads as
      // violent jitter. Four screens were fixed; this one was missed.
      expect(find.byType(QRefreshable), findsOneWidget);
      expect(find.byType(ListView), findsOneWidget);
      expect(find.byType(SingleChildScrollView), findsNothing);
    });
  });

  group('WN283-T04 — the offline copy is bounded', () {
    test('a very long list is cached newest-first and capped', () async {
      final _Vault vault = _Vault();
      final List<DocumentSummary> docs = <DocumentSummary>[
        for (int i = 1; i <= 500; i++)
          DocumentSummary(
            id: 'd$i',
            title: 'Document $i',
            status: PlainStatus.waitingForNotary,
          ),
      ];

      await DocumentListCache(vault).save(DocumentList(documents: docs));
      final DocumentList? read = await DocumentListCache(vault).read();

      expect(
        read?.documents,
        hasLength(DocumentListCache.maxCachedDocuments),
        reason:
            'every document was serialised into one encrypted write on every refresh, '
            'on the main isolate',
      );
      expect(read?.documents.first.id, 'd1');
      expect(read?.isStale, isTrue);
    });
  });
}

/// A stand-in for the encrypted store.
class _Vault implements SecureKeyValueStore {
  final Map<String, String> _values = <String, String>{};

  @override
  Future<void> delete(String key) async => _values.remove(key);

  @override
  Future<String?> read(String key) async => _values[key];

  @override
  Future<Map<String, String>> readAll() async =>
      Map<String, String>.of(_values);

  @override
  Future<void> write(String key, String value) async => _values[key] = value;
}
