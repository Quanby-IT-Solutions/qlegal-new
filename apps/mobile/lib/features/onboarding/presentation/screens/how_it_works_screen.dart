import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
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
    required this.onContinue,
    required this.onBack,
    this.onSignIn,
  });

  final VoidCallback onContinue;
  final VoidCallback onBack;

  /// The help row's destination — SUP-1's help centre, as everywhere else.

  final VoidCallback? onSignIn;

  /// How many screens the getting-started phase is, and where this one sits in it.
  ///
  /// **Three, not ten.** The references count within short named phases rather than across
  /// the whole flow, and this is the second of Welcome → How it works → Choose an option.
  /// The funnel still records step 2 of 10 below: they are two true statements about
  /// different things, and only the spoken label has to disambiguate them for a user who
  /// cannot see the eyebrow naming the phase.
  static const int phaseStep = 2;
  static const int phaseLength = 3;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final QTypography typography = theme.extension<QTypography>()!;
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'onboarding',
      step: 'how_it_works',
      index: 2,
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
              child: SingleChildScrollView(
                child: QReadableWidth(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: <Widget>[
                      Padding(
                        padding: EdgeInsets.fromLTRB(
                          AppLayout.pageGutter,
                          MediaQuery.paddingOf(context).top + AppSpacing.xxs,
                          AppLayout.pageGutter,
                          0,
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            // **A `Wrap`, not a `Row`.** Identity on the left and position on
                            // the right is the reference's header, and it fits at every size
                            // this app ships at — but not at 200% font scale, where the
                            // indicator's label alone is wider than the two together. Wrapping
                            // puts the indicator on its own line instead of overflowing, which
                            // is the difference between a header that bends and one that breaks.
                            // **The row has to be told to fill the width.** A `Wrap` inside a
                            // start-aligned `Column` gets loose constraints and shrinks to its
                            // children, so `spaceBetween` had no free space to distribute: the
                            // lockup and the indicator ended up touching, with the gap they
                            // should have been holding left over on the right instead.
                            SizedBox(
                              width: double.infinity,
                              child: Wrap(
                                alignment: WrapAlignment.spaceBetween,
                                crossAxisAlignment: WrapCrossAlignment.center,
                                runSpacing: AppSpacing.xs,
                                children: <Widget>[
                                  Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: <Widget>[
                                      // Arrow only, as the references draw it. The label is still
                                      // announced — `showLabel` governs the ink, not the
                                      // semantics.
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
                                  QStepDots(
                                    currentStep: phaseStep,
                                    totalSteps: phaseLength,
                                    label: l10n.onbHowItWorksPhase(
                                      phaseStep,
                                      phaseLength,
                                    ),
                                    semanticLabel: l10n
                                        .onbHowItWorksPhaseSpoken(
                                          phaseStep,
                                          phaseLength,
                                        ),
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(height: AppSpacing.md),
                            Text(
                              l10n.campaignAnywhereInPh.toUpperCase(),
                              style: typography.eyebrow.copyWith(
                                color: theme.colorScheme.primary,
                              ),
                            ),
                            const SizedBox(height: AppSpacing.xxs),
                            Text(
                              key: const Key('how-it-works-title'),
                              l10n.onbHowItWorksHeadline,
                              // A step below screen 1's display setting, because this headline
                              // is four words longer. At 40 pt it broke across three lines and
                              // the reference sets it in two — matching the block the reference
                              // draws matters more here than matching its point size.
                              style: theme.textTheme.headlineLarge,
                            ),
                            const SizedBox(height: AppSpacing.sm),
                            Text(
                              l10n.onbHowItWorksBody,
                              style: theme.textTheme.bodyMedium?.copyWith(
                                color: theme.colorScheme.onSurfaceVariant,
                              ),
                            ),
                            const SizedBox(height: AppSpacing.md),
                            _Steps(key: const Key('how-it-works-last-content')),
                            const SizedBox(height: AppSpacing.md),
                            QButton.primary(
                              key: const Key('how-it-works-primary'),
                              label: l10n.onbHowItWorksContinue,
                              onPressed: onContinue,
                              icon: Icons.arrow_forward,
                              iconAlignment: IconAlignment.end,
                              analyticsAction: 'continue_from_how_it_works',
                            ),
                            if (onSignIn != null) ...<Widget>[
                              const SizedBox(height: AppSpacing.xs),
                              DecoratedBox(
                                decoration: BoxDecoration(
                                  color: theme.colorScheme.primaryContainer,
                                  borderRadius: AppRadius.controlAll,
                                ),
                                child: QButton.tertiary(
                                  label: l10n.onbWelcomeSignInAction,
                                  onPressed: onSignIn,
                                  fullWidth: true,
                                  analyticsAction: 'sign_in_from_how_it_works',
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            const QCampaignFooter(),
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
            if (i > 0) const SizedBox(height: AppSpacing.xs),
            QJourneyRow(
              icon: steps[i].$1,
              number: i + 1,
              title: steps[i].$2,
              detail: steps[i].$3,
            ),
          ],
        ],
      ),
    );
  }
}
