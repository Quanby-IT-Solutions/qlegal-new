import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Annex A screen 2 — How it works (FR-ON-02, SF-15, SF-18, SF-20, SF-21).
///
/// An expectation-setting screen, and the ticket's framing is the design: the user should
/// know "what I am agreeing to start" before they start it. Four steps, one short sentence
/// each, in the order they will happen.
///
/// **Nothing here is interactive except the action.** The steps are content — ONB-2's
/// technical note keeps them out of the tab order, so a switch-control user reaches
/// "Continue" in one move rather than four. `QStepList` enforces that.
///
/// **SF-21 — back loses nothing.** There is nothing to lose: this screen collects no
/// input. That is why it can afford to be a plain push, and why the back control is the
/// system one rather than a bespoke guard.
class HowItWorksScreen extends StatelessWidget {
  const HowItWorksScreen({
    super.key,
    required this.onContinue,
    required this.onBack,
    this.onSignIn,
  });

  final VoidCallback onContinue;
  final VoidCallback onBack;
  final VoidCallback? onSignIn;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'onboarding',
      step: 'how_it_works',
      index: 2,
      count: 10,
      child: Scaffold(
        body: SafeArea(
          child: Column(
            children: <Widget>[
              // SF-20: position shown graphically here and stated in words by the same
              // component — `stepLabel` is always announced, whether or not it is drawn.
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.sm,
                  AppSpacing.xs,
                  AppSpacing.xl,
                  0,
                ),
                child: Row(
                  children: <Widget>[
                    QBackControl(label: l10n.commonBack, onPressed: onBack),
                    const SizedBox(width: AppSpacing.xs),
                    Expanded(
                      child: QStepProgressBar(
                        currentStep: 2,
                        totalSteps: 10,
                        stepLabel: l10n.onbStepHowItWorks,
                        showStepLabel: false,
                      ),
                    ),
                  ],
                ),
              ),
              Expanded(
                child: QFormLayout(
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.xl,
                    0,
                    AppSpacing.xl,
                    AppSpacing.sm,
                  ),
                  primaryAction: QButton.primary(
                    key: const Key('how-it-works-primary'),
                    label: l10n.onbHowItWorksAction,
                    onPressed: onContinue,
                    icon: Icons.arrow_forward,
                    analyticsAction: 'continue_from_how_it_works',
                  ),
                  secondaryAction: onSignIn == null
                      ? null
                      : QButton.tertiary(
                          label: l10n.onbWelcomeSignInAction,
                          onPressed: onSignIn,
                          fullWidth: true,
                          analyticsAction: 'sign_in_from_how_it_works',
                        ),
                  children: <Widget>[
                    Text(
                      key: const Key('how-it-works-title'),
                      l10n.onbHowItWorksTitle,
                      style: theme.textTheme.headlineSmall,
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    Text(
                      l10n.onbHowItWorksIntro,
                      style: theme.textTheme.bodyMedium,
                    ),
                    const SizedBox(height: AppSpacing.md),
                    QStepList(
                      key: const Key('how-it-works-last-content'),
                      semanticsLabel: l10n.onbHowItWorksStepsLabel,
                      items: <QStepListItem>[
                        QStepListItem(
                          icon: Icons.upload_file,
                          title: l10n.onbHowStepUploadTitle,
                          detail: l10n.onbHowStepUploadDetail,
                        ),
                        QStepListItem(
                          icon: Icons.badge_outlined,
                          title: l10n.onbHowStepVerifyTitle,
                          detail: l10n.onbHowStepVerifyDetail,
                        ),
                        QStepListItem(
                          icon: Icons.groups_outlined,
                          title: l10n.onbHowStepNotaryTitle,
                          detail: l10n.onbHowStepNotaryDetail,
                        ),
                        QStepListItem(
                          icon: Icons.verified_outlined,
                          title: l10n.onbHowStepReceiveTitle,
                          detail: l10n.onbHowStepReceiveDetail,
                        ),
                      ],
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
