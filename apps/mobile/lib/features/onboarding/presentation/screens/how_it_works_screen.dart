import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/mascot_slot.dart';
import 'package:mobile/core/brand/page_backdrop.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Annex A screen 2 — How it works (FR-ON-02, SF-15, SF-18, SF-20, SF-21).
///
/// An expectation-setting screen, and the ticket's framing is the design: the user should
/// know "what I am agreeing to start" before they start it. Four steps, one short sentence
/// each, in the order they will happen.
///
/// **Nothing here is interactive except the actions.** The steps are content — ONB-2's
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

  /// The secondary way out, for a user who already has an account.
  ///
  /// Optional because the route decides whether sign-in is reachable from here; a null
  /// callback draws no link rather than a dead one.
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
      child: QOnboardingScaffold(
        currentStep: 2,
        totalSteps: 10,
        // SF-20: position shown graphically here and stated in words by the same
        // component — the label is always announced, whether or not it is drawn.
        stepLabel: l10n.onbStepHowItWorks,
        onBack: onBack,
        backLabel: l10n.commonBack,
        motifs: QBackdropArrangements.trustPair,
        footer: QOnboardingFooter.none,
        child: QFormLayout(
          primaryAction: QButton.primary(
            label: l10n.onbContinueAction,
            onPressed: onContinue,
            icon: Icons.arrow_forward,
            iconSide: QButtonIconSide.trailing,
            analyticsAction: 'continue_from_how_it_works',
          ),
          secondaryAction: onSignIn == null
              ? null
              : QButton.tertiary(
                  label: l10n.onbWelcomeSignInAction,
                  onPressed: onSignIn!,
                  analyticsAction: 'sign_in_from_how_it_works',
                ),
          children: <Widget>[
            Text(
              l10n.onbHowItWorksTitle,
              style: theme.textTheme.headlineLarge,
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: AppSpacing.sm),
            Text(
              l10n.onbHowItWorksIntro,
              style: theme.textTheme.bodyLarge,
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: AppSpacing.xl),
            QStepList(
              semanticsLabel: l10n.onbHowItWorksStepsLabel,
              items: <QStepListItem>[
                QStepListItem(
                  icon: QIcons.uploadDocument,
                  title: l10n.onbHowStepUploadTitle,
                  detail: l10n.onbHowStepUploadDetail,
                ),
                QStepListItem(
                  icon: QIcons.verifyIdentity,
                  title: l10n.onbHowStepVerifyTitle,
                  detail: l10n.onbHowStepVerifyDetail,
                ),
                QStepListItem(
                  icon: QIcons.meetNotary,
                  title: l10n.onbHowStepNotaryTitle,
                  detail: l10n.onbHowStepNotaryDetail,
                ),
                QStepListItem(
                  icon: QIcons.receiveDocument,
                  title: l10n.onbHowStepReceiveTitle,
                  detail: l10n.onbHowStepReceiveDetail,
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.xl),
            // Qee introduces himself once the user has read what the app will do, rather
            // than before: the bubble characterises the four steps above it, and placed
            // any higher it would be a greeting interrupting an explanation.
            QMascotWithSpeech(
              mascot: const QMascotSlot(
                pose: QeePose.waving,
                height: AppSizing.illustrationMd,
                semantics: QImageSemantics.decorative(),
              ),
              title: l10n.onbHowItWorksQeeTitle,
              message: l10n.onbHowItWorksQeeBody,
            ),
            const SizedBox(height: AppSpacing.lg),
          ],
        ),
      ),
    );
  }
}
