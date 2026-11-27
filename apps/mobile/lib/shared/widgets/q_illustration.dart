import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';

/// Raster art shown at size — a picture, not a glyph.
///
/// **Deliberately not [QIcons], and deliberately not a Qee pose.** The icon set is a tiny
/// SVG collection that grows only when a domain concept has no honest platform glyph, and
/// it takes its size and colour from the ambient `IconTheme`; these are fixed-colour
/// illustrations meant to be read at 96px and up. Qee is a mascot governed by DES-10 and
/// supplied by the Client — an illustration of a document is not a Qee pose, and filing it
/// as one would blur a line that exists for a reason.
///
/// Supplied at 1x with `2.0x`/`3.0x` buckets beside them, so a 3x phone gets a crisp image
/// and a 1x phone does not pay for one (PERF-06).
abstract final class QIllustrations {
  /// A Philippine government ID, framed inside capture brackets.
  ///
  /// Informative rather than decorative: it is the answer to "what should I hold up, and
  /// how?", which is a question the surrounding copy cannot fully answer in words.
  static const String sampleGovernmentId =
      'assets/illustrations/sample-government-id.png';

  /// Schematic identity documents for Annex A screen 7's "Supported Government IDs" card.
  ///
  /// **Diagrams, not depictions, and developer-authored.** They draw the *anatomy* of a
  /// document — a portrait block, field lines, a booklet cover — so a reader can tell the
  /// three types apart at thumbnail size. None of them carries an issuing-authority mark, a
  /// national emblem or a readable field: a coat of arms is a state emblem and not ours to
  /// draw, and a convincing picture of an ID is not something a product should ship.
  ///
  /// Replace them in place if the Client supplies artwork; nothing else changes.
  static const String idDriversLicense =
      'assets/illustrations/id-drivers-license.svg';
  static const String idPassport = 'assets/illustrations/id-passport.svg';
  static const String idNational = 'assets/illustrations/id-national.svg';

  /// A document with an add badge. The empty document list, and getting a first one in.
  static const String addDocument = 'assets/illustrations/add-document.png';

  /// A document scanner. Photographing a paper document (FR-DOC-02).
  static const String scanDocument = 'assets/illustrations/scan-document.png';

  /// Decorative completed-document concept; never proof of legal validity or security.
  static const String documentComplete =
      'assets/illustrations/document-complete.webp';

  /// Decorative document-upload concept; never confirmation of storage or delivery.
  static const String documentUpload =
      'assets/illustrations/document-upload.webp';

  /// Decorative identity-check concept; never proof that a person's identity was verified.
  static const String identityCheck =
      'assets/illustrations/identity-check.webp';

  /// Decorative request-progress concept; never confirmation that a request was received.
  static const String requestSent = 'assets/illustrations/request-sent.webp';

  /// Decorative signing concept; never proof of a signature's validity or completion.
  static const String documentSigning =
      'assets/illustrations/document-signing.webp';

  /// Decorative support concept; never a privacy guarantee or portrayal of a real adviser.
  static const String supportChat = 'assets/illustrations/support-chat.webp';

  // ── Awaiting the asset ────────────────────────────────────────────────────
  //
  // **`assets/brand/google-mark.svg` — Google's own file, unmodified.**
  //
  // Deliberately not drawn here. Google's Sign-In branding guidelines require the official
  // mark used as supplied, and an approximation of a four-colour trademark redrawn from
  // memory would be both visibly wrong and not ours to author. Downloaded from Google's
  // branding page it is one file and one line at the call site.
  //
  // It also does not belong in `QIcons`: that set is monochrome SVG that takes its colour
  // from `IconTheme`, and this mark must never be recoloured.

  /// Every illustration, for the test that asserts each is bundled and decodes.
  static const List<String> all = <String>[
    sampleGovernmentId,
    idDriversLicense,
    idPassport,
    idNational,
    addDocument,
    scanDocument,
    documentComplete,
    documentUpload,
    identityCheck,
    requestSent,
    documentSigning,
    supportChat,
  ];
}

/// Draws a [QIllustrations] asset at a given height.
///
/// **Semantics are required rather than defaulted.** An illustration is decorative far more
/// often than not, but "far more often" is not "always" — the sample ID is doing real work
/// — and a picture announced wrongly is either noise in a screen reader or a silent gap
/// where the only explanation was. Making the caller say which forces the decision to be
/// made once, at the call site, where the context to make it exists (DES-11, SF-30).
class QIllustration extends StatelessWidget {
  const QIllustration(
    this.asset, {
    super.key,
    required this.height,
    required this.semantics,
  });

  final String asset;
  final double height;

  /// Decorative, or described. See the class note.
  final QImageSemantics semantics;

  @override
  Widget build(BuildContext context) {
    // SVG for the schematic documents, raster for the supplied artwork. Chosen from the
    // extension rather than from a second parameter: the file already says which it is,
    // and a caller that had to agree with it could disagree with it.
    if (asset.endsWith('.svg')) {
      return semantics.wrap(
        SvgPicture.asset(
          asset,
          height: height,
          fit: BoxFit.contain,
          excludeFromSemantics: true,
        ),
      );
    }

    final Widget image = Image.asset(
      asset,
      height: height,
      // **Classified here as well as outside** (DES-11, SF-30). [semantics] already wraps
      // this in either `ExcludeSemantics` or a labelled `Semantics`, so an announcement
      // from the `Image` itself would be a second, competing one — "image" read out
      // underneath the description that replaced it. Saying so at the call site is also
      // what the SF-30 lint checks, and a widget that passes only because a wrapper
      // happens to be correct is one the next caller can quietly break.
      excludeFromSemantics: true,
      // Contained, never cropped: these are whole objects, and a cropped scanner reads as
      // a rendering fault rather than as a style.
      fit: BoxFit.contain,
      // A missing asset is a build mistake, and a red X in front of a user is worse than
      // the layout closing up around nothing.
      errorBuilder: (BuildContext _, Object _, StackTrace? _) =>
          SizedBox(height: height),
    );

    return semantics.wrap(image);
  }
}
