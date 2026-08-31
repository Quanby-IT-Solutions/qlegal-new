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

  /// Every icon in the set, for the test that asserts each is bundled and parses.
  static const List<String> all = <String>[notarialSeal, signedDocument];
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
