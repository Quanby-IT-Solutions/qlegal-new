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
  }) : assert(totalSteps > 0, 'A progress bar needs a total.'),
       assert(
         currentStep >= 0 && currentStep <= totalSteps,
         'currentStep must be within 0..totalSteps.',
       ),
       assert(
         stepLabel != '',
         'SF-20/SF-30: the indicator must state the current step and the total, in words, '
         'for the screen reader even when the numbers are not drawn.',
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

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final double fraction = currentStep / totalSteps;

    final Widget bar = ClipRRect(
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

    return Semantics(
      container: true,
      // `value` is what VoiceOver and TalkBack read for a progress indicator; without it
      // the control announces its existence and nothing about its state (SF-30).
      value: stepLabel,
      child: ExcludeSemantics(
        child: Column(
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
}
