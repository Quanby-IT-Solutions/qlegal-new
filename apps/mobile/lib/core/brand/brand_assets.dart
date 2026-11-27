import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';

/// The NotarioPH brand assets, as shipped (`apps/mobile/DESIGN.md` §1, §8).
///
/// **Sourced, not drawn.** The guide's logo-integrity rule — "Never redraw, simplify,
/// recolor, or regenerate the NotarioPH, QLegal, or legal-partner marks" — is the same
/// discipline the previous identity shipped under. These files are copied unmodified from
/// `apps/web/public/` — the Client's own production web app — and downscaled into
/// Flutter's resolution buckets. Downscaling is not redrawing: no pixel is re-authored,
/// no colour is changed, nothing is re-composed.
///
/// The guide marks the current logo files as working raster references until the official
/// vector master package is supplied; when it lands, these files are replaced in place and
/// nothing else changes.
class BrandAssets {
  const BrandAssets._();

  /// The primary horizontal lockup: mark, "NotarioPH" wordmark and the subordinate
  /// "BY QLEGAL" attribution line. The guide assigns it to headers and landing surfaces,
  /// and requires the attribution line never to detach or grow to equal prominence.
  static const String lockup = 'assets/brand/notarioph-lockup.png';

  /// The mark alone, for places too narrow for the full lockup — the guide's
  /// "mark-only" role: compact badges and small square placements.
  static const String mark = 'assets/brand/notarioph-mark.png';

  /// Google's "Sign in with Google" button, light mode, exactly as Google supplies it.
  ///
  /// The complete button — boundary, logo and text — not the logo alone. Google's branding
  /// guidelines list "the Google icon or logo by itself without the button boundary and
  /// without text" among the things not to do, and a custom button would additionally have
  /// to be set in Google Sans Medium on a white, light, dark or neutral background.
  ///
  /// @see https://developers.google.com/identity/branding-guidelines
  static const String googleSignInLight =
      'assets/brand/google-signin-light.png';

  /// The dark-mode button. Google ships both and says to pick by mode.
  static const String googleSignInDark = 'assets/brand/google-signin-dark.png';

  /// The lockup's intrinsic aspect ratio, from the supplied file (818 × 305).
  ///
  /// Named so callers size by height and let width follow. A caller that sets both would
  /// be free to distort the mark, which the guide's "do not distort" rule prohibits as
  /// surely as recolouring does.
  static const double lockupAspectRatio = 818 / 305;

  /// The mark is square (512 × 512).
  static const double markAspectRatio = 1;

  /// The stacked lockup — mark above the wordmark — as the web hero centres it.
  ///
  /// **A different file from [lockup], not a re-layout of it.** The web's hero puts
  /// `notarioph-primary-logo.png` at the centre of its orbit, and that artwork stacks the
  /// mark over "NotarioPH by QLegal" rather than setting them side by side. Sizing the
  /// horizontal lockup down to fit a circle would leave a wide, thin mark in a round
  /// space; this is the composition the brand supplies for exactly that placement.
  static const String stackedLockup = 'assets/brand/notarioph-stacked.webp';

  /// Square (500 × 500 as supplied).
  static const double stackedLockupAspectRatio = 1;

  /// The Supreme Court of the Philippines seal.
  ///
  /// One of the two marks the trust band carries. Copied from the web app's
  /// `public/registry/` and downscaled — the rim lettering is not legible at band size and
  /// is not meant to be. What it has to say, it says by being recognisably a state seal;
  /// the sentence a screen reader hears is the semantic label, not the artwork.
  static const String sealSupremeCourt = 'assets/brand/seal-supreme-court.webp';

  /// The Supreme Court's Electronic Notary Services seal.
  ///
  /// The more directly relevant of the two: ENS is the programme this product operates
  /// under. Kept in its own supplied colour rather than tinted to the brand palette — a
  /// recoloured state seal is not that seal.
  static const String sealEns = 'assets/brand/seal-ens.webp';

  /// Both seals are square roundels.
  static const double sealAspectRatio = 1;
}

/// Renders the NotarioPH lockup (`apps/mobile/DESIGN.md` §8).
///
/// **There is no tint, opacity or blend parameter, and that is the design.** The guide
/// keeps "the approved navy, blue, red, white, and monochrome variants only". A widget
/// that accepted a colour would make breaking that requirement a matter of passing an
/// argument; this one makes it impossible without editing this file, which is visible in
/// review.
///
/// **Clear space is the caller's job.** The guide asks at least 1× clear space around the
/// complete lockup, using the cap height of the "N" as x until the official geometry
/// guide is supplied. This widget applies **no padding of its own** — the calling screen
/// spaces it with FND-1 tokens, so when the official geometry arrives the clear space
/// becomes a constant in one place rather than a value already scattered across ten
/// screens under an assumed number.
class QBrandLockup extends StatelessWidget {
  const QBrandLockup({
    super.key,
    required this.height,
    required this.semantics,
    this.variant = BrandLockupVariant.full,
  }) : assert(height > 0, 'A lockup with no height is not a lockup.');

  /// The rendered height. Width follows from the supplied file's own proportions.
  final double height;

  /// FND-3: every image is classified, and an unclassified one does not compile. The
  /// lockup is usually informative on a welcome screen — it is how the user learns whose
  /// app this is — and decorative once the app bar already names it.
  final QImageSemantics semantics;

  final BrandLockupVariant variant;

  @override
  Widget build(BuildContext context) {
    // FND-3's own API rather than a second classification mechanism here: `wrap` is what
    // every other image in the app goes through, so the lockup is announced by the same
    // rules as everything else.
    return semantics.wrap(_onItsOwnBackground(context, _image()));
  }

  /// Both dimensions are computed from [height] and the file's own recorded ratio.
  ///
  /// Deliberately not `BoxFit.fitHeight` against the decoded image. Two reasons, and the
  /// second is the one that matters: a layout that depends on the image having decoded
  /// reflows the moment it does, so the first frame of the welcome screen would jump —
  /// and the proportions would then be whatever the file happens to be rather than what
  /// the Client supplied. Sizing from the constant means a re-exported asset of the wrong
  /// shape is letterboxed rather than silently changing the brand's geometry.
  Widget _image() {
    final String asset = switch (variant) {
      BrandLockupVariant.full => BrandAssets.lockup,
      BrandLockupVariant.markOnly => BrandAssets.mark,
    };
    final double ratio = switch (variant) {
      BrandLockupVariant.full => BrandAssets.lockupAspectRatio,
      BrandLockupVariant.markOnly => BrandAssets.markAspectRatio,
    };

    final Widget image = SizedBox(
      height: height,
      width: height * ratio,
      child: Image.asset(
        asset,
        fit: BoxFit.contain,
        // Excluded from Flutter's own semantics because this widget has already
        // classified it above; leaving both on produces two nodes for one image.
        excludeFromSemantics: true,
      ),
    );

    return image;
  }

  /// The supplied lockup, on the background it was drawn for.
  ///
  /// The primary lockup's wordmark is navy ink on transparency, drawn for white and
  /// light-blue surfaces; the guide's reversed white variant is a separate file used
  /// "only on approved navy or dark-blue backgrounds". NotarioPH ships light-only
  /// (`apps/mobile/DESIGN.md` §2), so in practice this branch never fires — but if a
  /// dark appearance is ever reviewed in, the navy ink must not be handed to it
  /// invisibly. What changes is what sits behind the file, never a pixel of it: the
  /// ordinary treatment for a logo whose dark variant has not been wired in.
  static Widget _onItsOwnBackground(BuildContext context, Widget image) {
    if (Theme.of(context).brightness != Brightness.dark) return image;
    // **Hugs the artwork.** Call sites hand this tight constraints — a sign-in column
    // stretches its children — so without this the backing paints a white bar the width
    // of the screen. The alignment is start-relative, which leaves a header exactly
    // where it was and lets a centred caller centre the whole chip.
    return Align(
      alignment: AlignmentDirectional.centerStart,
      widthFactor: 1,
      heightFactor: 1,
      child: DecoratedBox(
        decoration: const BoxDecoration(
          color: AppPalette.white,
          borderRadius: AppRadius.smAll,
        ),
        child: Padding(
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.xs,
            vertical: AppSpacing.xxs,
          ),
          child: image,
        ),
      ),
    );
  }
}

/// Which of the supplied files to render.
enum BrandLockupVariant {
  /// Mark + "NotarioPH" wordmark + the subordinate "BY QLEGAL" attribution line —
  /// the guide's primary horizontal lockup.
  full,

  /// The mark alone.
  markOnly,
}
