import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/auth/recovery.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// "Can't get in?" — the recovery chooser (AUTH-3, FR-AU-07, SF-22, SF-26).
///
/// **Proposed design.** `mock_recovery.png` extends the approved language and awaits DSG-1
/// approval under DES-02, so the layout follows the mock and every string is
/// Developer-authored pending the Copy Deck.
///
/// **An unavailable route is drawn, not dropped.** Two of the three need Client input the
/// project does not have — the hotline is open item #9, the chat provider is #4 — and the
/// tempting thing is to render only what works. SF-26 is why not: a user who remembers
/// three options and now sees one has hit a dead end they cannot even describe to the
/// person they eventually reach. So every card stays, says plainly why it cannot be used,
/// and points at the ones that can.
class RecoveryScreen extends StatelessWidget {
  const RecoveryScreen({
    super.key,
    required this.options,
    required this.onChoose,
    required this.onBack,
  });

  final RecoveryOptions options;

  /// Called only for a route that is actually available.
  final void Function(RecoveryRoute route) onChoose;

  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    // The invariant this screen exists to keep. An assert rather than a fallback: if it
    // ever fails, the right outcome is a failing test, not a screen that quietly ships
    // with no way out of it.
    assert(
      options.hasForwardPath,
      'SF-26: the recovery screen must always offer at least one route that works',
    );

    return QAnalyticsStep(
      flow: 'auth',
      step: 'recovery_options',
      index: 1,
      count: 2,
      child: Scaffold(
        // The campaign band is pinned below the scroll view so FND-4's pill floats over
        // artwork rather than over a control. See [QCampaignFooter].
        body: SafeArea(
          bottom: false,
          child: Column(
            children: <Widget>[
              Expanded(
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
                          Row(
                            key: const Key('recovery-header'),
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
                          const SizedBox(height: AppSpacing.sm),
                          Text(
                            l10n.authEyebrow.toUpperCase(),
                            style: theme
                                .extension<QTypography>()!
                                .eyebrow
                                .copyWith(color: theme.colorScheme.primary),
                          ),
                          const SizedBox(height: AppSpacing.xxs),
                          Text(
                            key: const Key('recovery-title'),
                            l10n.recoveryTitle,
                            style: theme.textTheme.displaySmall,
                          ),
                          const SizedBox(height: AppSpacing.xxs),
                          Text(
                            l10n.recoveryIntro,
                            style: theme.textTheme.bodyLarge?.copyWith(
                              color: theme.colorScheme.onSurfaceVariant,
                            ),
                          ),
                          const SizedBox(height: AppSpacing.md),

                          for (final RecoveryRoute route
                              in RecoveryRoute.values) ...<Widget>[
                            _RouteCard(
                              route: route,
                              options: options,
                              onChoose: onChoose,
                              // The reference marks the first route, and what it means is
                              // "this one needs nobody else" — so it follows availability
                              // rather than being pinned to a row that may be shut.
                              isRecommended:
                                  route == RecoveryRoute.email &&
                                  options.isAvailable(route),
                            ),
                            const SizedBox(
                              height: AppSizing.minNeighbourSpacing,
                            ),
                          ],

                          // SF-26 in a card: the way out that is left when the user has
                          // lost the address and the number both.
                          QJourneyRow(
                            key: const Key('recovery-last-content'),
                            icon: QIcons.information,
                            title: l10n.recoveryNoAccessTitle,
                            detail: l10n.recoveryNoAccessDetail,
                            tone: QCardTone.tinted,
                            showDivider: true,
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
              const QCampaignFooter(),
            ],
          ),
        ),
      ),
    );
  }
}

class _RouteCard extends StatelessWidget {
  const _RouteCard({
    required this.route,
    required this.options,
    required this.onChoose,
    required this.isRecommended,
  });

  final RecoveryRoute route;
  final RecoveryOptions options;
  final void Function(RecoveryRoute route) onChoose;
  final bool isRecommended;

  static IconData iconFor(RecoveryRoute route) => switch (route) {
    RecoveryRoute.email => Icons.mail_outline,
    RecoveryRoute.call => Icons.phone_outlined,
    RecoveryRoute.chat => Icons.chat_bubble_outline,
  };

  /// The reference draws these rows with the app's own tinted tile, so they use its icon
  /// set rather than the platform glyphs the unavailable card still carries.
  static String tileFor(RecoveryRoute route) => switch (route) {
    RecoveryRoute.email => QIcons.email,
    RecoveryRoute.call => QIcons.phone,
    RecoveryRoute.chat => QIcons.chat,
  };

  static String titleFor(AppL10n l10n, RecoveryRoute route) => switch (route) {
    RecoveryRoute.email => l10n.recoveryEmailTitle,
    RecoveryRoute.call => l10n.recoveryCallTitle,
    RecoveryRoute.chat => l10n.recoveryChatTitle,
  };

  /// The second line — either what the route offers, or why it cannot be used.
  static String subtitleFor(
    AppL10n l10n,
    RecoveryRoute route,
    RecoveryOptions options,
  ) => switch (options.unavailabilityOf(route)) {
    RecoveryUnavailability.noHotline => l10n.recoveryCallUnavailable,
    RecoveryUnavailability.noChatProvider => l10n.recoveryChatUnavailable,
    null => switch (route) {
      RecoveryRoute.email => l10n.recoveryEmailSubtitle,
      RecoveryRoute.call => l10n.recoveryCallSubtitle(
        options.support.hotline,
        options.support.hours,
      ),
      RecoveryRoute.chat => l10n.recoveryChatSubtitle,
    },
  };

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final bool available = options.isAvailable(route);
    final String title = titleFor(l10n, route);
    final String subtitle = subtitleFor(l10n, route, options);

    if (available) {
      return QJourneyRow(
        icon: tileFor(route),
        title: title,
        detail: subtitle,
        badge: isRecommended ? l10n.recoveryRecommended : null,
        onTap: () => onChoose(route),
        hint: subtitle,
      );
    }

    // Not a disabled QOptionTile: a disabled row is still a focus stop that announces
    // itself as unavailable, and it invites a tap that does nothing. This is a card that
    // reads as information, with the forward path attached to it.
    return _UnavailableCard(
      icon: iconFor(route),
      title: title,
      reason: subtitle,
      hint: l10n.recoveryUnavailableHint,
    );
  }
}

class _UnavailableCard extends StatelessWidget {
  const _UnavailableCard({
    required this.icon,
    required this.title,
    required this.reason,
    required this.hint,
  });

  final IconData icon;
  final String title;
  final String reason;
  final String hint;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return Semantics(
      // One node, one sentence: the name, why it cannot be used, and what to do instead.
      label: '$title. $reason. $hint',
      excludeSemantics: true,
      child: QCard(
        tone: QCardTone.tinted,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Icon(icon, color: theme.colorScheme.onSurfaceVariant),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    title,
                    style: theme.textTheme.titleMedium?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xxs),
                  Text(reason, style: theme.textTheme.bodyMedium),
                  const SizedBox(height: AppSpacing.xxs),
                  Text(
                    hint,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
