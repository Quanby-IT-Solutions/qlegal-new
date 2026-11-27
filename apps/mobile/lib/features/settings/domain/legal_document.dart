import 'package:flutter/foundation.dart';

/// Which document. The value the route carries, so a deep link lands on the right one.
enum LegalDocumentKind {
  termsOfUse('terms'),
  privacyPolicy('privacy');

  const LegalDocumentKind(this.slug);

  /// The path segment under `/settings/legal`.
  final String slug;

  /// The document a path segment names, or null where it names none — an unknown slug is
  /// a wrong link, not a reason to guess which policy the user meant.
  static LegalDocumentKind? bySlug(String? slug) {
    for (final LegalDocumentKind kind in values) {
      if (kind.slug == slug) return kind;
    }
    return null;
  }
}

/// A numbered clause inside a section — the web copy's `subsections`.
@immutable
class LegalClause {
  const LegalClause({
    required this.heading,
    this.paragraphs = const <String>[],
    this.bullets = const <String>[],
  }) : assert(
         heading != '',
         'A clause the user cannot navigate to is not a clause.',
       );

  /// The clause number and name, e.g. "2.1 Personal Information".
  final String heading;

  /// The Client's wording, verbatim. See [LegalDocument] on why it is never ours.
  final List<String> paragraphs;

  /// The enumerated items, each already carrying its own punctuation in the source copy.
  final List<String> bullets;
}

/// One top-level part of a document — "PART XIV — LIMITATION OF LIABILITY".
///
/// Structured per part rather than as one blob for the same reason the web page is: a user
/// who wants to know what happens to their video recording should be able to find that
/// part without reading twenty others, and a screen reader should be able to skip by
/// heading. It is also the unit the app collapses, so the document opens as a table of
/// contents rather than forty screens of scrolling.
@immutable
class LegalSection {
  const LegalSection({
    required this.heading,
    this.paragraphs = const <String>[],
    this.bullets = const <String>[],
    this.clauses = const <LegalClause>[],
  }) : assert(
         heading != '',
         'A section the user cannot navigate to is not a section.',
       );

  final String heading;
  final List<String> paragraphs;
  final List<String> bullets;
  final List<LegalClause> clauses;

  /// Whether anything at all sits under the heading.
  ///
  /// **Checked in a test rather than in the constructor** (`SET1-T21`): a list's length is
  /// not a constant expression, so a `const` document cannot assert on it. A heading with
  /// no body is still a promise the page does not keep, so the content test walks every
  /// section of both documents.
  bool get hasBody =>
      paragraphs.isNotEmpty || bullets.isNotEmpty || clauses.isNotEmpty;
}

/// A legal document as the Client publishes it (SET-1, FR-SET-05).
///
/// **The copy is never the Developer's.** DES-32: "the Developer MUST NOT author
/// user-facing legal or regulatory statements." These documents are exactly that, so every
/// string in [intro] and [sections] is copied from the approved wording that ships on the
/// web product — see `scripts/mobile/legal-content-sync.mjs`, which does the copying, and
/// `legal_content.dart`, which is its output. Nothing here is summarised, shortened or
/// re-phrased for the smaller screen: the app must show the same agreement the same account
/// reads in the browser, and a helpful paraphrase of a binding document is a different
/// document.
///
/// Only the chrome around the copy is localised — the heading of the screen, the effective
/// date line, the contact line. The documents themselves are published in English and are
/// not the app's to translate.
@immutable
class LegalDocument {
  const LegalDocument({
    required this.kind,
    required this.heading,
    required this.effectiveDate,
    required this.intro,
    required this.sections,
  }) : assert(heading != '', 'A document with no name cannot be offered.'),
       assert(
         effectiveDate != '',
         'A policy the user cannot date is a policy they cannot rely on: '
         'SEC-08 records consent against the version shown.',
       );

  final LegalDocumentKind kind;

  /// The document's own title, from the copy — "Quanby Legal Terms of Use".
  final String heading;

  /// The date the wording took effect, as the Client writes it.
  ///
  /// SEC-08 requires consent to be recorded against the version of the document shown; the
  /// effective date is the version the Client publishes, so it is displayed rather than
  /// hidden — a user asked to rely on a document is entitled to know which one they are
  /// reading.
  final String effectiveDate;

  final List<String> intro;
  final List<LegalSection> sections;
}
