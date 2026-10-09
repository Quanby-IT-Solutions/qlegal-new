import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/data/enp_client_invite.dart';
import 'package:mobile/shared/widgets/q_centered_scroll_composition.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// An independent notary's client-invite QR, resolved.
///
/// **The QR a notary hands out.** They generate it from their own dashboard — web's
/// `enp-client-invite-sidebar-qr.tsx` — and web answers it at `/join/enp/<token>` with
/// "upload to your notary": resolve the token, show whose link it is, and continue into a
/// request already pointed at them. This is that flow with a camera in front of it, which
/// is how the QR was always meant to be read.
///
/// **Modelled on [BookingInviteScreen], not shared with it.** The two links name a notary
/// and differ in everything else — different endpoint, different fields, different sentence
/// to the user — and the app already keeps WIR-5's booking link and INV-1's signer
/// invitation apart for the same reason (`WN-048`).
class EnpClientInviteScreen extends StatelessWidget {
  const EnpClientInviteScreen({
    super.key,
    required this.invite,
    required this.onContinue,
    required this.onFindNotary,
    required this.onRetry,
    this.isResolving = false,
  });

  final ResolvedEnpClientInvite invite;

  /// Starts a request already pointed at this notary.
  final void Function(ResolvedEnpClientInvite invite) onContinue;

  /// The way forward that needs no link at all — the directory.
  final VoidCallback onFindNotary;

  /// Only ever offered for [EnpClientInviteOutcome.couldNotCheck]: a link the server has
  /// ruled on does not get better by asking again.
  final VoidCallback onRetry;

  final bool isResolving;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'request',
      step: 'enp_client_invite',
      index: 1,
      count: 1,
      child: Material(
        type: MaterialType.transparency,
        child: SafeArea(
          child: isResolving
              ? QLoadingView.standard(context)
              : QCenteredScrollComposition(
                  child: QReadableWidth(
                    child: Column(
                      key: const Key('enp-invite-composition'),
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      mainAxisSize: MainAxisSize.min,
                      children: <Widget>[
                        // The lockup alone: a scan lands here with nothing behind it, so a
                        // back control would be a way out that leads nowhere.
                        Center(
                          child: QBrandLockup(
                            height: AppSizing.brandLockupHeight,
                            semantics: QImageSemantics.informative(
                              l10n.appTitle,
                            ),
                          ),
                        ),
                        const SizedBox(height: AppSpacing.sm),
                        Text(
                          l10n.enpInviteEyebrow,
                          style: theme.textTheme.labelLarge?.copyWith(
                            color: theme.colorScheme.primary,
                          ),
                        ),
                        const SizedBox(height: AppSpacing.xxs),
                        Semantics(
                          liveRegion: true,
                          header: true,
                          child: Text(
                            _title(l10n),
                            style: theme.textTheme.displaySmall,
                          ),
                        ),
                        const SizedBox(height: AppSpacing.md),

                        if (invite.isReady)
                          _NotaryCard(
                            key: const Key('enp-invite-state'),
                            invite: invite,
                          )
                        else if (invite.outcome ==
                            EnpClientInviteOutcome.notFoundOrExpired)
                          // Dashed, because the thing this screen is about is not there.
                          Semantics(
                            liveRegion: true,
                            label:
                                '${l10n.enpInviteDeadBody} ${l10n.enpInviteAskNotary}',
                            excludeSemantics: true,
                            child: KeyedSubtree(
                              key: const Key('enp-invite-state'),
                              child: QDashedFrame(
                                child: Column(
                                  mainAxisSize: MainAxisSize.min,
                                  children: <Widget>[
                                    QIcon(
                                      QIcons.information,
                                      size: AppSizing.illustrationSm,
                                      color: theme.colorScheme.outline,
                                    ),
                                    const SizedBox(height: AppSpacing.sm),
                                    Text(
                                      l10n.enpInviteDeadBody,
                                      textAlign: TextAlign.center,
                                      style: theme.textTheme.bodyLarge
                                          ?.copyWith(
                                            color: theme
                                                .colorScheme
                                                .onSurfaceVariant,
                                          ),
                                    ),
                                    const SizedBox(height: AppSpacing.xs),
                                    Text(
                                      l10n.enpInviteAskNotary,
                                      textAlign: TextAlign.center,
                                      style: theme.textTheme.bodyMedium
                                          ?.copyWith(
                                            color: theme
                                                .colorScheme
                                                .onSurfaceVariant,
                                          ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          )
                        else
                          // **Solid, not dashed.** Nothing is missing: the QR may be
                          // perfectly good and we could not reach the server to ask. The
                          // dashed frame means absence, and would say the one thing this
                          // outcome exists to deny.
                          Semantics(
                            liveRegion: true,
                            label: l10n.enpInviteUncheckedBody,
                            excludeSemantics: true,
                            child: QCard(
                              key: const Key('enp-invite-state'),
                              tone: QCardTone.tinted,
                              child: Column(
                                mainAxisSize: MainAxisSize.min,
                                children: <Widget>[
                                  QIcon(
                                    QIcons.information,
                                    size: AppSizing.illustrationSm,
                                    color: theme.colorScheme.primary,
                                  ),
                                  const SizedBox(height: AppSpacing.sm),
                                  // The body alone: the heading three lines above already
                                  // says "Couldn't check this invite", and the same
                                  // sentence twice on one screen reads as one sentence
                                  // drawn twice.
                                  Text(
                                    l10n.enpInviteUncheckedBody,
                                    textAlign: TextAlign.center,
                                    style: theme.textTheme.bodyMedium?.copyWith(
                                      color: theme.colorScheme.onSurfaceVariant,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),

                        const SizedBox(height: AppSpacing.md),

                        if (invite.isReady)
                          QButton.primary(
                            key: const Key('enp-invite-continue'),
                            label: l10n.enpInviteContinue,
                            icon: Icons.arrow_forward,
                            iconAlignment: IconAlignment.end,
                            fullWidth: true,
                            onPressed: () => onContinue(invite),
                            analyticsAction: 'enp_invite_continue',
                          )
                        else if (invite.outcome ==
                            EnpClientInviteOutcome.couldNotCheck)
                          QButton.primary(
                            key: const Key('enp-invite-retry'),
                            label: l10n.shellRetryAction,
                            fullWidth: true,
                            onPressed: onRetry,
                            analyticsAction: 'enp_invite_retry',
                          ),

                        const SizedBox(height: AppSpacing.sm),
                        // Always available, whatever the link did: the directory needs no
                        // QR, and a dead link must never be a dead end (SF-26).
                        QButton.secondary(
                          key: const Key('enp-invite-find-notary'),
                          label: l10n.enpInviteFindNotary,
                          fullWidth: true,
                          onPressed: onFindNotary,
                          analyticsAction: 'enp_invite_find_notary',
                        ),
                      ],
                    ),
                  ),
                ),
        ),
      ),
    );
  }

  String _title(AppL10n l10n) => switch (invite.outcome) {
    EnpClientInviteOutcome.ready => l10n.enpInviteReadyTitle,
    EnpClientInviteOutcome.notFoundOrExpired => l10n.enpInviteDeadTitle,
    EnpClientInviteOutcome.couldNotCheck => l10n.enpInviteUncheckedTitle,
  };
}

/// Whose QR this is.
///
/// **The name, not the photograph.** `photoUrl` is an absolute CDN URL and this screen can
/// be reached before sign-in, so rendering it would put an unauthenticated network fetch
/// and an image-classification question on the one screen whose job is to say a name
/// clearly. The initials carry the same recognition web's own avatar falls back to.
class _NotaryCard extends StatelessWidget {
  const _NotaryCard({super.key, required this.invite});

  final ResolvedEnpClientInvite invite;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String name = invite.displayName;

    return Semantics(
      container: true,
      label: '${l10n.enpInviteNotaryLabel}: $name',
      excludeSemantics: true,
      child: QCard(
        tone: QCardTone.tinted,
        child: Row(
          children: <Widget>[
            SizedBox.square(
              dimension: MediaQuery.textScalerOf(
                context,
              ).scale(AppSizing.minTouchTarget),
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: theme.colorScheme.primary,
                  shape: BoxShape.circle,
                ),
                child: Center(
                  child: Text(
                    // Null for a name with nothing in it, which the card below still
                    // renders — a notary with no display name is a server answer worth
                    // showing rather than a crash.
                    QScreenHeader.initialsFrom(name) ?? '?',
                    style: theme.textTheme.titleMedium?.copyWith(
                      color: theme.colorScheme.onPrimary,
                    ),
                  ),
                ),
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  Text(
                    l10n.enpInviteNotaryLabel,
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                  Text(name, style: theme.textTheme.titleMedium),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
