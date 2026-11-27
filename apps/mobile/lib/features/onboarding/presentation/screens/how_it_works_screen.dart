import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Annex A screen 2 — How it works (FR-ON-02, SF-15, SF-18, SF-20, SF-21).
///
/// An expectation-setting screen, and the ticket's framing is the design: the user should
/// know "what I am agreeing to start" before they start it. Four steps, one short line
/// each, in the order they will happen.
///
/// **Nothing in the step list is interactive, and that is why it draws no chevrons.**
/// ONB-2's technical note keeps the steps "out of the tab/focus order except as readable
/// content", so a switch-control user reaches Continue in one move rather than five. The
/// approved reference draws a forward chevron on each step; here there is nowhere further
/// for one to lead — this screen *is* the explanation — and a chevron that does nothing is
/// a lie told to the user most likely to trust it. [QJourneyRow] ties the two together:
/// no destination, no chevron, no button role.
///
/// **SF-21 — back loses nothing.** There is nothing to lose: this screen collects no
/// input. That is why it can afford to be a plain push, and why the back control is the
/// system one rather than a bespoke guard.
///
/// **Not yet built: the reference's hero decoration.** Its top-right carries a pale
/// Philippines archipelago with a handwritten "Secure Legal Services for a Brighter
/// Philippines" over it. Neither the map nor that script exists as a supplied asset, and
/// the script's face (Allura) is not in the bundle — so the space is left to the page
/// rather than filled with artwork invented here. One image drops into the hero when the
/// Client supplies it.
class HowItWorksScreen extends StatelessWidget {
  const HowItWorksScreen({
    super.key,
    required this.onBack,
    this.onContinue,
    this.onSignIn,
    this.isRefresher = false,
  }) : assert(
         isRefresher || onContinue != null,
         'ONB-2 is a step in a flow and must offer the way forward.',
       );

  /// The way on through onboarding. Null in [isRefresher] mode, where there is no flow to
  /// continue — the reader already has an account.
  final VoidCallback? onContinue;

  final VoidCallback onBack;

  /// The help row's destination — SUP-1's help centre, as everywhere else.

  final VoidCallback? onSignIn;

  /// Opened from Help as "How NotarioPH works" (SUP-1, FR-SUP-05).
  ///
  /// **The same screen, a different context.** SUP-1's row shows ONB-2's approved copy
  /// rather than a second version of it — but the reader signed in months ago, so the
  /// onboarding call to action is not drawn, and the view is counted against the help flow
  /// instead of reporting an onboarding step 2 from somebody who finished long ago.
  ///
  /// It is also why Help renders this screen where it stands instead of navigating to
  /// `/onboarding/how-it-works`: that path is an Annex A screen, and `RouteRules` sends a
  /// signed-in user who lands on one straight to Home — so the row appeared to bounce back
  /// to the home screen (reported from a device).
  final bool isRefresher;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: isRefresher ? 'help' : 'onboarding',
      step: 'how_it_works',
      index: isRefresher ? 1 : 2,
      count: isRefresher ? 1 : 10,
      child: Scaffold(
        // **The campaign band is pinned below the scroll view, not inside it.** At the end
        // of a scrolling column it only covers FND-4's pill once the user has scrolled to
        // the end; at rest whatever sits at the bottom of the viewport is under the pill,
        // and on the smallest supported screen that was a control (`WN-097`). Outside the
        // scroll view the band is always the thing beneath it.
        body: Column(
          children: <Widget>[
            Expanded(
              // **The scroll view sits inside the safe area** (`NPH-OB-3` AC8). With the
              // inset as padding inside it, scrolled content slid under the clock.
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
                          // **No step counter here** (`NPH-OB-1` AC7, Miguel 2026-09-25).
                          // This screen asks nothing of the user, so it is not a step; the
                          // count starts at "Step 1 of 4" on Your name and never restarts.
                          Row(
                            mainAxisSize: MainAxisSize.min,
                            children: <Widget>[
                              // Arrow only, as the references draw it. The label is still
                              // announced: `showLabel` governs the ink, not the semantics.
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
                          // The letter-spaced eyebrow belongs to Welcome alone
                          // (`NPH-OB-1` AC8): repeated on every screen it stopped reading
                          // as a headline and started reading as noise.
                          QWordSafeText(
                            key: const Key('how-it-works-title'),
                            l10n.onbHowItWorksHeadline,
                            // A step below screen 1's display setting, because this headline
                            // is four words longer. At 40 pt it broke across three lines and
                            // the reference sets it in two.
                            style: theme.textTheme.headlineLarge,
                          ),
                          const SizedBox(height: AppSpacing.sm),
                          Text(
                            l10n.onbHowItWorksBody,
                            style: theme.textTheme.bodyMedium?.copyWith(
                              color: theme.colorScheme.onSurfaceVariant,
                            ),
                          ),
                          const SizedBox(height: AppSpacing.xl),
                          _Steps(key: const Key('how-it-works-last-content')),
                          const SizedBox(height: AppSpacing.xl),
                          // Drawn only where there is a flow to continue. From Help the
                          // reader has an account already, and "Continue" would walk them
                          // into onboarding's intent chooser.
                          if (onContinue case final VoidCallback continueOn)
                            QButton.primary(
                              key: const Key('how-it-works-primary'),
                              label: l10n.onbHowItWorksContinue,
                              onPressed: continueOn,
                              icon: Icons.arrow_forward,
                              iconAlignment: IconAlignment.end,
                              analyticsAction: 'continue_from_how_it_works',
                            ),
                          if (onSignIn != null) ...<Widget>[
                            const SizedBox(height: AppSpacing.xs),
                            // The big Sign in button lives on Welcome alone (`NPH-OB-1`
                            // AC6); here it is one quiet line under the one main action.
                            Center(
                              child: QPromptLine(
                                key: const Key('how-it-works-sign-in'),
                                prompt: l10n.onbHaveAccountPrompt,
                                actionLabel: l10n.onbWelcomeSignInAction,
                                onPressed: onSignIn!,
                                analyticsAction: 'sign_in_from_how_it_works',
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

/// The four steps, in the order they happen.
///
/// One semantic container so a screen reader hears them as a list of four rather than as
/// four loose sentences, and [QJourneyRow] makes each one a single node inside it.
class _Steps extends StatelessWidget {
  const _Steps({super.key});

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;

    final List<(String, String, String)> steps = <(String, String, String)>[
      (QIcons.file, l10n.onbStepUploadTitle, l10n.onbHowStepUploadLine),
      (QIcons.idCard, l10n.onbStepVerifyTitle, l10n.onbHowStepVerifyLine),
      (QIcons.videoSession, l10n.onbStepNotaryTitle, l10n.onbHowStepNotaryLine),
      (
        QIcons.notarizedDocument,
        l10n.onbStepReceiveTitle,
        l10n.onbHowStepReceiveLine,
      ),
    ];

    return Semantics(
      container: true,
      label: l10n.onbHowItWorksStepsLabel,
      explicitChildNodes: true,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          for (int i = 0; i < steps.length; i++) ...<Widget>[
            if (i > 0) const SizedBox(height: AppSpacing.md),
            // **One marker per row: the icon** (`NPH-OB-1` AC5). A number disc beside an
            // icon tile was two symbols saying one thing; the order already says which
            // step comes first, and the list is announced as the four steps.
            QJourneyRow(
              icon: steps[i].$1,
              title: steps[i].$2,
              detail: steps[i].$3,
            ),
          ],
        ],
      ),
    );
  }
}
