import 'package:flutter/foundation.dart';

/// One section of the security explainer, as the Client supplies it.
///
/// Structured per principle rather than as one prose blob because **SEC-07** names the
/// three RA 10173 principles the processing must satisfy — transparency, legitimate
/// purpose and proportionality — and a user who wants to know "why do you need my ID"
/// should be able to find that answer without reading everything.
@immutable
class SecuritySection {
  const SecuritySection({required this.heading, required this.body})
    : assert(
        heading != '',
        'A section the user cannot navigate to is not a section.',
      ),
      assert(
        body != '',
        'A heading with no body is a promise the page does not keep.',
      );

  /// The section heading, from the Copy Deck.
  final String heading;

  /// The Client's plain-language explanation, at SF-15's Grade 5–6 reading level.
  ///
  /// **Client-authored, always.** DES-32: "the Developer MUST NOT author user-facing legal
  /// or regulatory statements." A security explainer is exactly that — it describes how
  /// personal and sensitive personal information is processed under RA 10173, and getting
  /// it wrong is a regulatory exposure, not a copy defect.
  final String body;
}

/// The security explainer's content (SEC-07, DES-32, SF-15).
///
/// **Empty until the Copy Deck is issued.** D-05 has not been delivered (`WN-013`), and
/// the text here is Client-supplied legal and regulatory copy that the Developer is
/// forbidden to write. So [sections] is empty, [isAvailable] is `false`, and the shell
/// says so plainly rather than inventing a reassurance the Client has not made.
///
/// This is the same shape FND-4 uses for the hotline: the mechanism is complete and
/// tested, and the Client-owned value is absent and visibly so. A test asserts the shipped
/// content stays empty, so the day someone writes legal prose here the build fails.
@immutable
class SecurityExplainerContent {
  const SecurityExplainerContent({required this.sections, this.version});

  /// What ships today: nothing, because nothing has been approved.
  const SecurityExplainerContent.awaitingCopyDeck()
    : sections = const <SecuritySection>[],
      version = null;

  final List<SecuritySection> sections;

  /// The Copy Deck version this content came from.
  ///
  /// SEC-08 requires consent to be recorded with "timestamp and **version** of the"
  /// document shown. ONB-7 owns that recording; FND-5 owes it a version to record, and a
  /// notice that cannot say which text the user saw makes the consent record unprovable.
  final String? version;

  bool get isAvailable => sections.isNotEmpty;
}
