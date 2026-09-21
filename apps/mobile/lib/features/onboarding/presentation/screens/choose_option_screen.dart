import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/mascot_slot.dart';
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

    final List<(OnboardingIntent, String, IconData)> options =
        <(OnboardingIntent, String, IconData)>[
          (
            OnboardingIntent.notarize,
            l10n.onbIntentNotarize,
            Icons.description_outlined,
          ),
          (OnboardingIntent.sign, l10n.onbIntentSign, Icons.edit_outlined),
          (OnboardingIntent.invited, l10n.onbIntentInvited, Icons.mail_outline),
          (OnboardingIntent.explore, l10n.onbIntentExplore, Icons.search),
        ];

    return QAnalyticsStep(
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
                    AppSpacing.lg,
                    AppSpacing.md,
                    AppSpacing.lg,
                    0,
                  ),
                  child: QStepProgressBar(
                    currentStep: 3,
                    totalSteps: 10,
                    stepLabel: l10n.onbStepChooseOption,
                    showStepLabel: false,
                  ),
                ),
                Align(
                  alignment: Alignment.centerLeft,
                  child: Padding(
                    padding: const EdgeInsets.only(left: AppSpacing.sm),
                    child: QBackControl(
                      label: l10n.commonBack,
                      onPressed: onBack,
                    ),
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
                          l10n.onbChooseOptionTitle,
                          style: theme.textTheme.headlineSmall,
                        ),
                        const SizedBox(height: AppSpacing.sm),
                        Text(
                          l10n.onbChooseOptionIntro,
                          style: theme.textTheme.bodyMedium,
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
                                    IconData icon,
                                  )
                                  in options) ...<Widget>[
                                QOptionTile(
                                  title: label,
                                  icon: icon,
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
