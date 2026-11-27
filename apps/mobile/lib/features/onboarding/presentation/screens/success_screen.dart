import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/motion_policy.dart';
import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// How verification ended (FR-ON-10 AC 1, AC 2).
enum OnboardingOutcome {
  /// Approved. The hand-off into the product.
  verified,

  /// A human is looking. ONB-9 routes its needs-review outcome here.
  pendingReview,
}

/// Annex A screen 10 — Success (FR-ON-10, SF-15, AC-F-08).
///
/// **The hand-off into the real product**, and the screen where a generic label costs the
/// most. AC 1 requires the action to be "labelled by intent … **not a generic label**":
/// someone who said at screen 3 that they came to sign a document should be offered
/// "Start signing my document", not "Go to QLegal" — the second makes them find their way
/// back to the thing they already asked for.
///
/// **Annex A draws the generic label.** The criterion contradicts the sheet rather than
/// adding to it, which is a stronger claim than the omissions in `WN-028`, so it is
/// recorded separately as `WN-030`. The generic string is kept and used only when no
/// intent was recorded — which should not happen after ONB-3, and is still better than an
/// empty button.
class SuccessScreen extends StatelessWidget {
  const SuccessScreen({
    super.key,
    required this.outcome,
    required this.onContinue,
    this.intent,
    this.reviewWindow,
    this.onCheckAgain,
    this.isCheckingAgain = false,
    this.onSignOut,
  });

  final OnboardingOutcome outcome;

  /// Called with the destination for [intent], from ONB-3's routing contract.
  final void Function(String destination) onContinue;

  /// Asks for the review's outcome (MQA-2). When set on the pending outcome it replaces the
  /// hand-off: the deployed server lets no one in while a person reviews their ID, so "Go
  /// to NotarioPH" led to a terms step that sent the user back through verification.
  final Future<void> Function()? onCheckAgain;

  /// The check is in flight.
  final bool isCheckingAgain;

  /// The other way off the review screen.
  final VoidCallback? onSignOut;

  /// What the user said they came to do. Read from ONB-3's persistence.
  final OnboardingIntent? intent;

  /// How long a manual review usually takes (AC 2).
  ///
  /// **Client-owned and omitted while unknown.** A waiting time is a service commitment,
  /// not a Developer estimate: guessing "one business day" and being wrong is worse than
  /// saying only that we will notify them, because the guess is what they will hold us to.
  /// See `WN-031`.
  final String? reviewWindow;

  /// The label for [intent] (AC 1).
  static String actionLabelFor(AppL10n l10n, OnboardingIntent? intent) =>
      switch (intent) {
        OnboardingIntent.notarize => l10n.onbSuccessActionNotarize,
        OnboardingIntent.sign => l10n.onbSuccessActionSign,
        OnboardingIntent.invited => l10n.onbSuccessActionInvited,
        OnboardingIntent.explore => l10n.onbSuccessActionExplore,
        null => l10n.onbSuccessAction,
      };

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final bool isPending = outcome == OnboardingOutcome.pendingReview;
    final bool waitsForReview = isPending && onCheckAgain != null;

    return QAnalyticsStep(
      key: Key('success-${outcome.name}-screen'),
      flow: 'onboarding',
      step: isPending ? 'onboarding_pending_review' : 'onboarding_complete',
      index: 10,
      count: 10,
      child: Scaffold(
        body: SafeArea(
          child: Column(
            children: <Widget>[
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.lg,
                  AppSpacing.xl,
                  AppSpacing.lg,
                  0,
                ),
                child: QStepProgressBar(
                  key: const Key('success-progress'),
                  currentStep: 10,
                  totalSteps: 10,
                  stepLabel: l10n.onbStepCompleted,
                  showStepLabel: false,
                ),
              ),
              Expanded(
                child: QFormLayout(
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.xl,
                    AppSpacing.xl,
                    AppSpacing.xl,
                    AppSpacing.xxl,
                  ),
                  secondaryAction: waitsForReview && onSignOut != null
                      ? QButton.tertiary(
                          key: const Key('success-sign-out'),
                          label: l10n.setSignOut,
                          // Always available: signing out is safe mid-check, and a disabled Sign out
                          // repeated the check's "Just a moment" under it (MQA-2, iPhone).
                          onPressed: onSignOut,
                          fullWidth: true,
                          analyticsAction: 'review_sign_out',
                        )
                      : null,
                  primaryAction: waitsForReview
                      ? QButton.primary(
                          key: const Key('success-check-again'),
                          label: l10n.identityReviewCheckAgain,
                          onPressed: onCheckAgain,
                          isLoading: isCheckingAgain,
                          loadingLabel: l10n.shellLoadingLabel,
                          analyticsAction: 'review_check_again',
                        )
                      : QButton.primary(
                          key: const Key('success-primary'),
                          label: actionLabelFor(l10n, intent),
                          onPressed: () => onContinue(
                            IntentDestination.forIntent(
                              intent ?? OnboardingIntent.explore,
                            ),
                          ),
                          icon: Icons.arrow_forward,
                          // The token names the intent, so the funnel can tell whether the
                          // labelled action is the one people actually take.
                          analyticsAction:
                              'finish_onboarding_${intent?.wireName ?? 'unknown'}',
                        ),
                  children: <Widget>[
                    // Announced as one statement: a heading and a subtitle read as two
                    // fragments after a pause, and this is the sentence the user has
                    // been waiting nine screens to hear.
                    Semantics(
                      container: true,
                      liveRegion: true,
                      label: isPending
                          ? '${l10n.onbPendingTitle}. ${l10n.onbPendingBody}'
                          : '${l10n.onbSuccessTitle} ${l10n.onbSuccessSubtitle}',
                      excludeSemantics: true,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        mainAxisSize: MainAxisSize.min,
                        children: <Widget>[
                          Text(
                            key: const Key('success-title'),
                            isPending
                                ? l10n.onbPendingTitle
                                : l10n.onbSuccessTitle,
                            style: theme.textTheme.headlineSmall,
                          ),
                          const SizedBox(height: AppSpacing.sm),
                          Text(
                            isPending
                                ? l10n.onbPendingBody
                                : l10n.onbSuccessSubtitle,
                            style: theme.textTheme.bodyMedium,
                          ),
                          if (isPending && reviewWindow != null) ...<Widget>[
                            const SizedBox(height: AppSpacing.xs),
                            Text(
                              l10n.onbPendingWindow(reviewWindow!),
                              style: theme.textTheme.bodyMedium,
                            ),
                          ],
                        ],
                      ),
                    ),
                    const SizedBox(height: AppSpacing.lg),

                    Center(
                      key: isPending ? const Key('success-last-content') : null,
                      child: _Celebration(
                        child: QIllustration(
                          intent == OnboardingIntent.sign
                              ? QIllustrations.documentSigning
                              : QIllustrations.documentComplete,
                          height: AppSizing.illustrationLg,
                          semantics: const QImageSemantics.decorative(),
                        ),
                      ),
                    ),
                    const SizedBox(height: AppSpacing.lg),

                    if (!isPending)
                      QGuidanceSlot(
                        key: const Key('success-last-content'),
                        message: l10n.onbSuccessNextSteps,
                        tone: QCardTone.tinted,
                      ),
                    const SizedBox(height: AppSpacing.lg),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// The celebration entrance, gated on Reduce Motion (SF-31, DES-29).
///
/// ONB-10's technical note requires the confetti and motion on this screen to honour
/// Reduce Motion. The artwork itself is a Client deliverable (`WN-025`), so this is the
/// container it will arrive into rather than the animation of a drawing that does not
/// exist yet — and it is built now, with the policy already applied, because a celebration
/// added later is exactly the kind of decoration that ships un-gated.
///
/// [MotionKind.decorative]: nothing is lost by its absence. Under Reduce Motion the mascot
/// is simply present on the first frame — no fade at zero duration, no scale, no "reduced"
/// version of a bounce, which is what a vestibular trigger looks like after a nominal fix.
class _Celebration extends StatefulWidget {
  const _Celebration({required this.child});

  final Widget child;

  @override
  State<_Celebration> createState() => _CelebrationState();
}

class _CelebrationState extends State<_Celebration> {
  bool _shown = false;

  @override
  void initState() {
    super.initState();
    // Next frame, so the entrance has somewhere to come from. Guarded on `mounted`: the
    // screen is a hand-off, and a user who taps through in one frame must not be chased
    // by a setState on a disposed widget.
    WidgetsBinding.instance.addPostFrameCallback((Duration _) {
      if (mounted) setState(() => _shown = true);
    });
  }

  @override
  Widget build(BuildContext context) {
    final Duration duration = MotionPolicy.durationFor(context, AppMotion.slow);
    if (duration == Duration.zero) return widget.child;

    return AnimatedScale(
      scale: _shown ? 1 : 0.92,
      duration: duration,
      curve: MotionPolicy.curveFor(context, Curves.easeOutBack),
      child: AnimatedOpacity(
        opacity: _shown ? 1 : 0,
        duration: duration,
        curve: MotionPolicy.curveFor(context, Curves.easeOut),
        child: widget.child,
      ),
    );
  }
}
