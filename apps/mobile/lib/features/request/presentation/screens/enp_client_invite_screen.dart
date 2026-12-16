import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/home/presentation/widgets/directory_cards.dart';
import 'package:mobile/features/request/data/enp_client_invite.dart';
import 'package:mobile/shared/widgets/q_centered_scroll_composition.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// An independent notary's client-invite QR, resolved.
///
/// **The QR a notary hands out.** They generate it from their own dashboard — web's
/// `enp-client-invite-sidebar-qr.tsx` — and web answers it at `/join/enp/<token>` with
/// "upload to your notary": resolve the token, show whose link it is, and continue into a
/// request already pointed at them. This is that flow with a camera in front of it.
///
/// Client home redesign (Vencent): a ready invite is one profile card — the notary's photo
/// (or the blue blank-profile placeholder), name, role pill and title — with an "Upload +"
/// pill that opens the session mode sheet. The dead and unchecked states keep their
/// heading, retry and "Find another notary", because a dead link must never be a dead end.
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

  /// "Upload +": starts an upload already pointed at this notary.
  final void Function(ResolvedEnpClientInvite invite) onContinue;

  /// The way forward that needs no link at all — the directory. Offered only when the
  /// link did not resolve.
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
                        if (invite.isReady) ...<Widget>[
                          const Center(child: _InvitePill()),
                          const SizedBox(height: AppSpacing.md),
                          _InviteCard(
                            key: const Key('enp-invite-state'),
                            invite: invite,
                            onUpload: () => onContinue(invite),
                          ),
                        ] else
                          ..._unresolved(context, theme, l10n),
                      ],
                    ),
                  ),
                ),
        ),
      ),
    );
  }

  List<Widget> _unresolved(
    BuildContext context,
    ThemeData theme,
    AppL10n l10n,
  ) => <Widget>[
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
        invite.outcome == EnpClientInviteOutcome.notFoundOrExpired
            ? l10n.enpInviteDeadTitle
            : l10n.enpInviteUncheckedTitle,
        style: theme.textTheme.displaySmall,
      ),
    ),
    const SizedBox(height: AppSpacing.md),
    if (invite.outcome == EnpClientInviteOutcome.notFoundOrExpired)
      // Dashed, because the thing this screen is about is not there.
      Semantics(
        liveRegion: true,
        label: '@@{l10n.enpInviteDeadBody} @@{l10n.enpInviteAskNotary}',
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
                  style: theme.textTheme.bodyLarge?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
                const SizedBox(height: AppSpacing.xs),
                Text(
                  l10n.enpInviteAskNotary,
                  textAlign: TextAlign.center,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ),
        ),
      )
    else
      // **Solid, not dashed.** Nothing is missing: the QR may be perfectly good and we
      // could not reach the server to ask.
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
    if (invite.outcome == EnpClientInviteOutcome.couldNotCheck)
      QButton.primary(
        key: const Key('enp-invite-retry'),
        label: l10n.shellRetryAction,
        fullWidth: true,
        onPressed: onRetry,
        analyticsAction: 'enp_invite_retry',
      ),
    const SizedBox(height: AppSpacing.sm),
    // Always available when the link did not resolve: the directory needs no QR, and a
    // dead link must never be a dead end (SF-26).
    QButton.secondary(
      key: const Key('enp-invite-find-notary'),
      label: l10n.enpInviteFindNotary,
      fullWidth: true,
      onPressed: onFindNotary,
      analyticsAction: 'enp_invite_find_notary',
    ),
  ];
}

/// "Invite from a notary": a solid blue pill with white text.
class _InvitePill extends StatelessWidget {
  const _InvitePill();

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Container(
      key: const Key('enp-invite-eyebrow'),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
      decoration: BoxDecoration(
        color: kClientHomeBrandBlue,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        context.l10n.enpInviteEyebrow,
        style: theme.textTheme.labelLarge?.copyWith(
          color: AppPalette.white,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }
}

/// Whose QR this is: one profile card.
///
/// The invite carries the notary's id, display name and photo (`photoUrl`, nullable).
/// It has no role, title or location: an invite is generated from an ENP's own dashboard,
/// so the role pill says ENP and the title is "Electronic Notary Public". The location row
/// shows only when the invite has one.
class _InviteCard extends StatelessWidget {
  const _InviteCard({super.key, required this.invite, required this.onUpload});

  static const double radius = 32;
  static const double photoRadius = 28;
  static const double inset = 8;

  final ResolvedEnpClientInvite invite;
  final VoidCallback onUpload;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String name = invite.displayName;
    final String? location = invite.location?.trim().isEmpty ?? true
        ? null
        : invite.location!.trim();

    return DecoratedBox(
      decoration: BoxDecoration(
        color: AppPalette.white,
        borderRadius: BorderRadius.circular(radius),
        boxShadow: <BoxShadow>[
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.08),
            blurRadius: 24,
            offset: const Offset(0, 8),
          ),
        ],
      ),
      child: Padding(
        padding: const EdgeInsets.all(inset),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            ClipRRect(
              key: const Key('enp-invite-photo'),
              borderRadius: BorderRadius.circular(photoRadius),
              child: AspectRatio(
                aspectRatio: 4 / 3,
                child: DirectoryPhotoFill(url: invite.photoUrl),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 14, 12, 8),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  Semantics(
                    header: true,
                    child: Text(
                      name,
                      key: const Key('enp-invite-name'),
                      style: theme.textTheme.titleLarge?.copyWith(
                        color: AppPalette.navy,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  const SizedBox(height: 6),
                  const DirectoryRolePill(isLawyer: false),
                  const SizedBox(height: 4),
                  Text(
                    l10n.enpInviteNotaryLabel,
                    key: const Key('enp-invite-title'),
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: AppPalette.darkGray.withValues(alpha: 0.7),
                    ),
                  ),
                  const SizedBox(height: 14),
                  Row(
                    children: <Widget>[
                      if (location != null) ...<Widget>[
                        Icon(
                          Icons.location_on_outlined,
                          key: const Key('enp-invite-location-pin'),
                          size: 18,
                          color: AppPalette.darkGray.withValues(alpha: 0.7),
                        ),
                        const SizedBox(width: 4),
                        Expanded(
                          child: Text(
                            location,
                            key: const Key('enp-invite-location'),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: theme.textTheme.bodyMedium?.copyWith(
                              color: AppPalette.darkGray.withValues(alpha: 0.7),
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                      ] else
                        const Spacer(),
                      _UploadPill(onPressed: onUpload),
                    ],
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

/// "Upload +", a light grey pill styled like a Follow button.
class _UploadPill extends StatelessWidget {
  const _UploadPill({required this.onPressed});

  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Material(
      color: kClientHomeRoundButton,
      shape: const StadiumBorder(),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: const Key('enp-invite-upload'),
        onTap: onPressed,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 48),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 18),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                Text(
                  context.l10n.enpInviteUpload,
                  style: theme.textTheme.titleSmall?.copyWith(
                    color: AppPalette.navy,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(width: 4),
                const Icon(Icons.add, size: 20, color: AppPalette.navy),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
