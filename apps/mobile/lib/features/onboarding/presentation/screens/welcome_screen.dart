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
  /// From Annex A: the owl spans 78.8% of the screen's width there. The delivered frames
  /// put him at 50.2% of their width and 95.9% of their height, so a character that wide
  /// is this tall — the slot scales the frame until he fills it and clips the empty
  /// margins (`WN-084`).
  static const double mascotHeight = 326;

  /// The lockup's rendered height on this screen.
  ///
  /// A screen-level layout decision rather than an FND-1 token, because it is Annex A
  /// screen 1's proportion and not a value other screens inherit. **Not** DES-07's
  /// minimum reproduction size, which is `[TO BE CONFIRMED]` — this is comfortably above
  /// any plausible minimum, and when the guidelines arrive the constraint lands in
  /// `QBrandLockup` where it can be enforced once.
  static const double lockupHeight = 72;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'onboarding',
      step: 'welcome',
      index: 1,
      count: 10,
      child: Scaffold(
        body: SafeArea(
          child: QFormLayout(
            // The primary action is pinned rather than placed at the end of the content,
            // so at 200% scale it is on screen at every scroll position (SF-13).
            primaryAction: QButton.primary(
              label: l10n.onbWelcomeAction,
              onPressed: onGetStarted,
              icon: Icons.arrow_forward,
              analyticsAction: 'start_onboarding',
            ),
            secondaryAction: showSignIn
                // AC 4: subordinate in *weight*, full size in *target*. SF-10 does not
                // shrink for secondary actions, and a returning user who cannot hit the
                // sign-in link is a returning user who makes a second account.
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
              const SizedBox(height: AppSpacing.xl),

              // DES-06: the supplied lockup, unrecoloured. Informative rather than
              // decorative — on first launch this is how the user learns whose app they
              // have opened, which is information and not ornament (DES-11).
              Center(
                child: QBrandLockup(
                  height: lockupHeight,
                  semantics: QImageSemantics.informative(l10n.appTitle),
                ),
              ),
              const SizedBox(height: AppSpacing.md),

              Text(
                l10n.appTagline,
                style: theme.textTheme.titleMedium?.copyWith(
                  color: theme.colorScheme.primary,
                ),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: AppSpacing.xl),

              // Qee waving. Empty until open item #13 is answered — see WN-025.
              const Center(
                child: QMascotSlot(
                  pose: QeePose.waving,
                  height: mascotHeight,
                  semantics: QImageSemantics.decorative(),
                ),
              ),
              const SizedBox(height: AppSpacing.lg),

              // The "Hi! I'm Qee" card, from FND-1. The mascot is passed as null here
              // because the pose above already fills that role on this screen.
              QGuidanceSlot(
                title: l10n.onbWelcomeGreeting,
                message:
                    '${l10n.onbWelcomeIntro}\n\n${l10n.onbWelcomeReassurance}',
                tone: QCardTone.surface,
              ),
              const SizedBox(height: AppSpacing.lg),
              QStepProgressBar(
                currentStep: 1,
                totalSteps: 10,
                stepLabel: l10n.onbStepWelcome,
              ),
              const SizedBox(height: AppSpacing.lg),
            ],
          ),
        ),
      ),
    );
  }
}
