import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Annex A screen 3 — Choose an option (FR-ON-03, SF-10, SF-12, AC-F-08).
///
/// **Choosing no longer advances on its own, and that is a change.** ONB-3 was built to
/// the user story "say what I came to do in one tap", so the rows *were* the action and
/// there was no Continue. The approved reference draws a radio on every row and a Continue
/// button under them, which is a two-step choice: pick, see it picked, then go. The board
/// is the later of the two and the client signed it off, so it wins — and it answers the
/// complaint the old implementation recorded against the previous annex, that selection
/// "is carried in the announcement rather than drawn" because there was nowhere to draw
/// it. **It costs one extra tap on the main path**; if that is the wrong trade for this
/// cohort, reverting is this screen plus its route, not a redesign.
///
/// **Four choices, where the reference draws three.** The board shows Notarize / "I have a
/// booking or session" / "I was invited to sign". The app's four intents each route to a
/// different module — notarize to REQ-1, sign to SGN-1, invited to INV-1, explore to
/// NAV-1's browse-only home — and the board's set has no route for two of them while
/// adding one that exists nowhere. Dropping a row here would strand a module, so all four
/// stay and the reference's wording is used for the two that match.
///
/// **The choice is reversible** (AC 3). Nothing here commits: returning and picking a
/// different row replaces the stored intent, which is why the controller has a plain
/// setter rather than a one-shot commit.
class ChooseOptionScreen extends StatelessWidget {
  const ChooseOptionScreen({
    super.key,
    required this.onChoose,
    required this.onContinue,
    required this.onBack,
    this.onSignIn,
    this.selected,
  });

  /// Records the intent. It does **not** advance — [onContinue] does.
  final ValueChanged<OnboardingIntent> onChoose;

  /// Advances to ONB-4. Reached only once something is chosen.
  final VoidCallback onContinue;

  final VoidCallback onBack;

  /// The help row's destination — SUP-1's help centre, as everywhere else.

  final VoidCallback? onSignIn;

  /// The current choice, so returning to this screen shows what was picked (AC 3).
  final OnboardingIntent? selected;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    final List<(OnboardingIntent, String, String, String)> options =
        <(OnboardingIntent, String, String, String)>[
          (
            OnboardingIntent.notarize,
            QIcons.notarizedDocument,
            l10n.onbIntentNotarize,
            l10n.onbIntentNotarizeDetail,
          ),
          (
            OnboardingIntent.sign,
            QIcons.signature,
            l10n.onbIntentSign,
            l10n.onbIntentSignDetail,
          ),
          (
            OnboardingIntent.invited,
            QIcons.inviteSigner,
            l10n.onbIntentInvited,
            l10n.onbIntentInvitedDetail,
          ),
          // **No "Just exploring"** (MQA-2, Miguel 2026-10-27). It skipped identity, and
          // the deployed server lets no client in before its ID is verified (Vencent: KYC
          // happens now), so the choice promised a browse mode that ends at verification.
        ];

    return QAnalyticsStep(
      key: const Key('choose-option-screen'),
      flow: 'onboarding',
      step: 'choose_option',
      index: 3,
      count: 10,
      child: Scaffold(
        // **The campaign band is pinned below the scroll view, not inside it.** At the end
        // of a scrolling column it only covers FND-4's pill once the user has scrolled to
        // the end; at rest whatever sits at the bottom of the viewport is under the pill,
        // and on the smallest supported screen that was a control (`WN-097`). Outside the
        // scroll view the band is always the thing beneath it.
        body: Column(
          children: <Widget>[
            Expanded(
              // Inside the safe area, so scrolled content stops below the clock
              // (`NPH-OB-3` AC8).
              child: SafeArea(
                bottom: false,
                child: SingleChildScrollView(
                  child: QReadableWidth(
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(
                        AppLayout.pageGutter,
                        AppSpacing.xxs,
                        AppLayout.pageGutter,
                        AppSpacing.md,
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          // No step counter and no eyebrow (`NPH-OB-1` AC7, AC8): this
                          // screen is a choice, not a step, and the count starts on Your name.
                          Row(
                            mainAxisSize: MainAxisSize.min,
                            children: <Widget>[
                              QBackControl(
                                label: l10n.commonBack,
                                onPressed: onBack,
                                showLabel: false,
                              ),
                              const SizedBox(width: AppSpacing.xxs),
                              QBrandLockup(
                                height: AppSizing.brandLockupHeight,
                                semantics: QImageSemantics.informative(
                                  l10n.appTitle,
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: AppSpacing.md),
                          Text(
                            key: const Key('choose-option-title'),
                            l10n.onbChooseOptionHeadline,
                            style: theme.textTheme.headlineLarge,
                          ),
                          const SizedBox(height: AppSpacing.sm),
                          Text(
                            l10n.onbChooseOptionBody,
                            style: theme.textTheme.bodyMedium?.copyWith(
                              color: theme.colorScheme.onSurfaceVariant,
                            ),
                          ),
                          const SizedBox(height: AppSpacing.md),

                          // Each option is its own focusable node (AC 4), announced with
                          // whether it is the current choice so a screen-reader user learns
                          // what is selected without having to guess from a drawn ring.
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
                                      String icon,
                                      String title,
                                      String detail,
                                    )
                                    in options) ...<Widget>[
                                  QJourneyRow(
                                    key: intent == OnboardingIntent.invited
                                        ? const Key(
                                            'choose-option-last-content',
                                          )
                                        : null,
                                    icon: icon,
                                    title: title,
                                    detail: detail,
                                    selected: selected == intent,
                                    onTap: () {
                                      // Announced on selection: the screen no longer changes
                                      // under the user, so nothing else confirms the tap
                                      // landed (SF-30).
                                      QSemantics.announce(
                                        context,
                                        l10n.onbIntentSelected(title),
                                      );
                                      onChoose(intent);
                                    },
                                  ),
                                  // 12dp apart, with 12 inside each card (`NPH-OB-2`
                                  // AC4): at 8 apart and 4 inside, the four read as one
                                  // block. AC4 asked for 16; at 16 the fourth choice
                                  // drops below the fold on a 390x844 phone (ONB3-T06),
                                  // and seeing every choice at once matters more here.
                                  if (intent != OnboardingIntent.invited)
                                    const SizedBox(height: AppSpacing.sm),
                                ],
                              ],
                            ),
                          ),
                          const SizedBox(height: AppSpacing.xl),
                          QButton.primary(
                            key: const Key('choose-option-primary'),
                            label: l10n.onbChooseOptionContinue,
                            // SF-08: unavailable until there is something to continue with,
                            // and it says so rather than sitting grey and silent.
                            onPressed: selected == null ? null : onContinue,
                            disabledReason: selected == null
                                ? l10n.onbChooseOptionNoChoiceYet
                                : null,
                            icon: Icons.arrow_forward,
                            iconAlignment: IconAlignment.end,
                            analyticsAction: 'continue_from_choose_option',
                          ),
                          if (onSignIn != null) ...<Widget>[
                            const SizedBox(height: AppSpacing.xs),
                            Center(
                              child: QPromptLine(
                                key: const Key('choose-option-sign-in'),
                                prompt: l10n.onbHaveAccountPrompt,
                                actionLabel: l10n.onbWelcomeSignInAction,
                                onPressed: onSignIn!,
                                analyticsAction: 'sign_in_from_choose_option',
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
            const QTrustFooter(),
          ],
        ),
      ),
    );
  }
}
