import 'package:flutter/foundation.dart';

/// A piece of one published answer (SUP-1, FR-SUP-05).
///
/// The web FAQ is not plain prose: an answer is paragraphs, sub-headings, lists, a table of
/// which documents can be e-notarised, and pointers to other answers. Flattening all of
/// that into one string — which is what the app's five bundled questions are — would turn
/// the eligibility table into an unreadable run-on, so the structure travels with the copy
/// and each kind is drawn as itself.
@immutable
sealed class FaqBlock {
  const FaqBlock();
}

class FaqParagraph extends FaqBlock {
  const FaqParagraph(this.text);

  final String text;
}

/// A sub-heading inside an answer.
class FaqHeading extends FaqBlock {
  const FaqHeading(this.text);

  final String text;
}

/// A caveat the website sets apart from the surrounding prose.
class FaqNote extends FaqBlock {
  const FaqNote(this.text);

  final String text;
}

class FaqBullets extends FaqBlock {
  const FaqBullets(this.items);

  final List<String> items;
}

/// A numbered list — steps, in the order they happen.
class FaqSteps extends FaqBlock {
  const FaqSteps(this.items);

  final List<String> items;
}

/// A table, as the website publishes it.
///
/// Drawn as a row of labelled cells per record rather than as a grid: the eligibility table
/// is three columns wide and its third column is a sentence, which on a phone is either
/// clipped or scrolled sideways. The headers stay, as the labels of each cell.
class FaqTable extends FaqBlock {
  const FaqTable({required this.headers, required this.rows});

  final List<String> headers;
  final List<List<String>> rows;
}

/// A pointer to another answer, by [PublishedFaq.id].
///
/// The website renders these inline as links into the same modal. The app opens the other
/// answer as its own screen, so an answer that is really two documents deep does not become
/// one unending page.
class FaqReference extends FaqBlock {
  const FaqReference(this.id);

  final String id;
}

/// One question and answer as the Client publishes it (SUP-1, FR-SUP-05).
///
/// **The copy is the website's, not ours.** DES-32 keeps user-facing content with the
/// Client; the answers here are copied by `scripts/mobile/faq-content-sync.mjs` from the
/// modules the marketing site renders, so a caller who read an answer online and then opens
/// the app is not given a second, differently-worded version of it.
///
/// This does not replace the app's own [FaqItem] set, which answers what a person getting a
/// document notarised asks — what a jurat is, which IDs are accepted. The website's FAQ is
/// written for lawyers enrolling as Electronic Notaries Public and does not cover those.
@immutable
class PublishedFaq {
  const PublishedFaq({
    required this.id,
    required this.category,
    required this.question,
    required this.blocks,
    this.nestedUnder,
  }) : assert(id != '', 'An answer with no id cannot be linked to.'),
       assert(question != '', 'An answer with no question is not an answer.');

  /// A slug derived from the question — stable across re-orderings of the FAQ.
  final String id;

  /// The website's own grouping: "Enrollment", "Fees", "Account", …
  final String category;

  final String question;
  final List<FaqBlock> blocks;

  /// Set on an answer the website hides from its list and opens from a parent answer —
  /// a policy quoted in full under the question that refers to it. Listing it twice would
  /// put a page of policy where a question should be.
  final String? nestedUnder;

  /// Whether this answer appears in the list, rather than only inside its parent.
  bool get isListed => nestedUnder == null;
}
