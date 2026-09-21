import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_icon.dart';

/// One claim in a [QPillarRow].
@immutable
class QPillar {
  const QPillar({required this.icon, required this.label})
    : assert(label != '', 'A pillar with no words is a decoration.');

  /// One of the [QIcons] assets. Decorative by definition (DES-11): the label beneath
  /// says the same thing, so announcing the glyph as well reads every pillar twice.
  final String icon;

  /// The claim itself, from the LOC-1 catalogue.
  final String label;
}

/// A row of short, illustrated claims — the welcome screen's trust pillars.
///
/// **DES-22 permits this, and the distinction is worth stating.** The rule is that layouts
/// are single-column and "multi-column arrangements of **interactive content** are
/// prohibited (SF-12)". Nothing here is interactive: there is no tap target, nothing enters
/// the focus order as a control, and a switch-control user passes the whole group in one
/// move. Three static claims side by side are a paragraph set in columns, not a menu — and
/// stacking them would push the screen's one action below the fold on a small phone, which
/// is the outcome SF-12 exists to prevent.
///
/// **It stops being a row when the text stops fitting.** Past [_reflowTextScale] the
/// pillars stack, because three columns of a long claim at 200% scale is four words per
/// line — SF-03's "reflow and scroll rather than shrink text", and the same threshold
/// `QOptionTile` and `QStepProgressBar` use.
class QPillarRow extends StatelessWidget {
  const QPillarRow({super.key, required this.pillars, this.semanticsLabel})
    : assert(pillars.length > 0, 'An empty pillar row is a gap, not a row.');

  final List<QPillar> pillars;

  /// Announced before the group, so a screen reader introduces three claims rather than
  /// reading three loose fragments.
  final String? semanticsLabel;

  /// The scale past which the pillars stack instead of sitting side by side.
  static const double _reflowTextScale = 1.3;

  @override
  Widget build(BuildContext context) {
    final bool stacked =
        MediaQuery.textScalerOf(context).scale(1) > _reflowTextScale;

    final Widget group = stacked
        ? Column(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              for (int i = 0; i < pillars.length; i++) ...<Widget>[
                if (i > 0) const SizedBox(height: AppSpacing.md),
                _Pillar(pillar: pillars[i], stacked: true),
              ],
            ],
          )
        : IntrinsicHeight(
            // So every divider is the height of the tallest pillar rather than its own
            // column's — without it a two-line claim beside a one-line claim gives two
            // dividers of different lengths, which reads as a mistake.
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                for (int i = 0; i < pillars.length; i++) ...<Widget>[
                  if (i > 0)
                    VerticalDivider(
                      width: AppSpacing.md,
                      thickness: AppSizing.borderWidth,
                      color: Theme.of(context).colorScheme.outlineVariant,
                    ),
                  Expanded(child: _Pillar(pillar: pillars[i], stacked: false)),
                ],
              ],
            ),
          );

    return Semantics(
      container: true,
      label: semanticsLabel,
      explicitChildNodes: true,
      child: group,
    );
  }
}

/// One glyph above (or beside) its claim.
class _Pillar extends StatelessWidget {
  const _Pillar({required this.pillar, required this.stacked});

  final QPillar pillar;

  /// Stacked pillars read as a list, so the glyph sits beside the words rather than above
  /// them — a centred icon over a left-aligned line looks like a heading for it.
  final bool stacked;

  /// The diameter of the tinted disc behind the glyph.
  static const double _discSize = AppSizing.iconLg + AppSpacing.lg;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    final Widget disc = Container(
      height: _discSize,
      width: _discSize,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        // White rather than the lavender `secondaryContainer`: that token is the page
        // colour itself, so a disc painted in it is invisible here. The step-list discs
        // *do* use it, and correctly — they sit inside a white card, where lavender is
        // the contrasting tone. What the disc sits on decides which is which.
        color: theme.colorScheme.surfaceContainerLowest,
        shape: BoxShape.circle,
      ),
      child: QIcon(
        pillar.icon,
        size: AppSizing.iconLg,
        color: theme.colorScheme.primary,
      ),
    );

    final Widget label = Text(
      pillar.label,
      style: theme.textTheme.labelMedium?.copyWith(fontWeight: FontWeight.w700),
      textAlign: stacked ? TextAlign.start : TextAlign.center,
    );

    // The glyph is excluded rather than described: the label is the same statement, and
    // a screen reader that reads both says everything twice (DES-11, SF-30).
    final Widget art = ExcludeSemantics(child: disc);

    return stacked
        ? Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: <Widget>[
              art,
              const SizedBox(width: AppSpacing.md),
              Expanded(child: label),
            ],
          )
        : Column(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              art,
              const SizedBox(height: AppSpacing.xs),
              label,
            ],
          );
  }
}
