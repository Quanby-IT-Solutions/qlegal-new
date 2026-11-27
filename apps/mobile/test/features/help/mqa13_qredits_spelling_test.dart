import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/help/data/published_faq_content.dart';
import 'package:mobile/features/help/domain/published_faq.dart';

/// MQA-13 T (iOS walk, 2026-11-06, `1106-89`): the QRedits answer spelt the credit unit
/// "QRedits", "Qredit" and "Qredits"; the rest of the app says "Qredits". The sync script
/// corrects the spelling of the website's snapshot (`SPELLING_CORRECTIONS`), wording intact.
void main() {
  Iterable<String> textsOf(FaqBlock block) => switch (block) {
    FaqParagraph(:final String text) ||
    FaqHeading(:final String text) ||
    FaqNote(:final String text) => <String>[text],
    FaqBullets(:final List<String> items) ||
    FaqSteps(:final List<String> items) => items,
    FaqTable(:final List<String> headers, :final List<List<String>> rows) =>
      <String>[...headers, for (final List<String> row in rows) ...row],
    _ => const <String>[],
  };

  test('MQA13-T no published question or answer spells it "QRedits"', () {
    final List<String> texts = <String>[
      ...publishedFaqCategories,
      for (final PublishedFaq faq in publishedFaqs) ...<String>[
        faq.question,
        for (final FaqBlock block in faq.blocks) ...textsOf(block),
      ],
    ];
    expect(
      publishedFaqs.any((PublishedFaq f) => f.question.contains('Qredits')),
      isTrue,
      reason: 'the question is still published, spelt the app\'s way',
    );
    expect(texts.where((String t) => t.contains('QRedits')), isEmpty);
  });
}
