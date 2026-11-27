import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';

/// The numbered step indicator the approved onboarding references put in the header
/// (SF-20): a disc per step joined by a rail, the current one filled, and the position
/// stated underneath in words.
///
/// **It counts a phase, not the whole journey, and the label has to say which.** The
/// references group onboarding into short named phases — "getting started", "create your
/// account" — and count within them, which is why screen 2 reads "step 2 of 3" while the
/// analytics funnel records step 2 of 10. Both are true of different things, and the one
/// the user reads is the one that has to be unambiguous: a sighted user has the phase name
/// in the eyebrow above, so [semanticLabel] carries it for everyone else rather than
/// announcing a bare "step 2 of 3" that sounds like the whole journey.
///
/// **Bounded on purpose.** Discs are only legible while there are few of them; a phase
/// long enough to need more than [maxDots] wants a bar, not dots, and the assertion says
/// so rather than silently drawing a row of specks.
class QStepDots extends StatelessWidget {
  const QStepDots({
    super.key,
    required this.currentStep,
    required this.totalSteps,
    required this.label,
    required this.semanticLabel,
  }) : assert(totalSteps > 1, 'A single-step phase has no progress to show.'),
       assert(
         totalSteps <= maxDots,
         'More than $maxDots discs stop being countable at a glance. Use QStepProgressBar.',
       ),
       assert(
         currentStep >= 1 && currentStep <= totalSteps,
         'currentStep must be within 1..totalSteps.',
       ),
       assert(
         label != '' && semanticLabel != '',
         'SF-20: an indicator with no stated value is a decoration, not an indicator.',
       );

  /// The most discs that stay countable at a glance.
  static const int maxDots = 5;

  final int currentStep;
  final int totalSteps;

  /// Drawn under the discs — "STEP 2 OF 3", rendered in capitals by this widget so the
  /// catalogue can hold sentence case.
  final String label;

  /// Spoken in place of everything above, and **naming the phase**: "Step 2 of 3, getting
  /// started". Without the phase this announces a three-screen journey that does not exist.
  final String semanticLabel;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    // The discs hold a digit, so they grow with the OS font scale rather than clipping it
    // (SF-03). Derived from the token, never a second number.
    final double disc = MediaQuery.textScalerOf(
      context,
    ).scale(AppSizing.iconMd);

    // What the discs and their rails need side by side, at the current font scale.
    final double railsAndDiscs =
        totalSteps * disc + (totalSteps - 1) * AppSpacing.md;

    // **Past the guard rail the discs go, however few of them there are.**
    //
    // The width test below was doing this job by accident: four discs were wider than a
    // phone at 3.1x, so they dropped. A flow with three keeps them — and the header grew
    // 78dp, which pushed the request wizard's own actions into the space FND-4 reserves
    // for the help pill (`WN-242`, and the reason `task4_request_integration_geometry`
    // measures it). The rule this widget already states — the graphic half goes first, the
    // stated half stays — should not depend on how many steps a flow happens to have.
    final bool scaleAllowsDiscs =
        MediaQuery.textScalerOf(context).scale(1) <= 3;

    return Semantics(
      label: semanticLabel,
      excludeSemantics: true,
      child: LayoutBuilder(
        builder: (BuildContext context, BoxConstraints constraints) => Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.end,
          children: <Widget>[
            // **The discs are the first thing to go when there is no room.** They grow
            // with the OS font scale so their digits stay legible, and past roughly 300%
            // four of them are wider than a phone. SF-03 asks layouts to reflow rather
            // than shrink text, and the words below say the same thing the discs do — so
            // the graphic half drops and the stated half stays, rather than both being
            // squeezed until neither can be read.
            if (scaleAllowsDiscs && railsAndDiscs <= constraints.maxWidth)
              Row(
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  for (int step = 1; step <= totalSteps; step++) ...<Widget>[
                    if (step > 1)
                      SizedBox(
                        width: AppSpacing.md,
                        child: Divider(
                          height: AppSizing.borderWidth,
                          thickness: AppSizing.borderWidth,
                          color: step <= currentStep
                              ? theme.colorScheme.primary
                              : theme.colorScheme.outlineVariant,
                        ),
                      ),
                    _Dot(
                      step: step,
                      diameter: disc,
                      isCurrent: step == currentStep,
                    ),
                  ],
                ],
              ),
            if (scaleAllowsDiscs && railsAndDiscs <= constraints.maxWidth)
              const SizedBox(height: AppSpacing.xxs),
            // Wraps rather than overflows: at 200% scale, or in the deliberately wide
            // placeholder font a widget test renders in, this label is wider than the
            // discs above it and the header has to bend rather than break.
            Text(
              label.toUpperCase(),
              textAlign: TextAlign.end,
              style: theme.textTheme.labelSmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Dot extends StatelessWidget {
  const _Dot({
    required this.step,
    required this.diameter,
    required this.isCurrent,
  });

  final int step;
  final double diameter;
  final bool isCurrent;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return SizedBox.square(
      dimension: diameter,
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: isCurrent
              ? theme.colorScheme.primary
              : theme.colorScheme.primaryContainer,
          shape: BoxShape.circle,
        ),
        child: Center(
          child: Text(
            '$step',
            style: theme.textTheme.labelMedium?.copyWith(
              color: isCurrent
                  ? theme.colorScheme.onPrimary
                  : theme.colorScheme.onPrimaryContainer,
              fontWeight: FontWeight.w700,
            ),
          ),
        ),
      ),
    );
  }
}
