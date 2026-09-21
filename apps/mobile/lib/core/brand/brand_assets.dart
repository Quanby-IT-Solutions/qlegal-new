import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';

/// The Client's brand assets, as shipped (DES-06, DES-07, DES-10).
///
/// **Sourced, not drawn.** DES-06 requires the Quanby Legal logo "MUST be used exactly as
/// supplied, together with the QUANBY LEGAL wordmark", and DES-10 forbids redrawing. These
/// files are copied unmodified from `apps/web/public/` — the Client's own production web
/// app — and downscaled into Flutter's resolution buckets. Downscaling is not redrawing:
/// no pixel is re-authored, no colour is changed, nothing is re-composed.
///
/// **What is still missing is Qee.** The mascot appears in eight distinct poses across
/// Annex A and Annex A-2 and exists nowhere in this repository. DES-10 forbids drawing
/// one, so no stand-in is provided: [QMascotSlot] reserves the space and draws nothing
/// until the pack lands. See `onb-brand-asset-manifest.md`, open item #13 and `WN-025`.
class BrandAssets {
  const BrandAssets._();

  /// The horizontal lockup: mark, "QUANBY SOLUTIONS, INC." and the "QUANBY LEGAL"
  /// wordmark. This is the arrangement Annex A screen 1 uses.
  static const String lockup = 'assets/brand/quanby-legal-lockup.png';

  /// The circular mark alone, for places too narrow for the full lockup.
  static const String mark = 'assets/brand/quanby-legal-mark.png';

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

  /// The foliage backdrop Annex A screen 1 stands Qee on.
  ///
  /// Decorative (DES-11): leaves either side and a plinth under his feet. Supplied as a
  /// 1122 × 1402 PNG and resampled to 900px wide WebP — the source is 1 MB, which alone
  /// would exceed PERF-06's budget for the whole brand pack (`WN-085`).
  static const String onboardingBackdrop =
      'assets/brand/onboarding-backdrop.webp';

  /// The soft wave bands behind the onboarding flow (DES-11, DES-21).
  ///
  /// **Authored here, unlike everything else in this class.** DES-06 and DES-10 govern the
  /// Client's *brand* assets — the lockup and the Qee poses — which are placed exactly as
  /// supplied and never drawn. This is page ornament in the palette's own tints: it carries
  /// no brand geometry, so authoring it is not redrawing one.
  ///
  /// Vector rather than raster because it is drawn edge to edge on every screen size, and a
  /// bitmap wave resampled to a tall device shows its banding where a path does not.
  static const String onboardingWaves = 'assets/brand/onboarding-waves.svg';

  /// The backdrop's intrinsic aspect ratio, from the supplied file (1122 × 1402).
  ///
  /// Kept so the height follows the width rather than being guessed: a backdrop stretched
  /// to a wrong ratio distorts the plinth Qee stands on, and he stops meeting it.
  static const double onboardingBackdropAspectRatio = 1122 / 1402;

  /// The lockup's intrinsic aspect ratio, from the supplied file (821 × 304).
  ///
  /// Named so callers size by height and let width follow. A caller that sets both would
  /// be free to distort the mark, which DES-06 prohibits as surely as recolouring does.
  static const double lockupAspectRatio = 821 / 304;

  /// The mark is square (1024 × 1024).
  static const double markAspectRatio = 1;
}

/// Renders the Quanby Legal lockup (DES-06).
///
/// **There is no tint, opacity or blend parameter, and that is the design.** DES-06 says
/// the mark is used "exactly as supplied … no recolouring or effects". A widget that
/// accepted a colour would make breaking that requirement a matter of passing an argument;
/// this one makes it impossible without editing this file, which is visible in review.
///
/// **DES-07's clear space is not invented here.** Minimum clear space and minimum
/// reproduction size "MUST follow the Brand Guidelines supplied by the Client", and the
/// TOR marks that `[TO BE CONFIRMED]`. So this widget applies **no padding of its own** —
/// the calling screen spaces it with FND-1 tokens, and when the guidelines arrive the
/// clear space becomes a constant in one place rather than a value already scattered
/// across ten screens under an assumed number.
class QBrandLockup extends StatelessWidget {
  const QBrandLockup({
    super.key,
    required this.height,
    required this.semantics,
    this.variant = BrandLockupVariant.full,
  }) : assert(height > 0, 'A lockup with no height is not a lockup.');

  /// The rendered height. Width follows from the supplied file's own proportions.
  final double height;

  /// DES-11 via FND-3: every image is classified, and an unclassified one does not
  /// compile. The lockup is usually informative on a welcome screen — it is how the user
  /// learns whose app this is — and decorative once the app bar already names it.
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
  /// shape is letterboxed rather than silently changing the brand's geometry (DES-06).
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

  /// The supplied lockup, on the background it was drawn for (`WN-138`).
  ///
  /// **Measured, not judged.** Sampling every opaque pixel of the delivered file against
  /// the dark surface `#2C0D46`: half the ink is `rgb(72,0,96)` at **1.15:1** and another
  /// fifth `rgb(72,0,144)` at **1.34:1**. WCAG asks 3:1 of a non-text graphic and 4.5:1 of
  /// text, and "QUANBY LEGAL" is text. On the dark appearance the wordmark all but
  /// disappears.
  ///
  /// The artwork is **not** altered — DES-10 forbids redrawing or recolouring it, and a
  /// dark-appearance lockup is the Client's to supply. What changes is what sits behind it:
  /// the file is placed on the light surface it was drawn against, which is the ordinary
  /// treatment for a logo with no dark variant and touches not one pixel of it.
  ///
  /// Reverts to nothing the day a dark lockup arrives: delete this and pass the variant.
  static Widget _onItsOwnBackground(BuildContext context, Widget image) {
    if (Theme.of(context).brightness != Brightness.dark) return image;
    // **Hugs the artwork.** Both call sites hand this tight constraints — the sign-in
    // column stretches its children and the dashboard header puts it in an `Expanded` —
    // so without this the backing paints a white bar the width of the screen. The
    // alignment is start-relative, which leaves the dashboard header exactly where it was
    // and lets a centred caller centre the whole chip.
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
  /// Mark + "QUANBY SOLUTIONS, INC." + "QUANBY LEGAL" — the Annex A arrangement.
  full,

  /// The circular mark alone.
  markOnly,
}
