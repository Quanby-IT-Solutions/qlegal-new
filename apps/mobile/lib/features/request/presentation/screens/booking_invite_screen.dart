import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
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
                        Semantics(
                          liveRegion: true,
                          label: '${_title(l10n)}. ${_body(l10n)}',
                          excludeSemantics: true,
                          child: QCard(
                            key: const Key('booking-invite-state'),
                            tone: QCardTone.neutral,
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: <Widget>[
                                QIcon(_icon, size: AppSizing.iconLg),
                                const SizedBox(width: AppSpacing.sm),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: <Widget>[
                                      Semantics(
                                        header: true,
                                        child: Text(
                                          _title(l10n),
                                          style: theme.textTheme.headlineMedium,
                                        ),
                                      ),
                                      const SizedBox(height: AppSpacing.sm),
                                      Text(
                                        _body(l10n),
                                        key: const Key(
                                          'booking-invite-final-content',
                                        ),
                                        style: theme.textTheme.bodyLarge,
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                        const SizedBox(height: AppSpacing.xl),
                        if (invite.isReady)
                          QButton.primary(
                            key: const Key('booking-invite-action'),
                            label: l10n.bookInviteContinue,
                            onPressed: () => onContinue(invite),
                            analyticsAction: 'booking_invite_continue',
                          )
                        else if (invite.outcome ==
                            BookingInviteOutcome.couldNotCheck) ...<Widget>[
                          QButton.primary(
                            key: const Key('booking-invite-action'),
                            label: l10n.commonContinue,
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
