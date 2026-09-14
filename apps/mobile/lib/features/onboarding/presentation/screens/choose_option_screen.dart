import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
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
  });

  /// Records the intent and advances. ONB-4 is where it leads; the *destination* the
  /// intent decides is read after Screen 10 (`IntentDestination`).
  final ValueChanged<OnboardingIntent> onChoose;

  final VoidCallback onBack;

  /// The current choice, so returning to this screen shows what was picked (AC 3).
  final OnboardingIntent? selected;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    final List<(OnboardingIntent, String, String)> options =
        <(OnboardingIntent, String, String)>[
          (
            OnboardingIntent.notarize,
            l10n.onbIntentNotarize,
            QIcons.notarizedDocument,
          ),
          (OnboardingIntent.sign, l10n.onbIntentSign, QIcons.signature),
          (
            OnboardingIntent.invited,
            l10n.onbIntentInvited,
            QIcons.inviteSigner,
          ),
          (OnboardingIntent.explore, l10n.onbIntentExplore, QIcons.search),
        ];

    return QAnalyticsStep(
      key: const Key('choose-option-screen'),
      flow: 'onboarding',
      step: 'choose_option',
      index: 3,
      count: 10,
      child: Scaffold(
        body: QReadableWidth(
          child: SafeArea(
            child: Column(
              children: <Widget>[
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
                          currentStep: 3,
                          totalSteps: 10,
                          stepLabel: l10n.onbStepChooseOption,
                          showStepLabel: false,
                        ),
                      ),
                    ],
                  ),
                ),
                Expanded(
                  child: SingleChildScrollView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: AppLayout.pagePadding,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      mainAxisSize: MainAxisSize.min,
                      children: <Widget>[
                        Text(
                          key: const Key('choose-option-title'),
                          l10n.onbChooseOptionTitle,
                          style: theme.textTheme.headlineSmall,
                        ),
                        const SizedBox(height: AppSpacing.sm),
                        Text(
                          l10n.onbChooseOptionIntro,
                          style: theme.textTheme.bodyMedium,
                        ),
                        const SizedBox(height: AppSpacing.xl),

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
                                  key: intent == OnboardingIntent.explore
                                      ? const Key('choose-option-last-content')
                                      : null,
                                  title: label,
                                  compact: true,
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
                                const SizedBox(
                                  height: AppSizing.minNeighbourSpacing,
                                ),
                              ],
                            ],
                          ),
                        ),
                        const SizedBox(height: AppSpacing.lg),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
