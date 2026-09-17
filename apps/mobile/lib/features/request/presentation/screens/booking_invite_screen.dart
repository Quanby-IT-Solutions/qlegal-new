import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/data/booking_invite.dart';
import 'package:mobile/shared/widgets/q_centered_scroll_composition.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// A notary's booking link, resolved (WIR-5, FR-REQ-03).
class BookingInviteScreen extends StatelessWidget {
  const BookingInviteScreen({
    super.key,
    required this.invite,
    required this.onContinue,
    required this.onFindNotary,
    required this.onRetry,
    this.isResolving = false,
  });

  final ResolvedBookingInvite invite;

  /// Starts a request pre-set to this notary.
  final void Function(ResolvedBookingInvite invite) onContinue;

  /// SF-26's way forward — WIR-1's directory, which needs no link at all.
  final VoidCallback onFindNotary;
  final VoidCallback onRetry;
  final bool isResolving;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'request',
      step: 'booking_invite',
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
                      key: const Key('booking-invite-composition'),
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      mainAxisSize: MainAxisSize.min,
                      children: <Widget>[
                        // **The lockup alone.** This screen is a deep-link landing:
                        // there is no route behind it and no handler to give a back
                        // control, so drawing one would be a way out that leads nowhere.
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
                          _eyebrow(l10n).toUpperCase(),
                          style: theme
                              .extension<QTypography>()!
                              .eyebrow
                              .copyWith(color: theme.colorScheme.primary),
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
                        const SizedBox(height: AppSpacing.xxs),
                        if (_subtitle(l10n) case final String subtitle)
                          Text(
                            subtitle,
                            style: theme.textTheme.bodyLarge?.copyWith(
                              color: theme.colorScheme.onSurfaceVariant,
                            ),
                          ),
                        const SizedBox(height: AppSpacing.md),

                        if (invite.isReady)
                          _NotaryCard(
                            key: const Key('booking-invite-state'),
                            invite: invite,
                          )
                        else if (invite.outcome ==
                            BookingInviteOutcome.notFoundOrExpired)
                          // **Dashed, because the thing this screen is about is not
                          // there.** A solid card would read as a state the user can act
                          // on; the frame says the link is the absence.
                          Semantics(
                            liveRegion: true,
                            label: '${_body(l10n)} ${l10n.bookInviteAskSender}',
                            excludeSemantics: true,
                            child: KeyedSubtree(
                              key: const Key('booking-invite-state'),
                              child: QDashedFrame(
                                child: Column(
                                  crossAxisAlignment:
                                      CrossAxisAlignment.stretch,
                                  mainAxisSize: MainAxisSize.min,
                                  children: <Widget>[
                                    QIcon(
                                      _icon,
                                      size: AppSizing.illustrationSm,
                                      color: theme.colorScheme.outline,
                                    ),
                                    const SizedBox(height: AppSpacing.sm),
                                    Text(
                                      _body(l10n),
                                      key: const Key(
                                        'booking-invite-final-content',
                                      ),
                                      textAlign: TextAlign.center,
                                      style: theme.textTheme.bodyLarge
                                          ?.copyWith(
                                            color: theme
                                                .colorScheme
                                                .onSurfaceVariant,
                                          ),
                                    ),
                                    const SizedBox(height: AppSpacing.xs),
                                    // The other way forward: the person who sent the
                                    // link can issue another. The directory below needs
                                    // no link at all.
                                    Text(
                                      l10n.bookInviteAskSender,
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
                          // **Solid, not dashed.** Nothing is missing here — the link may
                          // be perfectly good and we could not reach the server to ask.
                          // The dashed frame means absence, and using it would say the
                          // one thing this outcome exists to deny.
                          Semantics(
                            liveRegion: true,
                            label:
                                '${l10n.bookInviteCheckingPanelTitle}. '
                                '${l10n.bookInviteCheckingPanelBody}',
                            excludeSemantics: true,
                            child: QCard(
                              key: const Key('booking-invite-state'),
                              tone: QCardTone.tinted,
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                mainAxisSize: MainAxisSize.min,
                                children: <Widget>[
                                  QIcon(
                                    _icon,
                                    size: AppSizing.illustrationSm,
                                    color: theme.colorScheme.primary,
                                  ),
                                  const SizedBox(height: AppSpacing.sm),
                                  Text(
                                    l10n.bookInviteCheckingPanelTitle,
                                    textAlign: TextAlign.center,
                                    style: theme.textTheme.titleMedium,
                                  ),
                                  const SizedBox(height: AppSpacing.xxs),
                                  Text(
                                    _body(l10n),
                                    key: const Key(
                                      'booking-invite-final-content',
                                    ),
                                    textAlign: TextAlign.center,
                                    style: theme.textTheme.bodyMedium?.copyWith(
                                      color: theme.colorScheme.onSurfaceVariant,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),

                        if (invite.outcome ==
                            BookingInviteOutcome.couldNotCheck) ...<Widget>[
                          const SizedBox(height: AppSpacing.sm),
                          // **The last sentence is the one that matters.** Someone who
                          // cannot tell whether their tap did anything will tap again,
                          // and this is the screen where a second attempt could book a
                          // notary twice.
                          Semantics(
                            container: true,
                            label:
                                '${l10n.bookInviteCheckingDoTitle}. '
                                '${l10n.bookInviteCheckingDoBody}',
                            excludeSemantics: true,
                            child: QCard(
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: <Widget>[
                                  SizedBox.square(
                                    dimension: MediaQuery.textScalerOf(
                                      context,
                                    ).scale(AppSizing.minTouchTarget),
                                    child: DecoratedBox(
                                      decoration: BoxDecoration(
                                        color:
                                            theme.colorScheme.primaryContainer,
                                        shape: BoxShape.circle,
                                      ),
                                      child: const Center(
                                        child: QIcon(
                                          QIcons.information,
                                          size: AppSizing.iconMd,
                                        ),
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: AppSpacing.sm),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      mainAxisSize: MainAxisSize.min,
                                      children: <Widget>[
                                        Text(
                                          l10n.bookInviteCheckingDoTitle,
                                          style: theme.textTheme.titleSmall
                                              ?.copyWith(
                                                color:
                                                    theme.colorScheme.secondary,
                                              ),
                                        ),
                                        Text(
                                          l10n.bookInviteCheckingDoBody,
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
                                ],
                              ),
                            ),
                          ),
                        ],

                        if (invite.isReady) ...<Widget>[
                          const SizedBox(height: AppSpacing.sm),
                          Semantics(
                            container: true,
                            child: QCard(
                              tone: QCardTone.tinted,
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: <Widget>[
                                  QIcon(
                                    QIcons.information,
                                    color: theme.colorScheme.primary,
                                  ),
                                  const SizedBox(width: AppSpacing.sm),
                                  Expanded(
                                    child: Text(
                                      l10n.bookInvitePrepare,
                                      style: theme.textTheme.bodyMedium
                                          ?.copyWith(
                                            color: theme
                                                .colorScheme
                                                .onSurfaceVariant,
                                          ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ],
                        const SizedBox(height: AppSpacing.md),
                        if (invite.isReady)
                          QButton.primary(
                            key: const Key('booking-invite-action'),
                            label: l10n.bookInviteContinue,
                            icon: Icons.arrow_forward,
                            iconAlignment: IconAlignment.end,
                            onPressed: () => onContinue(invite),
                            analyticsAction: 'booking_invite_continue',
                          )
                        else if (invite.outcome ==
                            BookingInviteOutcome.couldNotCheck) ...<Widget>[
                          QButton.primary(
                            key: const Key('booking-invite-action'),
                            label: l10n.shellRetryAction,
                            icon: Icons.refresh,
                            iconAlignment: IconAlignment.end,
                            onPressed: onRetry,
                            analyticsAction: 'booking_invite_retry',
                          ),
                          const SizedBox(height: AppSpacing.xs),
                          QButton.secondary(
                            label: l10n.bookInviteFindNotary,
                            onPressed: onFindNotary,
                            analyticsAction: 'booking_invite_find_notary',
                          ),
                        ] else
                          QButton.primary(
                            key: const Key('booking-invite-action'),
                            label: l10n.bookInviteFindNotary,
                            icon: Icons.arrow_forward,
                            iconAlignment: IconAlignment.end,
                            onPressed: onFindNotary,
                            analyticsAction: 'booking_invite_find_notary',
                          ),
                        const SizedBox(height: AppSpacing.xl),
                      ],
                    ),
                  ),
                ),
        ),
      ),
    );
  }

  String get _icon => switch (invite.outcome) {
    BookingInviteOutcome.ready => QIcons.notary,
    BookingInviteOutcome.notFoundOrExpired => QIcons.error,
    BookingInviteOutcome.couldNotCheck => QIcons.warning,
  };

  /// **Names the subject, never the diagnosis.** The reference reads "BOOKING LINK
  /// EXPIRED"; the server returns one error for an expired token and an invalid one
  /// alike (`WN-070`), so claiming expiry would be a guess printed in capitals.
  String _eyebrow(AppL10n l10n) => switch (invite.outcome) {
    BookingInviteOutcome.ready => l10n.bookInviteEyebrow,
    _ => l10n.bookInviteProblemEyebrow,
  };

  /// Null where there is nothing to add: on a link that cannot be used, the heading says
  /// what happened and the frame below says what to do about it — a line between them
  /// would only delay both.
  String? _subtitle(AppL10n l10n) =>
      invite.outcome == BookingInviteOutcome.ready
      ? l10n.bookInviteSubtitle
      : null;

  String _title(AppL10n l10n) => switch (invite.outcome) {
    BookingInviteOutcome.ready => l10n.bookInviteTitle,
    BookingInviteOutcome.notFoundOrExpired => l10n.bookInviteExpiredTitle,
    BookingInviteOutcome.couldNotCheck => l10n.bookInviteCheckingTitle,
  };

  String _body(AppL10n l10n) => switch (invite.outcome) {
    BookingInviteOutcome.ready => l10n.bookInviteBody(
      invite.fullName,
      invite.place,
    ),
    BookingInviteOutcome.notFoundOrExpired => l10n.bookInviteExpiredBody,
    BookingInviteOutcome.couldNotCheck => l10n.bookInviteCheckingBody,
  };
}

/// Who the link names, as the reference draws it: initials, the name, where they practise,
/// and what following the link will do.
///
/// **Initials, not a photograph.** The resolver returns a name and a place; there is no
/// portrait on the payload, and a stock face beside a real notary's name would be a
/// picture of somebody else.
class _NotaryCard extends StatelessWidget {
  const _NotaryCard({super.key, required this.invite});

  final ResolvedBookingInvite invite;

  String get _initials {
    final String first = invite.firstName?.trim() ?? '';
    final String last = invite.lastName?.trim() ?? '';
    return <String>[
      if (first.isNotEmpty) first[0],
      if (last.isNotEmpty) last[0],
    ].join().toUpperCase();
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return Semantics(
      container: true,
      liveRegion: true,
      label:
          '${invite.fullName}. ${invite.place}. '
          '${l10n.bookInviteHowTitle}. ${l10n.bookInviteHowDetail}',
      excludeSemantics: true,
      child: QCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Row(
              children: <Widget>[
                SizedBox.square(
                  dimension: MediaQuery.textScalerOf(
                    context,
                  ).scale(AppSizing.stepTile),
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      color: theme.colorScheme.primaryContainer,
                      shape: BoxShape.circle,
                    ),
                    child: Center(
                      child: Text(
                        _initials,
                        style: theme.textTheme.titleMedium?.copyWith(
                          color: theme.colorScheme.onPrimaryContainer,
                          fontWeight: FontWeight.w700,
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
                      Text(invite.fullName, style: theme.textTheme.titleLarge),
                      if (invite.place.isNotEmpty)
                        Text(
                          invite.place,
                          style: theme.textTheme.bodyMedium?.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                        ),
                    ],
                  ),
                ),
              ],
            ),
            Divider(
              height: AppSpacing.lg,
              thickness: AppSizing.borderWidth,
              color: theme.colorScheme.outlineVariant,
            ),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                QIcon(QIcons.notary, color: theme.colorScheme.primary),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      Text(
                        l10n.bookInviteHowTitle,
                        style: theme.textTheme.titleSmall?.copyWith(
                          color: theme.colorScheme.secondary,
                        ),
                      ),
                      Text(
                        l10n.bookInviteHowDetail,
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
