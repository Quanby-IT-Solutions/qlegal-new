import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';

/// The gradient step-progress indicator (DES-15, DES-24).
///
/// DES-24 fixes the treatment — "the approved gradient progress-bar treatment … on every
/// onboarding step and every multi-step in-app flow" — and DES-15 fixes the gradient's
/// direction, stops and colours, which live in [AppGradients.brand].
///
/// **Design-versus-accessibility conflict, raised as `WN-009`.** SF-20 and FR-GEN-02 both
/// require every step to "display a visible progress indicator showing the current step
/// **and the total**". Annex A screens 2–9 show the bar alone, with no "Step 2 of 10"
/// anywhere on the screen. A bar communicates progress by length only, which is exactly
/// what SF-07 (nothing by colour or shape alone) and SF-20 (show the numbers) each
/// address. DES-04 forbids resolving that unilaterally, so this component does both and
/// lets the answer switch a flag: [stepLabel] renders the numbers by default, and
/// `showStepLabel: false` reproduces the annex exactly if the Client directs it.
///
/// The RTM row for SF-20 is **not** claimed here — it sits with ONB-2 pending `WN-003`.
/// FND-1 owns the component treatment (DES-24); the screens own the obligation to use it.
class QStepProgressBar extends StatelessWidget {
  const QStepProgressBar({
    super.key,
    required this.currentStep,
    required this.totalSteps,
    required this.stepLabel,
    this.showStepLabel = true,
    this.segmentCount,
  }) : assert(totalSteps > 0, 'A progress bar needs a total.'),
       assert(
         currentStep >= 0 && currentStep <= totalSteps,
         'currentStep must be within 0..totalSteps.',
       ),
       assert(
         stepLabel != '',
         'SF-20/SF-30: the indicator must state the current step and the total, in words, '
         'for the screen reader even when the numbers are not drawn.',
       ),
       assert(
         segmentCount == null || segmentCount > 0,
         'A segmented bar needs at least one segment.',
       );

  /// 1-based step the user is on.
  final int currentStep;

  final int totalSteps;

  /// "Step 2 of 10", supplied from the LOC-1 catalogue.
  ///
  /// Always announced to the screen reader; drawn on screen when [showStepLabel] is
  /// true. A progress bar with no accessible value is a decoration, not an indicator.
  final String stepLabel;

  /// Whether the numbers are drawn as well as announced. See the class note on `WN-009`.
  final bool showStepLabel;

  /// Draw the bar as this many discrete pills rather than one continuous fill.
  ///
  /// **Why the count is separate from [totalSteps].** The onboarding flow is ten steps
  /// long and the approved treatment shows five pills, because ten pills on a phone are
  /// thinner than the gaps between them and read as a dotted line rather than as progress.
  /// So the pills are a *scale*, not a one-to-one map: [currentStep] of [totalSteps] is
  /// projected onto them. The spoken value is unaffected — it always states the real step
  /// and the real total, which is what SF-20 asks for.
  ///
  /// Null keeps the continuous fill, which is what the in-app multi-step flows use.
  final int? segmentCount;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final double fraction = currentStep / totalSteps;

    final Widget bar = segmentCount != null
        ? _SegmentedBar(
            segmentCount: segmentCount!,
            fraction: fraction,
            trackColor: theme.colorScheme.surfaceContainerHigh,
          )
        : _continuousBar(theme, fraction);

    return Semantics(
      container: true,
      // `value` is what VoiceOver and TalkBack read for a progress indicator; without it
      // the control announces its existence and nothing about its state (SF-30).
      value: stepLabel,
      child: ExcludeSemantics(
        child: segmentCount != null
            ? _segmented(context, theme, bar)
            : Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  bar,
                  if (showStepLabel) ...<Widget>[
                    const SizedBox(height: AppSpacing.xs),
                    Text(
                      stepLabel,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                ],
              ),
      ),
    );
  }

  /// The segmented treatment: pills, and the numbers beside or beneath them.
  ///
  /// **Why this reflows rather than letting the label wrap.** The annex sheets set the
  /// count on the same line as the pills, so that is the resting layout. But a `Row`
  /// gives flex children the space *after* the inflexible ones, and making the label
  /// flexible too simply splits the row in half — which wrapped "Step 8 of 10" onto three
  /// lines at ordinary text size, beside a bar squeezed to half its width. Leaving the
  /// label inflexible instead overflowed the row at 200% scale in the pseudo-locale.
  ///
  /// Neither is fixable by tuning the flex, because the two failures pull opposite ways.
  /// So the layout changes: side by side while there is room, stacked once there is not —
  /// SF-03's "reflow and scroll rather than shrink text", and the same threshold and
  /// mechanism `QOptionTile` uses for the same reason.
  Widget _segmented(BuildContext context, ThemeData theme, Widget bar) {
    if (!showStepLabel) return bar;

    final Widget label = Text(
      stepLabel,
      style: theme.textTheme.bodySmall?.copyWith(
        color: theme.colorScheme.onSurfaceVariant,
      ),
    );

    final bool stacked =
        MediaQuery.textScalerOf(context).scale(1) > _reflowTextScale;

    return stacked
        ? Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              bar,
              const SizedBox(height: AppSpacing.xs),
              label,
            ],
          )
        : Row(
            children: <Widget>[
              Expanded(child: bar),
              const SizedBox(width: AppSpacing.sm),
              label,
            ],
          );
  }

  /// The scale past which the count moves below the pills instead of beside them.
  ///
  /// 1.3 rather than 1.5, matching `QOptionTile`: the failure is a function of label
  /// length as well as scale, and the pseudo-locale's +40% expansion reaches the overflow
  /// before the scale alone would.
  static const double _reflowTextScale = 1.3;

  /// The original continuous fill, unchanged.
  Widget _continuousBar(ThemeData theme, double fraction) {
    return ClipRRect(
      borderRadius: AppRadius.smAll,
      child: SizedBox(
        height: AppSizing.progressBarHeight,
        child: Stack(
          children: <Widget>[
            // The track is a real surface colour rather than a tint of the fill, so the
            // filled and unfilled halves stay distinguishable in a greyscale render
            // (SF-07) as well as in colour.
            Positioned.fill(
              child: ColoredBox(color: theme.colorScheme.surfaceContainerHigh),
            ),
            Positioned.fill(
              child: FractionallySizedBox(
                alignment: Alignment.centerLeft,
                widthFactor: fraction.clamp(0.0, 1.0),
                child: const DecoratedBox(
                  decoration: BoxDecoration(gradient: AppGradients.brand),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// The bar drawn as discrete pills (DES-24).
///
/// **The gradient runs across the whole bar, not across each pill.** Restarting
/// [AppGradients.brand] inside every segment would make each one identical, losing the
/// royal-purple-to-pink progression DES-15 fixes — the completed pills would read as a
/// repeated swatch rather than as a journey. So the gradient is painted once at full
/// width and masked to the completed pills, which is why this is a [ShaderMask] over a
/// second row rather than a gradient per segment.
class _SegmentedBar extends StatelessWidget {
  const _SegmentedBar({
    required this.segmentCount,
    required this.fraction,
    required this.trackColor,
  });

  final int segmentCount;

  /// Progress through the *real* steps, 0..1. Projected onto the pills below.
  final double fraction;

  final Color trackColor;

  /// The gap between two pills.
  static const double _gap = AppSpacing.xxs;

  /// How many pills are lit at [fraction].
  ///
  /// Rounded up, so any progress at all lights the first pill: a user who has completed a
  /// step and sees nothing filled has been told their work did not count. The result is
  /// clamped to at least one for the same reason, and never exceeds [segmentCount].
  int get _filled =>
      (fraction * segmentCount).ceil().clamp(1, segmentCount).toInt();

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: AppSizing.progressBarHeight,
      child: Stack(
        children: <Widget>[
          // The track: every pill, unlit.
          Positioned.fill(
            child: _row(lit: segmentCount, color: trackColor),
          ),
          // The fill: the lit pills alone, punched out of the brand gradient.
          Positioned.fill(
            child: ShaderMask(
              blendMode: BlendMode.srcIn,
              shaderCallback: (Rect bounds) =>
                  AppGradients.brand.createShader(bounds),
              // The colour here is irrelevant — `srcIn` replaces it with the gradient and
              // keeps only the shape. What matters is that the unlit pills are absent
              // rather than transparent-but-present, so the track shows through.
              child: _row(lit: _filled, color: trackColor),
            ),
          ),
        ],
      ),
    );
  }

  /// A row of [segmentCount] pills of which the first [lit] are drawn.
  Widget _row({required int lit, required Color color}) {
    return Row(
      // **Stretch, not the default centre.** A pill is a childless `DecoratedBox`, which
      // takes the *smallest* size its constraints allow — and a Row centring its children
      // hands them a loose cross-axis constraint of 0..height. Every pill therefore
      // resolved to zero height and the whole bar painted nothing at all, while still
      // occupying its 6 points of layout so the gap looked deliberate. Stretch makes the
      // cross-axis constraint tight, which is the only thing that gives a childless box a
      // height to paint.
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        for (int i = 0; i < segmentCount; i++) ...<Widget>[
          if (i > 0) const SizedBox(width: _gap),
          Expanded(
            child: i < lit
                ? DecoratedBox(
                    decoration: BoxDecoration(
                      color: color,
                      borderRadius: AppRadius.smAll,
                    ),
                  )
                : const SizedBox.shrink(),
          ),
        ],
      ],
    );
  }
}
