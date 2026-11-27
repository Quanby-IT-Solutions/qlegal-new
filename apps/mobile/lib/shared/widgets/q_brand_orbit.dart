import 'dart:math' as math;

import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_icon.dart';

/// The web hero's orbit: the stacked lockup ringed by the five things this product does.
///
/// **Still, where the web turns.** On the website the chips rotate the full circle every
/// 28 seconds. That reads as alive on a page someone scrolls past; on the screen an app
/// opens to, a permanent animation is a thing that never settles — and it would run behind
/// every cold start, on every device, for as long as the screen is up. The composition is
/// what carries the brand, not the motion, so the chips are placed and left.
///
/// **The chips are labelled, not iconographic.** Five glyphs around a logo say nothing on
/// their own; the web pairs each with a word and so does this. Every label is a catalogue
/// string, and the ring as a whole is one semantic node — a screen reader should hear the
/// product's name once, not five orbiting nouns.
class QBrandOrbit extends StatelessWidget {
  const QBrandOrbit({
    super.key,
    required this.diameter,
    this.compact = false,
    this.turn = 0,
    this.reveal = 1,
  }) : assert(diameter > 0, 'an orbit with no diameter cannot be drawn'),
       assert(reveal >= 0 && reveal <= 1, 'reveal is a fraction');

  /// The outer ring's diameter. The lockup and the inner ring are derived from it, so a
  /// caller sizes the whole composition with one number and cannot distort it.
  final double diameter;

  /// Drops the chips and keeps the rings.
  ///
  /// For the dashboard's hero card, which is landscape and has room for a mark but not for
  /// five labels — the card's own copy already says what the chips would.
  final bool compact;

  /// How far the chips have travelled round the ring, in radians.
  ///
  /// **Zero everywhere the orbit is at rest**, which is everywhere but the launch screen
  /// (`NPH-OB-8`). There the ring turns for a moment and stops, which is the one kind of
  /// motion the note above allows: it settles. The chips only move; they never rotate, so
  /// their words stay upright at every angle.
  final double turn;

  /// How much of the rings and chips is drawn, from 0 (the mark alone) to 1.
  ///
  /// The launch screen starts at 0 so its first frame is the native launch image, mark
  /// for mark, and fades the rest in. The mark itself is never faded.
  final double reveal;

  /// The web's ratio: the inner ring sits at 1.58× the outer radius… inverted here,
  /// because the web measures its rings outward from the logo and this measures inward
  /// from the frame. Same two circles, same proportion between them.
  static const double _innerRingFactor = 1 / 1.58;

  /// The lockup's share of the outer diameter.
  ///
  /// The web sets its mark at 260px inside a 455px ring at phone width — a little over
  /// half. Matched rather than eyeballed: an earlier 0.46 left the mark small and the gap
  /// between the rings doing the talking, which is not the composition.
  static const double _lockupFactor = 0.55;

  /// Past this OS text size the chips come off the ring and wrap beneath it.
  ///
  /// **The words stay; only the arrangement goes.** A chip grows with the text and the
  /// ring it is pinned to does not, so somewhere past 130% five of them are wider than the
  /// circle and the row inside one starts to overflow. The ring is the decoration and the
  /// labels are the content — SF-03's "reflow rather than shrink" points the same way
  /// `QStepDots` does when its discs stop fitting: rearrange, never truncate.
  static const double _chipsLeaveRingAbove = 1.3;

  @override
  Widget build(BuildContext context) {
    final ColorScheme colours = Theme.of(context).colorScheme;
    final AppL10n l10n = context.l10n;
    final bool chipsOnRing =
        !compact &&
        MediaQuery.textScalerOf(context).scale(1) <= _chipsLeaveRingAbove;

    final List<_Chip> chips = _chips(l10n);

    // **Decorative, and the lockup two lines above is why.** The hero already carries a
    // `QBrandLockup` labelled "NotarioPH"; labelling this one too announced the product
    // twice in a row. The chips are live text and read themselves, so the rings and the
    // mark are what is left — and they are decoration.
    final Widget rings = QImageSemantics.decorative().wrap(
      SizedBox.square(
        dimension: diameter,
        child: CustomPaint(
          painter: _Rings(
            colour: colours.outlineVariant,
            innerFactor: _innerRingFactor,
            opacity: reveal,
          ),
          child: Stack(
            alignment: Alignment.center,
            // The chips straddle the ring, so half of each lies outside this box. A
            // `Stack` does not clip a paint-time `Transform`, but saying so here means a
            // later change to how they are placed cannot quietly start cutting them.
            clipBehavior: Clip.none,
            children: <Widget>[
              Image.asset(
                BrandAssets.stackedLockup,
                width: diameter * _lockupFactor,
                height: diameter * _lockupFactor,
                fit: BoxFit.contain,
                excludeFromSemantics: true,
              ),
              if (chipsOnRing)
                for (final (int index, _Chip chip) in chips.indexed)
                  Opacity(
                    opacity: reveal,
                    child: _ChipOnRing(
                      chip: chip,
                      // Five chips, evenly spaced, starting at the top rather than at the
                      // three-o'clock the maths defaults to — the first one reads as a
                      // label on the mark when it sits above it.
                      angle:
                          -math.pi / 2 +
                          turn +
                          index * 2 * math.pi / chips.length,
                      radius: diameter / 2,
                    ),
                  ),
            ],
          ),
        ),
      ),
    );

    if (chipsOnRing || compact) return rings;

    return Column(
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        rings,
        const SizedBox(height: AppSpacing.sm),
        Opacity(
          opacity: reveal,
          child: Wrap(
            alignment: WrapAlignment.center,
            spacing: AppSpacing.xs,
            runSpacing: AppSpacing.xs,
            children: <Widget>[
              for (final _Chip chip in chips) _ChipPill(chip: chip),
            ],
          ),
        ),
      ],
    );
  }

  static List<_Chip> _chips(AppL10n l10n) => <_Chip>[
    _Chip(icon: QIcons.shield, label: l10n.orbitChipCompliant),
    _Chip(icon: QIcons.signature, label: l10n.orbitChipESign),
    _Chip(icon: QIcons.review, label: l10n.orbitChipWorkflows),
    _Chip(icon: QIcons.file, label: l10n.orbitChipRegistry),
    _Chip(icon: QIcons.videoSession, label: l10n.orbitChipSessions),
  ];
}

class _Chip {
  const _Chip({required this.icon, required this.label});

  final String icon;
  final String label;
}

/// One chip, placed on the ring at [angle].
class _ChipOnRing extends StatelessWidget {
  const _ChipOnRing({
    required this.chip,
    required this.angle,
    required this.radius,
  });

  final _Chip chip;
  final double angle;
  final double radius;

  @override
  Widget build(BuildContext context) => Transform.translate(
    offset: Offset(math.cos(angle) * radius, math.sin(angle) * radius),
    child: _ChipPill(chip: chip),
  );
}

/// The chip itself — a pill with an icon and a word.
///
/// One widget for both arrangements: on the ring and wrapped beneath it draw the same
/// thing, so the two cannot drift apart.
class _ChipPill extends StatelessWidget {
  const _ChipPill({required this.chip});

  final _Chip chip;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return DecoratedBox(
      decoration: BoxDecoration(
        color: theme.colorScheme.surfaceContainerLowest,
        borderRadius: AppRadius.pillAll,
        border: Border.all(
          color: theme.colorScheme.outlineVariant,
          width: AppSizing.borderWidth,
        ),
        boxShadow: AppShadow.card(theme.colorScheme.shadow),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.xs,
          vertical: AppSpacing.xxs,
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            QIcon(
              chip.icon,
              size: AppSizing.iconSm,
              color: theme.colorScheme.primary,
            ),
            const SizedBox(width: AppSpacing.xxs),
            Text(chip.label, style: theme.textTheme.labelMedium),
          ],
        ),
      ),
    );
  }
}

class _Rings extends CustomPainter {
  const _Rings({
    required this.colour,
    required this.innerFactor,
    this.opacity = 1,
  });

  final Color colour;
  final double innerFactor;

  /// [QBrandOrbit.reveal], applied to the stroke rather than through an `Opacity` layer,
  /// which would fade the mark the rings are painted behind.
  final double opacity;

  /// The outer ring is the fainter of the two, so the pair reads as depth rather than as
  /// a target.
  static const double _outerAlpha = 0.55;

  @override
  void paint(Canvas canvas, Size size) {
    final Offset centre = size.center(Offset.zero);
    final double outer = size.shortestSide / 2;

    final Paint stroke = Paint()
      ..strokeWidth = AppSizing.borderWidth
      ..style = PaintingStyle.stroke;

    canvas
      ..drawCircle(
        centre,
        outer,
        stroke..color = colour.withValues(alpha: _outerAlpha * opacity),
      )
      ..drawCircle(
        centre,
        outer * innerFactor,
        stroke..color = colour.withValues(alpha: colour.a * opacity),
      );
  }

  @override
  bool shouldRepaint(_Rings old) =>
      old.colour != colour ||
      old.innerFactor != innerFactor ||
      old.opacity != opacity;
}
