import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/theme/app_tokens.dart';

/// The decorative motifs scattered behind the onboarding flow (DES-11).
///
/// Each is a solid single-colour shape tinted by [QPageBackdrop] from the theme, so the
/// files carry no colour decision and a palette change reaches them without an edit.
///
/// **Ornament, not iconography.** These are never the thing a user is asked to read —
/// [QIcons] is where a glyph goes when it has to mean something. The distinction matters
/// because these are drawn below the contrast floor on purpose: at the opacity the
/// backdrop uses, anything load-bearing would be unreadable.
enum QBackdropMotif {
  certificate('motif-certificate.svg', aspectRatio: 64 / 80),
  scales('motif-scales.svg', aspectRatio: 80 / 72),
  shieldCheck('motif-shield-check.svg', aspectRatio: 64 / 74),
  idCard('motif-id-card.svg', aspectRatio: 80 / 56),
  envelope('motif-envelope.svg', aspectRatio: 80 / 58);

  const QBackdropMotif(this.fileName, {required this.aspectRatio});

  final String fileName;

  /// The file's own proportions, so callers size by height and let width follow rather
  /// than guessing a box and distorting the shape inside it.
  final double aspectRatio;

  String get assetPath => 'assets/brand/motifs/$fileName';

  /// Every motif, for the test that asserts each is bundled and parses.
  static List<QBackdropMotif> get all => QBackdropMotif.values;
}

/// Where a motif sits on the page, as a fraction of the backdrop's own box.
///
/// Fractional rather than absolute so the arrangement survives every screen size: a motif
/// pinned at 72 pt from the top lands in a different place on a phone and a tablet, and
/// the composition the mockups describe is a proportional one.
@immutable
class QMotifPlacement {
  const QMotifPlacement({
    required this.motif,
    required this.alignment,
    required this.heightFactor,
  }) : assert(
         heightFactor > 0 && heightFactor <= 1,
         'A motif is sized as a fraction of the backdrop height.',
       );

  final QBackdropMotif motif;

  /// Where the motif's centre sits, in the same -1..1 space `Alignment` uses.
  ///
  /// **Values beyond ±1 are intentional and common here.** A motif aligned exactly at
  /// -1.0 sits fully inside the page, which puts it directly behind the reading column;
  /// past the edge it is cropped by the screen and reads as ornament the layout runs over
  /// rather than as a shape competing with the words.
  final Alignment alignment;

  /// The motif's height, as a fraction of the backdrop's height.
  final double heightFactor;
}

/// The onboarding flow's decorative page backdrop (DES-11, DES-21).
///
/// Draws the wave bands, then any [motifs] on top of them, then [child] on top of both.
///
/// **Entirely decorative, and declared so once here.** Every layer is wrapped in a single
/// [ExcludeSemantics], so no part of the ornament can reach the accessibility tree — a
/// screen-reader user hears the screen's content and nothing about its wallpaper (SF-30,
/// DES-11). That is also why no call site passes a semantics classification: there is
/// nothing here to classify.
///
/// **Ignores pointers.** The backdrop covers the full screen and sits under the content,
/// so without [IgnorePointer] it would swallow taps meant for whatever is drawn above it.
class QPageBackdrop extends StatelessWidget {
  const QPageBackdrop({
    super.key,
    required this.child,
    this.motifs = const <QMotifPlacement>[],
  });

  final Widget child;

  /// The ornament for this particular screen. Empty draws the waves alone.
  final List<QMotifPlacement> motifs;

  /// How strongly the wave bands read against the **light** page.
  ///
  /// The SVG is authored at its intended weight, so this stays at full strength; it exists
  /// as a named constant rather than a bare `1.0` so the intent is legible next to
  /// [_motifOpacity], which is very much not full strength.
  static const double _waveOpacity = 1;

  /// The same bands on the **dark** page (`WN-008`'s warning, made real).
  ///
  /// `onboarding-waves.svg` is authored in fixed near-white lavenders (`#EFE9F7` to
  /// `#F6F2FC`), chosen as a contrast budget *against the light lavender page*. Dark mode
  /// flips the page and the text but cannot flip a baked-in asset, so at full strength the
  /// shapes stayed near-white: opaque blobs over the headline, and a pale band under the
  /// reassurance footer where `onSurfaceMuted` #CDBEDB then measured **1.59:1**.
  ///
  /// Fading rather than recolouring, because these shapes convey nothing — the same reason
  /// [_motifOpacity] sits far below any contrast floor. Composited over
  /// `AppDarkColors.surface` #2C0D46, the lightest tint costs the *weaker* of the two dark
  /// foregrounds this much:
  ///
  ///     alpha   page      onSurfaceMuted   onSurface
  ///     0.10    #402458     7.44:1          11.72:1
  ///     0.20    #543B6A     5.42:1           8.54:1
  ///     0.255   --          4.50:1          --          <- the floor
  ///     1.00    #F6F2FC     1.59:1           1.01:1      <- what shipped
  ///
  /// 0.10 keeps the composition legible as texture with 2.6x headroom to that cliff.
  /// **Light mode is untouched**, so the tint ratios the asset header pins still hold.
  static const double _waveOpacityDark = 0.10;

  /// How strongly a motif reads against the page.
  ///
  /// **Deliberately far below any contrast floor.** SF-06's thresholds apply to elements
  /// that convey something; these convey nothing, and a motif drawn dark enough to be
  /// legible would compete with the text sitting on top of it. The mockups show them as
  /// barely-there shapes, and that is what this reproduces.
  static const double _motifOpacity = 0.035;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return Stack(
      children: <Widget>[
        Positioned.fill(
          child: IgnorePointer(
            child: ExcludeSemantics(
              child: Stack(
                fit: StackFit.expand,
                children: <Widget>[
                  Opacity(
                    opacity: theme.brightness == Brightness.dark
                        ? _waveOpacityDark
                        : _waveOpacity,
                    child: SvgPicture.asset(
                      BrandAssets.onboardingWaves,
                      // Cover, so the bands keep their shape on a tall or a short screen
                      // instead of being squashed to fit one.
                      fit: BoxFit.cover,
                      alignment: Alignment.bottomCenter,
                    ),
                  ),
                  for (final QMotifPlacement placement in motifs)
                    _Motif(
                      placement: placement,
                      color: theme.colorScheme.primary,
                      opacity: _motifOpacity,
                    ),
                ],
              ),
            ),
          ),
        ),
        child,
      ],
    );
  }
}

/// One placed motif, sized from the backdrop's own height.
class _Motif extends StatelessWidget {
  const _Motif({
    required this.placement,
    required this.color,
    required this.opacity,
  });

  final QMotifPlacement placement;
  final Color color;
  final double opacity;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (BuildContext context, BoxConstraints constraints) {
        final double height = constraints.maxHeight * placement.heightFactor;

        return Align(
          alignment: placement.alignment,
          child: SvgPicture.asset(
            placement.motif.assetPath,
            height: height,
            width: height * placement.motif.aspectRatio,
            // Tinted from the theme rather than baked into the file, so one palette change
            // reaches every motif. `srcIn` keeps the shape and replaces its colour; the
            // white details inside a motif are cut-outs in the same pass.
            colorFilter: ColorFilter.mode(
              color.withValues(alpha: opacity),
              BlendMode.srcIn,
            ),
          ),
        );
      },
    );
  }
}

/// The motif arrangements the onboarding screens use.
///
/// Named compositions rather than literals at each call site: the same pairing recurs on
/// several screens, and a name is what keeps them identical when one is adjusted.
abstract final class QBackdropArrangements {
  /// A seal low on the left, a verified shield high on the right — the pairing behind the
  /// how-it-works and identity-intro steps.
  static const List<QMotifPlacement> trustPair = <QMotifPlacement>[
    QMotifPlacement(
      motif: QBackdropMotif.certificate,
      alignment: Alignment(-1.06, -0.04),
      heightFactor: 0.085,
    ),
    QMotifPlacement(
      motif: QBackdropMotif.shieldCheck,
      alignment: Alignment(1.07, 0.1),
      heightFactor: 0.08,
    ),
  ];

  /// A certificate left, the scales right — the pairing behind the name step.
  static const List<QMotifPlacement> documentPair = <QMotifPlacement>[
    QMotifPlacement(
      motif: QBackdropMotif.certificate,
      alignment: Alignment(-1.05, -0.2),
      heightFactor: 0.08,
    ),
    QMotifPlacement(
      motif: QBackdropMotif.scales,
      alignment: Alignment(1.06, -0.14),
      heightFactor: 0.085,
    ),
  ];

  /// Envelopes either side — the pairing behind the email and verification steps.
  static const List<QMotifPlacement> mailPair = <QMotifPlacement>[
    QMotifPlacement(
      motif: QBackdropMotif.envelope,
      alignment: Alignment(-1.05, -0.18),
      heightFactor: 0.07,
    ),
    QMotifPlacement(
      motif: QBackdropMotif.envelope,
      alignment: Alignment(1.05, -0.32),
      heightFactor: 0.06,
    ),
  ];

  /// An ID card left, a verified shield right — the pairing behind the ID capture steps.
  static const List<QMotifPlacement> identityPair = <QMotifPlacement>[
    QMotifPlacement(
      motif: QBackdropMotif.idCard,
      alignment: Alignment(-1.05, -0.24),
      heightFactor: 0.07,
    ),
    QMotifPlacement(
      motif: QBackdropMotif.shieldCheck,
      alignment: Alignment(1.06, -0.12),
      heightFactor: 0.08,
    ),
  ];
}

/// The height a backdrop motif is never drawn below, as a guard for callers computing one.
///
/// Kept beside the arrangements so a future placement that computes its factor from a
/// screen dimension has a floor to clamp to rather than inventing one.
const double kMinMotifHeight = AppSizing.iconLg;
