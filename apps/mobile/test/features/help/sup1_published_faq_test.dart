import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/help/domain/help_entry.dart';
import 'package:mobile/features/help/presentation/screens/help_screen.dart';
import 'package:mobile/features/help/data/published_faq_content.dart';
import 'package:mobile/features/help/domain/published_faq.dart';
import 'package:mobile/features/help/presentation/screens/published_faq_answer_screen.dart';
import 'package:mobile/features/help/presentation/screens/published_faq_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// SUP1-T21 — FR-SUP-05: the questions the website publishes, in the app.
///
/// The Help tab answered five questions of its own and nothing the marketing site answers,
/// so a caller who read about fees or enrolment online found nothing about either here.
/// `scripts/mobile/faq-content-sync.mjs --check` proves the copy still matches the web; this
/// covers the app's half — that every published answer is reachable and drawn as itself.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  Future<void> pump(WidgetTester tester, Widget child) => pumpComponent(
    tester,
    child,
    chrome: PumpChrome.bare,
    theme: AppTheme.light(),
  );

  group('the content is whole', () {
    test('every question has an id, a category and a body', () {
      expect(publishedFaqs, isNotEmpty);
      expect(publishedFaqCategories, isNotEmpty);

      final Set<String> ids = <String>{};
      for (final PublishedFaq entry in publishedFaqs) {
        expect(entry.id, isNotEmpty);
        expect(entry.question, isNotEmpty);
        expect(
          entry.blocks,
          isNotEmpty,
          reason: '${entry.question} is a question with no answer',
        );
        expect(
          publishedFaqCategories,
          contains(entry.category),
          reason:
              '${entry.question} is filed under a category the list cannot show',
        );
        expect(ids.add(entry.id), isTrue, reason: 'duplicate id ${entry.id}');
      }
    });

    test('every category holds at least one listed question', () {
      for (final String category in publishedFaqCategories) {
        expect(
          publishedFaqs.where(
            (PublishedFaq entry) =>
                entry.isListed && entry.category == category,
          ),
          isNotEmpty,
          reason: '$category would be drawn as an empty heading',
        );
      }
    });

    test('every reference and parent resolves to a question that exists', () {
      final Map<String, PublishedFaq> byId = <String, PublishedFaq>{
        for (final PublishedFaq entry in publishedFaqs) entry.id: entry,
      };
      for (final PublishedFaq entry in publishedFaqs) {
        if (entry.nestedUnder case final String parent?) {
          expect(
            byId,
            contains(parent),
            reason:
                '${entry.question} hangs off an answer the app does not have',
          );
        }
        for (final FaqBlock block in entry.blocks) {
          if (block is FaqReference) {
            expect(
              byId,
              contains(block.id),
              reason:
                  '${entry.question} links to an answer the app does not have',
            );
          }
        }
      }
    });

    test('the NotarioPH source nests nothing, so every question is listed', () {
      // The QLegal site hid two policies under their parent answers; the NotarioPH site
      // does not. The nesting model stays (`_nestedPair` below exercises it), but the
      // shipped content must not silently start hiding a question with no way in.
      expect(
        publishedFaqs.where((PublishedFaq entry) => !entry.isListed),
        isEmpty,
      );
      expect(
        publishedFaqs.any(
          (PublishedFaq entry) =>
              entry.blocks.any((FaqBlock block) => block is FaqReference),
        ),
        isFalse,
      );
    });

    test('the website\'s own six categories, and the brand is NotarioPH', () {
      expect(publishedFaqCategories, <String>[
        'General Information',
        'Electronic Notarization',
        'Legal Compliance',
        'Pricing',
        'For Electronic Notary Publics (ENPs)',
        'For Enterprises',
      ]);
      expect(publishedFaqs.first.question, 'What is Notario.PH by Qlegal?');
      for (final PublishedFaq entry in publishedFaqs) {
        expect(
          entry.question,
          isNot(contains('QLegal')),
          reason: 'the QLegal site\'s copy leaked into the NotarioPH app',
        );
      }
    });
  });

  group('Help reaches it', () {
    testWidgets('the row under the five bundled questions opens the list', (
      WidgetTester tester,
    ) async {
      int browsed = 0;
      await pump(
        tester,
        HelpScreen(
          contact: const SupportContact(
            hotline: '(02) 8888 1234',
            hours: '8am to 8pm',
          ),
          onChat: () {},
          onCall: () {},
          onOpenFaq: (FaqItem _) {},
          onBrowseQuestions: () => browsed++,
          onRefresher: () {},
          onOpenTopic: (HelpEntry _) {},
          onOpenSupportSite: () {},
        ),
      );

      final Finder row = find.byKey(const Key('help-faq-browse'));
      await tester.ensureVisible(row);
      await tester.pumpAndSettle();
      await tester.tap(row);
      await tester.pump();

      expect(browsed, 1);
    });
  });

  group('the list', () {
    testWidgets('groups the questions the way the website does', (
      WidgetTester tester,
    ) async {
      final List<String> opened = <String>[];
      await pump(
        tester,
        PublishedFaqScreen(
          categories: publishedFaqCategories,
          entries: publishedFaqs,
          onOpen: (PublishedFaq entry) => opened.add(entry.id),
          onBack: () {},
        ),
      );

      for (final String category in publishedFaqCategories) {
        expect(find.text(category), findsWidgets, reason: category);
      }

      final PublishedFaq first = publishedFaqs.firstWhere(
        (PublishedFaq entry) => entry.isListed,
      );
      final Finder row = find.byKey(
        ValueKey<String>('published-faq-${first.id}'),
      );
      await tester.ensureVisible(row);
      await tester.pumpAndSettle();
      await tester.tap(row);
      await tester.pump();
      expect(opened, <String>[first.id]);
    });

    testWidgets('a nested answer is inside its parent, not a second row', (
      WidgetTester tester,
    ) async {
      await pump(
        tester,
        PublishedFaqScreen(
          categories: const <String>['Fees'],
          entries: _nestedPair,
          onOpen: (PublishedFaq _) {},
          onBack: () {},
        ),
      );

      expect(
        find.byKey(const ValueKey<String>('published-faq-parent')),
        findsOneWidget,
      );
      expect(
        find.byKey(const ValueKey<String>('published-faq-child')),
        findsNothing,
      );
    });

    testWidgets('there is a way out (SF-26)', (WidgetTester tester) async {
      int left = 0;
      await pump(
        tester,
        PublishedFaqScreen(
          categories: publishedFaqCategories,
          entries: publishedFaqs,
          onOpen: (PublishedFaq _) {},
          onBack: () => left++,
        ),
      );

      await tester.tap(find.byType(QBackControl));
      await tester.pump();
      expect(left, 1);
    });
  });

  group('an answer', () {
    testWidgets('draws paragraphs, headings, lists and notes', (
      WidgetTester tester,
    ) async {
      final PublishedFaq entry = publishedFaqs.firstWhere(
        (PublishedFaq candidate) =>
            candidate.blocks.any((FaqBlock block) => block is FaqBullets) &&
            candidate.blocks.any((FaqBlock block) => block is FaqHeading),
      );
      await pump(tester, _answer(entry));

      expect(find.text(entry.question), findsOneWidget);
      expect(find.text(entry.category), findsOneWidget);
      for (final FaqBlock block in entry.blocks) {
        switch (block) {
          case FaqParagraph(:final String text):
          case FaqHeading(:final String text):
          case FaqNote(:final String text):
            expect(find.text(text), findsWidgets, reason: text);
          case FaqBullets(:final List<String> items):
          case FaqSteps(:final List<String> items):
            for (final String item in items) {
              expect(find.text(item), findsWidgets, reason: item);
            }
          case FaqTable():
          case FaqReference():
            break;
        }
      }
    });

    testWidgets('a table keeps every cell and its header label', (
      WidgetTester tester,
    ) async {
      final PublishedFaq entry = _tableAnswer;
      final FaqTable table = entry.blocks.whereType<FaqTable>().first;
      await pump(tester, _answer(entry));

      // Every row, every cell — the eligibility answer is the table, so a row dropped in
      // the name of fitting a phone is the answer being wrong.
      for (final List<String> row in table.rows) {
        for (final String cell in row) {
          expect(
            find.text(cell, skipOffstage: false),
            findsWidgets,
            reason: cell,
          );
        }
      }
      // The headers survive as the label above each cell rather than as a header row.
      expect(find.text(table.headers.last, skipOffstage: false), findsWidgets);
    });

    testWidgets('a reference opens the answer it points at', (
      WidgetTester tester,
    ) async {
      final PublishedFaq entry = _nestedPair.first;
      final FaqReference reference = entry.blocks
          .whereType<FaqReference>()
          .first;
      final List<String> opened = <String>[];
      await pump(
        tester,
        _answer(entry, onOpenRelated: opened.add, pool: _nestedPair),
      );

      final Finder row = find.byKey(
        ValueKey<String>('published-faq-related-${reference.id}'),
      );
      await tester.ensureVisible(row);
      await tester.pumpAndSettle();
      await tester.tap(row);
      await tester.pump();
      expect(opened, <String>[reference.id]);
    });

    testWidgets('a reference the app cannot resolve is drawn as nothing', (
      WidgetTester tester,
    ) async {
      const PublishedFaq orphan = PublishedFaq(
        id: 'orphan',
        category: 'Fees',
        question: 'A question whose link went stale',
        blocks: <FaqBlock>[FaqReference('a-question-that-was-removed')],
      );
      await pump(tester, _answer(orphan));

      expect(
        find.byKey(
          const ValueKey<String>(
            'published-faq-related-a-question-that-was-removed',
          ),
        ),
        findsNothing,
      );
      expect(find.text(orphan.question), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('escalation is one tap away (FR-SUP-04)', (
      WidgetTester tester,
    ) async {
      final PublishedFaq entry = publishedFaqs.first;
      await pump(tester, _answer(entry, onCall: () {}));
      final AppL10n l10n = AppL10n.of(
        tester.element(find.byType(PublishedFaqAnswerScreen)),
      );

      expect(
        find.text(l10n.helpStillStuck, skipOffstage: false),
        findsOneWidget,
      );
      expect(find.text(l10n.helpCall, skipOffstage: false), findsOneWidget);
    });
  });

  group('layout', () {
    testWidgets('the list survives 100/150/200%', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'sup-1/published-faq',
        chrome: PumpChrome.page,
        capture: false,
        builder: (BuildContext context) => PublishedFaqScreen(
          categories: publishedFaqCategories,
          entries: publishedFaqs,
          onOpen: (PublishedFaq _) {},
          onBack: () {},
        ),
      );
    });

    testWidgets('an answer with a table survives 100/150/200%', (
      WidgetTester tester,
    ) async {
      final PublishedFaq entry = _tableAnswer;
      await SnapshotHarness.verify(
        tester,
        name: 'sup-1/published-faq-answer',
        chrome: PumpChrome.page,
        capture: false,
        builder: (BuildContext context) => _answer(entry),
      );
    });
  });
}

Widget _answer(
  PublishedFaq entry, {
  void Function(String id)? onOpenRelated,
  VoidCallback? onCall,
  List<PublishedFaq>? pool,
}) => PublishedFaqAnswerScreen(
  entry: entry,
  onCall: onCall,
  relatedQuestion: (String id) => (pool ?? publishedFaqs)
      .where((PublishedFaq candidate) => candidate.id == id)
      .map((PublishedFaq candidate) => candidate.question)
      .firstOrNull,
  onOpenRelated: onOpenRelated ?? (String _) {},
  onBack: () {},
);

/// The shipped NotarioPH copy has no table, no cross-reference and no nesting, so the app's
/// drawing of those is exercised on entries shaped like the ones the QLegal site published.
const PublishedFaq _tableAnswer = PublishedFaq(
  id: 'which-documents',
  category: 'Fees',
  question: 'Which documents can be notarised?',
  blocks: <FaqBlock>[
    FaqParagraph('Most of them.'),
    FaqTable(
      headers: <String>['Document', 'Act', 'Notes'],
      rows: <List<String>>[
        <String>['Affidavit', 'Jurat', 'The signer swears before the notary.'],
        <String>[
          'Contract',
          'Acknowledgment',
          'The signer confirms the signature.',
        ],
      ],
    ),
  ],
);

const List<PublishedFaq> _nestedPair = <PublishedFaq>[
  PublishedFaq(
    id: 'parent',
    category: 'Fees',
    question: 'A question that quotes a policy',
    blocks: <FaqBlock>[FaqReference('child')],
  ),
  PublishedFaq(
    id: 'child',
    category: 'Fees',
    question: 'The policy it quotes',
    blocks: <FaqBlock>[FaqParagraph('The policy text.')],
    nestedUnder: 'parent',
  ),
];
