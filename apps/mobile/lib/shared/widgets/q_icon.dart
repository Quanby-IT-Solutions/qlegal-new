import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

/// The icons that are **this product's**, rather than the platform's (`WN-136`).
///
/// The rule, and the reason there are only two: a concept the whole world shares gets the
/// platform's glyph — a chevron is a chevron, a gear is a gear, and redrawing them buys
/// unfamiliarity at the price of drawing them. A concept that is *ours* has no platform
/// glyph, and the nearest one misdescribes it. `Icons.description_outlined` is a file; the
/// documents in this app have been signed and sealed by a notary, which is not the same
/// thing and is the entire product.
///
/// So this set grows only when a domain concept has no honest platform equivalent, never
/// to restyle one that does. A half-migrated icon system reads as an unfinished one.
abstract final class QIcons {
  static const String notarialSeal = 'assets/icons/notarial-seal.svg';
  static const String signedDocument = 'assets/icons/signed-document.svg';

  // ── The onboarding set ─────────────────────────────────────────────────────
  //
  // **These are here for a different reason than the two above, and the rule still
  // holds.** Those two exist because the platform has no glyph for a notarial seal. These
  // exist because the platform's glyphs are drawn to a *different* specification: Material
  // mixes filled and outlined forms at varying optical weights, and a flow that alternates
  // between them reads as assembled from several sets — which is exactly what the
  // onboarding screens looked like beside their reference sheets.
  //
  // So the set grows by one coherent family, drawn to one stroke weight, for one flow. It
  // is not an invitation to restyle the platform's glyphs everywhere: a chevron is still a
  // chevron, and `Icons.chevron_right` is still what draws it.

  /// Step 1 of how-it-works — the document leaving the device.
  static const String uploadDocument = 'assets/icons/upload-document.svg';

  /// Step 2 — a face inside capture brackets.
  static const String verifyIdentity = 'assets/icons/verify-identity.svg';

  /// Step 3 — meeting a person, not joining a call.
  static const String meetNotary = 'assets/icons/meet-notary.svg';

  /// Step 4 — the document, notarized.
  static const String receiveDocument = 'assets/icons/receive-document.svg';

  /// Intent: notarize a document.
  static const String notarizeDocument = 'assets/icons/notarize-document.svg';

  /// Intent: sign a document.
  static const String signDocument = 'assets/icons/sign-document.svg';

  /// Intent: I was invited to sign.
  static const String invitedToSign = 'assets/icons/invited-to-sign.svg';

  /// Intent: I am just exploring.
  static const String explore = 'assets/icons/explore.svg';

  /// Trust claim: secure and private.
  static const String securePrivate = 'assets/icons/secure-private.svg';

  /// Trust claim: quick and easy.
  static const String quickEasy = 'assets/icons/quick-easy.svg';

  /// Trust claim: legally compliant.
  static const String legallyCompliant = 'assets/icons/legally-compliant.svg';

  /// Liveness guidance: stay in good lighting.
  static const String goodLighting = 'assets/icons/good-lighting.svg';

  /// Liveness guidance: turn your head when prompted.
  ///
  /// **Informative rather than decorative** (DES-11): the arrow states which way to turn,
  /// so a caller must describe it rather than hide it.
  static const String turnHead = 'assets/icons/turn-head.svg';

  /// Every icon in the set, for the test that asserts each is bundled and parses.
  static const List<String> all = <String>[
    notarialSeal,
    signedDocument,
    uploadDocument,
    verifyIdentity,
    meetNotary,
    receiveDocument,
    notarizeDocument,
    signDocument,
    invitedToSign,
    explore,
    securePrivate,
    quickEasy,
    legallyCompliant,
    goodLighting,
    turnHead,
  ];
}

/// Draws a [QIcons] asset with the same rules a Material `Icon` follows.
///
/// **Inherits from `IconTheme`, deliberately.** Size and colour come from the ambient theme
/// exactly as they do for `Icon`, which is what lets one of these sit inside `QCard`'s hero
/// surface — that card sets an `IconTheme` of white because its gradient is fixed while the
/// scheme is not, and an icon that took its colour from `colorScheme` instead would repeat
/// `WN-135` in a new place.
class QIcon extends StatelessWidget {
  const QIcon(
    this.asset, {
    super.key,
    this.size,
    this.color,
    this.semanticLabel,
  });

  final String asset;
  final double? size;
  final Color? color;

  /// **Null means decorative** (DES-11, SF-30), which is the common case: these sit beside
  /// a label that already says what the row is, and announcing both says it twice.
  final String? semanticLabel;

  @override
  Widget build(BuildContext context) {
    final IconThemeData ambient = IconTheme.of(context);
    final double resolved = size ?? ambient.size ?? 24;

    return SvgPicture.asset(
      asset,
      width: resolved,
      height: resolved,
      colorFilter: ColorFilter.mode(
        color ?? ambient.color ?? Theme.of(context).colorScheme.onSurface,
        BlendMode.srcIn,
      ),
      semanticsLabel: semanticLabel,
      excludeFromSemantics: semanticLabel == null,
    );
  }
}
