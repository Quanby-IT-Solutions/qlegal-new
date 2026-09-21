import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/mascot_slot.dart';
import 'package:mobile/core/brand/page_backdrop.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Annex A screen 3 — Choose an option (FR-ON-03, SF-10, SF-12, AC-F-08).
///
/// **One tap, no menu.** The user story is "say what I came to do in one tap", so the
/// cards *are* the action: there is no Continue button to press afterwards, and choosing
/// advances. That is why the selection is announced (SF-30) — a screen-reader user needs
/// to know the tap registered before the screen changes under them.
///
/// **The choice is reversible** (AC 3). Nothing here commits: returning to this screen and
/// tapping a different card replaces the stored intent, which is why the controller has a
/// plain setter rather than a one-shot commit and why "a change of mind" needs no special
/// handling.
class ChooseOptionScreen extends StatelessWidget {
  const ChooseOptionScreen({
    super.key,
    required this.onChoose,
    required this.onBack,
    this.selected,
    this.onSignIn,
  });

  /// Records the intent and advances. ONB-4 is where it leads; the *destination* the
  /// intent decides is read after Screen 10 (`IntentDestination`).
  final ValueChanged<OnboardingIntent> onChoose;

  final VoidCallback onBack;

  /// The current choice, so returning to this screen shows what was picked (AC 3).
  final OnboardingIntent? selected;

  /// The way out for a user who already has an account. Null draws no link.
  final VoidCallback? onSignIn;

  /// Where Annex A puts Qee on this screen — considering the options, with a question
  /// mark. Reserved and empty until open item #13 (`WN-025`).
  /// The visible band of Qee on this screen.
  ///
  /// Annex A screen 3 crops him at the chest: 73% of the screen wide and 22% of its
  /// height, an aspect of 1.02 that a whole-body render cannot reach. [mascotWidth] scales
  /// him; this is how much of him shows.
  static const double mascotHeight = 185;

  /// How wide he is drawn — 73% of the narrowest supported screen, as Annex A has him.
  static const double mascotWidth = 274;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    // The domain set rather than platform glyphs: these four sit together as a menu, and
    // Material's `description_outlined`, `edit_outlined`, `mail_outline` and `search` are
    // drawn at three different optical weights between them (`WN-136`).
    final List<(OnboardingIntent, String, String)> options =
        <(OnboardingIntent, String, String)>[
          (
            OnboardingIntent.notarize,
            l10n.onbIntentNotarize,
            QIcons.notarizeDocument,
          ),
          (OnboardingIntent.sign, l10n.onbIntentSign, QIcons.signDocument),
          (
            OnboardingIntent.invited,
            l10n.onbIntentInvited,
            QIcons.invitedToSign,
          ),
          (OnboardingIntent.explore, l10n.onbIntentExplore, QIcons.explore),
        ];

    return QAnalyticsStep(
      flow: 'onboarding',
      step: 'choose_option',
      index: 3,
      count: 10,
      child: QOnboardingScaffold(
        currentStep: 3,
        totalSteps: 10,
        stepLabel: l10n.onbStepChooseOption,
        onBack: onBack,
        backLabel: l10n.commonBack,
        motifs: QBackdropArrangements.documentPair,
        footer: QOnboardingFooter.full,
        child: QReadableWidth(
          child: SingleChildScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: AppLayout.pagePadding,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                Text(
                  l10n.onbChooseOptionTitle,
                  style: theme.textTheme.headlineLarge,
                ),
                const SizedBox(height: AppSpacing.sm),
                Text(
                  l10n.onbChooseOptionIntro,
                  style: theme.textTheme.bodyLarge,
                ),
                const SizedBox(height: AppSpacing.lg),
                const Center(
                  child: QMascotSlot(
                    pose: QeePose.thinking,
                    height: mascotHeight,
                    closeUpWidth: mascotWidth,
                    semantics: QImageSemantics.decorative(),
                  ),
                ),
                const SizedBox(height: AppSpacing.lg),

                // Each option is its own focusable node (AC 4). `QOptionTile`
                // carries the SF-10 target size and reflows past 1.3× scale, so
                // nothing here re-solves either.
                Semantics(
                  container: true,
                  label: l10n.onbChooseOptionListLabel,
                  explicitChildNodes: true,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      for (final (
                            OnboardingIntent intent,
                            String label,
                            String icon,
                          )
                          in options) ...<Widget>[
                        QOptionTile(
                          title: label,
                          leadingIcon: QIcon(icon),
                          // Annex A draws a chevron on every row and no selected
                          // state, so selection is carried in the announcement
                          // rather than drawn — the binding design decides what is
                          // on screen, and a screen-reader user still learns which
                          // choice is current on return (AC 3, AC 4).
                          semanticLabel: selected == intent
                              ? l10n.onbIntentSelected(label)
                              : label,
                          trailing: const Icon(Icons.chevron_right),
                          onTap: () {
                            // Announced before the screen changes: a
                            // screen-reader user who taps and hears nothing does
                            // not know whether the tap landed (SF-30).
                            QSemantics.announce(
                              context,
                              l10n.onbIntentSelected(label),
                            );
                            onChoose(intent);
                          },
                        ),
                        const SizedBox(height: AppSizing.minNeighbourSpacing),
                      ],
                    ],
                  ),
                ),
                const SizedBox(height: AppSpacing.xl),
                // The way out for a returning user. Below the four options rather
                // than beside them: this screen's question is "what did you come to
                // do", and an account is the answer to a different one.
                if (onSignIn != null)
                  Column(
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      Text(
                        l10n.onbWelcomeSignInPrompt,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                        textAlign: TextAlign.center,
                      ),
                      QButton.tertiary(
                        label: l10n.onbWelcomeSignInAction,
                        onPressed: onSignIn!,
                        analyticsAction: 'sign_in_from_choose_option',
                      ),
                    ],
                  ),
                const SizedBox(height: AppSpacing.lg),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
