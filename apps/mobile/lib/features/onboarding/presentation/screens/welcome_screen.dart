import 'dart:math' as math;

import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/brand/mascot_slot.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Annex A screen 1 — Welcome (FR-ON-01, SF-17, SEC-10).
///
/// First contact for a user who may be anxious about technology, so the screen does four
/// things and no more: says whose app this is, says what it is for, introduces the guide,
/// and offers **one** primary action (FR-GEN-01, SF-12).
///
/// **No OS permission is requested here (SEC-10).** Nothing on this screen touches the
/// camera, the photo library, notifications or location, and a test asserts that no
/// permission channel is invoked while it is mounted — because the requirement is about
/// what a first launch *does*, not about what its widgets are named.
///
/// **Two things are pending and neither is faked.** Qee's artwork is open item #13, so
/// [QMascotSlot] reserves the space and draws nothing (`WN-025`); and DES-07's clear space
/// is `[TO BE CONFIRMED]`, so the lockup is spaced with ordinary FND-1 tokens rather than
/// an invented brand value.
class WelcomeScreen extends StatelessWidget {
  const WelcomeScreen({
    super.key,
    required this.onGetStarted,
    required this.onSignIn,
    this.showSignIn = true,
  });

  /// The single primary action. ONB-2 is where it leads.
  final VoidCallback onGetStarted;

  /// The subordinate sign-in entry (AC 4). AUTH-1 owns what happens next.
  final VoidCallback onSignIn;

  /// Whether to offer the subordinate sign-in entry (AC 4).
  ///
  /// **Shipped as `true` for everyone.** AC 4 scopes the entry to "a returning user without
  /// a session", but that is not a thing the app can know on a fresh install: the
  /// onboarding flag is a local preference, so a reinstall reads false for someone who has
  /// had an account for a year. The parameter is kept so the *screen* can still be rendered
  /// without the control — a snapshot, a future variant — but the route no longer decides
  /// it from a flag that cannot answer the question (`WN-082`).
  final bool showSignIn;

  /// Where Annex A puts Qee: roughly a third of the sheet, between the tagline and the
  /// guidance card. Reserved now, filled when the pack lands.
  /// How tall Qee stands on screen 1.
  ///
  /// From Annex A: the owl spans 78.8% of the screen's width there. Across all 38 frames
  /// he occupies 58.3% of the frame width and 97.0% of its height, so a character that
  /// wide stands this tall — the slot scales the frame until he fills it and clips the
  /// empty margins either side (`WN-084`).
  static const double mascotHeight = 278;

  /// The lockup's rendered height on this screen.
  ///
  /// A screen-level layout decision rather than an FND-1 token, because it is Annex A
  /// screen 1's proportion and not a value other screens inherit. **Not** DES-07's
  /// minimum reproduction size, which is `[TO BE CONFIRMED]` — this is comfortably above
  /// any plausible minimum, and when the guidelines arrive the constraint lands in
  /// `QBrandLockup` where it can be enforced once.
  static const double lockupHeight = 72;

  /// How tall the white sheet is, in points.
  ///
  /// **Points, not a fraction of the screen.** What the sheet has to accommodate is its
  /// pinned action, and that is a constant: `QFormLayout` stops pinning once the action
  /// needs more than 60% of the viewport, which puts a hard floor near 293pt whatever the
  /// screen height. A fraction met that floor on a small phone and then oversized the
  /// sheet on a tall one — 371pt of mostly empty space on a 844pt screen.
  static const double sheetHeight = 300;

  /// The most of a short screen the sheet may take, so Qee is never squeezed out entirely.
  static const double sheetMaxFraction = 0.55;

  /// How far the sheet overlaps Qee's feet.
  ///
  /// Annex A tucks them behind the card rather than resting them on its edge. Measured
  /// from the sheet's top rather than expressed as a screen fraction, so the overlap is
  /// the same on every phone instead of drifting with the height.
  static const double mascotOverlap = 40;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final Size screen = MediaQuery.sizeOf(context);
    final double sheet = math.min(
      sheetHeight,
      screen.height * sheetMaxFraction,
    );

    return QAnalyticsStep(
      flow: 'onboarding',
      step: 'welcome',
      index: 1,
      count: 10,
      child: Scaffold(
        // **A backdrop with a sheet over it, not a column of blocks.** Annex A screen 1
        // stands Qee large and centred on the page and lays the white card over his feet;
        // stacking them is what makes that overlap possible at all, and what lets him be
        // drawn at the size the design draws him rather than at whatever a column has
        // left over.
        body: Stack(
          fit: StackFit.expand,
          children: <Widget>[
            // The foliage backdrop, standing Qee on its plinth (DES-11, decorative).
            //
            // Bottom-anchored to the same line as his feet rather than to the screen, so
            // the plinth meets them on every device instead of drifting with the height.
            // First in the stack: everything else is drawn over it.
            Positioned(
              left: 0,
              right: 0,
              bottom: sheet - mascotOverlap,
              child: ExcludeSemantics(
                child: Image.asset(
                  BrandAssets.onboardingBackdrop,
                  fit: BoxFit.fitWidth,
                  excludeFromSemantics: true,
                ),
              ),
            ),

            SafeArea(
              bottom: false,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  const SizedBox(height: AppSpacing.xl),
                  // DES-06: the supplied lockup, unrecoloured. Informative rather than
                  // decorative — on first launch this is how the user learns whose app
                  // they have opened, which is information and not ornament (DES-11).
                  QBrandLockup(
                    height: lockupHeight,
                    semantics: QImageSemantics.informative(l10n.appTitle),
                  ),
                  const SizedBox(height: AppSpacing.md),
                  Padding(
                    padding: AppLayout.pagePadding,
                    child: Text(
                      l10n.appTagline,
                      style: theme.textTheme.titleMedium?.copyWith(
                        color: theme.colorScheme.primary,
                      ),
                      textAlign: TextAlign.center,
                    ),
                  ),
                ],
              ),
            ),

            // Qee, at the size Annex A draws him, standing on the sheet's top edge with
            // his feet tucked behind it. Positioned against the sheet rather than placed
            // in the column, so a long tagline at 200% cannot squeeze him and the overlap
            // holds on every screen.
            Positioned(
              left: 0,
              right: 0,
              top: screen.height - sheet + mascotOverlap - mascotHeight,
              child: const Center(
                child: QMascotSlot(
                  pose: QeePose.waving,
                  height: mascotHeight,
                  semantics: QImageSemantics.decorative(),
                ),
              ),
            ),

            Align(
              alignment: Alignment.bottomCenter,
              child: SizedBox(
                height: sheet,
                width: double.infinity,
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    // `colorScheme.surface` is the **page** — lavender. White is
                    // `surfaceContainerLowest`, which is what `QCard` paints for
                    // `QCardTone.surface`; using `surface` here painted lavender on
                    // lavender and the sheet simply vanished.
                    color: theme.colorScheme.surfaceContainerLowest,
                    borderRadius: const BorderRadius.vertical(
                      top: Radius.circular(AppRadius.xl),
                    ),
                    // Lifted off the page the same way every other card is, so the sheet
                    // reads as sitting over Qee rather than as a change of background.
                    boxShadow: AppShadow.card(theme.colorScheme.shadow),
                  ),
                  // The sheet keeps `QFormLayout`, so the primary action stays pinned and
                  // still clears FND-4's floating support affordance — the guarantee
                  // ONB1-T11 asserts. Its content scrolls **inside** the sheet, which is
                  // what keeps 200% text on screen instead of pushing the button off it.
                  child: QFormLayout(
                    primaryAction: QButton.primary(
                      label: l10n.onbWelcomeAction,
                      onPressed: onGetStarted,
                      icon: Icons.arrow_forward,
                      analyticsAction: 'start_onboarding',
                    ),
                    secondaryAction: showSignIn
                        // AC 4: subordinate in *weight*, full size in *target*. SF-10 does
                        // not shrink for secondary actions, and a returning user who
                        // cannot hit the sign-in link is one who makes a second account.
                        ? Semantics(
                            container: true,
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: <Widget>[
                                Text(
                                  l10n.onbWelcomeSignInPrompt,
                                  style: theme.textTheme.bodySmall,
                                  textAlign: TextAlign.center,
                                ),
                                QButton.tertiary(
                                  label: l10n.onbWelcomeSignInAction,
                                  onPressed: onSignIn,
                                  fullWidth: true,
                                  analyticsAction: 'sign_in_from_welcome',
                                ),
                              ],
                            ),
                          )
                        : null,
                    children: <Widget>[
                      Text(
                        l10n.onbWelcomeGreeting,
                        style: theme.textTheme.headlineSmall,
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      Text(
                        l10n.onbWelcomeIntro,
                        style: theme.textTheme.bodyLarge,
                      ),
                      const SizedBox(height: AppSpacing.md),
                      QStepProgressBar(
                        currentStep: 1,
                        totalSteps: 10,
                        stepLabel: l10n.onbStepWelcome,
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
