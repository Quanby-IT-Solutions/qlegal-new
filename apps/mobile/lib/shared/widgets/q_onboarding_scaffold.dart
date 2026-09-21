import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/brand/page_backdrop.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_back_control.dart';
import 'package:mobile/shared/widgets/q_progress_bar.dart';
import 'package:mobile/shared/widgets/q_trust_footer.dart';

/// The chrome every onboarding step shares (DES-06, DES-11, DES-21, DES-24, SF-20).
///
/// Progress pills, the brand lockup, the decorative backdrop and the reassurance footer
/// are identical on eight of the ten Annex A screens. Built into each screen they were
/// eight chances to drift — a different gutter here, a lockup a few points taller there —
/// and the drift is exactly what makes a flow feel assembled rather than designed. This
/// holds them once.
///
/// **What it deliberately does not own is the body.** Each step's content, its primary
/// action and its validation stay in the screen, because those are the parts that differ
/// and a scaffold that tried to own them would need a parameter per screen.
///
/// **Ordering is fixed, not configurable.** Progress sits above the lockup on every screen
/// that has both: the user's position in the flow is the more urgent of the two, and a
/// lockup that moves between steps reads as a different app. One annex sheet draws them the
/// other way round; the consistent order is the one reproduced here, and the exception is
/// recorded rather than special-cased.
class QOnboardingScaffold extends StatelessWidget {
  const QOnboardingScaffold({
    super.key,
    required this.child,
    this.currentStep,
    this.totalSteps,
    this.stepLabel,
    this.showStepLabel = false,
    this.onBack,
    this.backLabel,
    this.motifs = const <QMotifPlacement>[],
    this.showLockup = true,
    this.lockupAlignment = Alignment.center,
    this.footer = QOnboardingFooter.securityOnly,
    this.bottomBar,
  }) : assert(
         (currentStep == null) == (totalSteps == null),
         'A step needs a total, and a total needs a step.',
       ),
       assert(
         currentStep == null || stepLabel != null,
         'SF-20/SF-30: a drawn indicator must carry the spoken "step N of M" with it.',
       ),
       assert(
         (onBack == null) == (backLabel == null),
         'A back control needs a label, and a label with nothing to press is dead weight.',
       );

  /// The step's own content, below the chrome.
  final Widget child;

  /// Position in the flow. Null on a step that is not part of the counted sequence.
  final int? currentStep;
  final int? totalSteps;

  /// "Step 4 of 10", from the LOC-1 catalogue. Always announced; drawn when
  /// [showStepLabel] is set.
  final String? stepLabel;

  /// Whether the numbers are drawn beside the pills as well as announced (`WN-009`).
  final bool showStepLabel;

  final VoidCallback? onBack;
  final String? backLabel;

  /// The decorative motifs for this step — see [QBackdropArrangements].
  final List<QMotifPlacement> motifs;

  /// Whether the brand lockup is drawn.
  ///
  /// Off on a step that already leads with the lockup in its own body, so it is not drawn
  /// twice on one screen.
  final bool showLockup;

  /// Where the lockup sits. The annex sheets centre it on most steps and range it left on
  /// the capture steps, where the mascot occupies the opposite corner.
  final Alignment lockupAlignment;

  /// How much of the reassurance footer to draw.
  final QOnboardingFooter footer;

  /// Pinned below the content and above the footer — a step's primary action, where the
  /// step wants it fixed rather than scrolling with the body.
  final Widget? bottomBar;

  /// The pill count the onboarding flow's progress bar uses.
  ///
  /// Five for ten steps: see [QStepProgressBar.segmentCount] for why the pills are a scale
  /// rather than one per step.
  static const int segmentCount = 5;

  @override
  Widget build(BuildContext context) {
    final bool hasProgress = currentStep != null;

    return Scaffold(
      body: QPageBackdrop(
        motifs: motifs,
        child: SafeArea(
          child: Column(
            children: <Widget>[
              if (hasProgress)
                Padding(
                  padding: const EdgeInsets.fromLTRB(
                    AppLayout.pageGutter,
                    AppSpacing.md,
                    AppLayout.pageGutter,
                    0,
                  ),
                  child: QStepProgressBar(
                    currentStep: currentStep!,
                    totalSteps: totalSteps!,
                    stepLabel: stepLabel!,
                    showStepLabel: showStepLabel,
                    segmentCount: segmentCount,
                  ),
                ),
              if (onBack != null)
                Align(
                  alignment: Alignment.centerLeft,
                  child: Padding(
                    padding: const EdgeInsets.only(left: AppSpacing.sm),
                    child: QBackControl(label: backLabel!, onPressed: onBack!),
                  ),
                ),
              if (showLockup)
                Padding(
                  // Tighter above than below: the lockup follows either the pills or the
                  // back control, and needs to clear the title beneath it by more than it
                  // needs to clear those.
                  padding: const EdgeInsets.fromLTRB(
                    AppLayout.pageGutter,
                    AppSpacing.sm,
                    AppLayout.pageGutter,
                    AppSpacing.md,
                  ),
                  child: Align(
                    alignment: lockupAlignment,
                    child: const QBrandLockup(
                      height: AppSizing.brandLockupHeight,
                      // Decorative here, unlike on the sign-in screen: by this point in the
                      // flow the user has already been told whose app this is, and every
                      // step repeating it makes the screen reader say the brand name before
                      // the question it is actually asking (DES-11, SF-30).
                      semantics: QImageSemantics.decorative(),
                    ),
                  ),
                ),
              Expanded(child: child),
              ?bottomBar,
              if (footer != QOnboardingFooter.none)
                QTrustFooter(showPersonality: footer == QOnboardingFooter.full),
            ],
          ),
        ),
      ),
    );
  }
}

/// How much of the reassurance footer a step carries.
enum QOnboardingFooter {
  /// Both statements — the security line and the brand personality.
  full,

  /// The security line alone, for a step whose content runs long.
  securityOnly,

  /// No footer, for a step that ends in its own disclosure or a full-bleed control.
  none,
}
