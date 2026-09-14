import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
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

  @Deprecated('Welcome no longer renders mascot artwork.')
  static const double mascotHeight = 278;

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
        body: Stack(
          fit: StackFit.expand,
          children: <Widget>[
            QImageSemantics.decorative().wrap(
              Image.asset(
                BrandAssets.campaignIntro,
                fit: BoxFit.cover,
                alignment: Alignment.center,
                excludeFromSemantics: true,
              ),
            ),
            SafeArea(
              child: LayoutBuilder(
                builder: (BuildContext context, BoxConstraints constraints) {
                  return SingleChildScrollView(
                    padding: const EdgeInsets.fromLTRB(
                      AppSpacing.xl,
                      AppSpacing.md,
                      AppSpacing.xl,
                      AppSpacing.xl,
                    ),
                    child: ConstrainedBox(
                      constraints: BoxConstraints(
                        minHeight:
                            constraints.maxHeight -
                            AppSpacing.md -
                            AppSpacing.xl,
                      ),
                      child: IntrinsicHeight(
                        child: QReadableWidth(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: <Widget>[
                              DecoratedBox(
                                decoration: BoxDecoration(
                                  color: theme.colorScheme.surface.withValues(
                                    alpha: 0.94,
                                  ),
                                  borderRadius: AppRadius.cardAll,
                                ),
                                child: Padding(
                                  padding: const EdgeInsets.all(AppSpacing.md),
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: <Widget>[
                                      QBrandLockup(
                                        height: AppSizing.brandLockupHeight,
                                        semantics: QImageSemantics.informative(
                                          l10n.appTitle,
                                        ),
                                      ),
                                      const SizedBox(height: AppSpacing.md),
                                      Text(
                                        key: const Key('welcome-title'),
                                        l10n.onbWelcomeGreeting,
                                        style: theme.textTheme.headlineSmall,
                                      ),
                                      const SizedBox(height: AppSpacing.xs),
                                      Text(
                                        l10n.onbWelcomeIntro,
                                        style: theme.textTheme.bodySmall,
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                              const Spacer(),
                              Center(
                                child: DecoratedBox(
                                  decoration: BoxDecoration(
                                    color: theme.colorScheme.surface.withValues(
                                      alpha: 0.94,
                                    ),
                                    borderRadius: AppRadius.controlAll,
                                  ),
                                  child: Padding(
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: AppSpacing.sm,
                                      vertical: AppSpacing.xxs,
                                    ),
                                    child: Text(
                                      l10n.onbWelcomeReassurance,
                                      style: theme.textTheme.titleSmall,
                                      textAlign: TextAlign.center,
                                    ),
                                  ),
                                ),
                              ),
                              const SizedBox(height: AppSpacing.sm),
                              QButton.primary(
                                key: const Key('welcome-primary'),
                                label: l10n.onbWelcomeAction,
                                onPressed: onGetStarted,
                                analyticsAction: 'start_onboarding',
                              ),
                              if (showSignIn) ...<Widget>[
                                const SizedBox(height: AppSpacing.xs),
                                Center(
                                  child: DecoratedBox(
                                    decoration: BoxDecoration(
                                      color: theme.colorScheme.surface
                                          .withValues(alpha: 0.94),
                                      borderRadius: AppRadius.controlAll,
                                    ),
                                    child: Padding(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: AppSpacing.sm,
                                        vertical: AppSpacing.xxs,
                                      ),
                                      child: Text(
                                        l10n.onbWelcomeSignInPrompt,
                                        style: theme.textTheme.bodySmall,
                                        textAlign: TextAlign.center,
                                      ),
                                    ),
                                  ),
                                ),
                                const SizedBox(height: AppSpacing.xxs),
                                DecoratedBox(
                                  decoration: BoxDecoration(
                                    color: theme.colorScheme.surface,
                                    borderRadius: AppRadius.controlAll,
                                  ),
                                  child: QButton.tertiary(
                                    label: l10n.onbWelcomeSignInAction,
                                    onPressed: onSignIn,
                                    fullWidth: true,
                                    analyticsAction: 'sign_in_from_welcome',
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                      ),
                    ),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}
