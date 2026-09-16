import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/invitation/domain/invitation_resolution.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The invited signer's landing screen (INV-1, FR-INV-01, FR-INV-04..06).
///
/// **Every state has a way onward.** SF-26 and FR-INV-05 both say it, and this screen is
/// where it matters most: the person looking at it was asked to do something by someone
/// they know, and being told "invalid link" with no next step means telephoning that
/// person to ask what went wrong.
class InvitationScreen extends StatelessWidget {
  const InvitationScreen({
    super.key,
    required this.onOpen,
    required this.onGetHelp,
    required this.onBack,
    this.invitation,
    this.isResolving = false,
    this.isAvailable = true,
    this.signedInEmail,
    this.onSwitchAccount,
  });

  /// `null` while resolving.
  final ResolvedInvitation? invitation;

  final bool isResolving;

  /// Whether an invitation-resolution contract exists at all (INT-07).
  final bool isAvailable;

  final String? signedInEmail;

  final VoidCallback onOpen;
  final VoidCallback onGetHelp;
  final VoidCallback onBack;
  final VoidCallback? onSwitchAccount;

  String get _stepName => switch (invitation?.outcome) {
    null => isAvailable ? 'invitation_resolving' : 'invitation_unavailable',
    InvitationOutcome.ready => 'invitation_ready',
    InvitationOutcome.invalid => 'invitation_invalid',
    InvitationOutcome.expired => 'invitation_expired',
    InvitationOutcome.completed => 'invitation_completed',
    InvitationOutcome.revoked => 'invitation_revoked',
    InvitationOutcome.emailMismatch => 'invitation_email_mismatch',
  };

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'invitation',
      step: _stepName,
      index: 1,
      count: 1,
      child: Material(
        type: MaterialType.transparency,
        child: SafeArea(
          child: Column(
            children: <Widget>[
              Align(
                alignment: Alignment.centerLeft,
                child: Padding(
                  padding: const EdgeInsets.only(left: AppSpacing.sm),
                  child: QBackControl(
                    label: l10n.commonBack,
                    onPressed: onBack,
                  ),
                ),
              ),
              Expanded(child: _body(context, l10n)),
            ],
          ),
        ),
      ),
    );
  }

  Widget _body(BuildContext context, AppL10n l10n) {
    if (!isAvailable) {
      return _State(
        title: l10n.invUnavailableTitle,
        body: l10n.invUnavailableBody,
        icon: Icons.link_off,
        primary: (label: l10n.invGetHelp, onPressed: onGetHelp),
      );
    }
    if (isResolving || invitation == null) {
      // FR-GEN-09 — named for what is happening, not "Loading".
      return Center(
        child: Padding(
          padding: AppLayout.pagePadding,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              const CircularProgressIndicator(),
              const SizedBox(height: AppSpacing.md),
              Text(
                l10n.invOpeningTitle,
                style: Theme.of(context).textTheme.titleMedium,
              ),
            ],
          ),
        ),
      );
    }

    final ResolvedInvitation resolved = invitation!;
    // A local, because a public field does not promote.
    final String? currentAccount = signedInEmail;
    return switch (resolved.outcome) {
      InvitationOutcome.ready => _State(
        title: l10n.invPendingTitle,
        body: l10n.invPendingBody(
          resolved.senderName ?? '',
          resolved.documentTitle ?? '',
        ),
        icon: Icons.draw_outlined,
        primary: (label: l10n.invOpenAction, onPressed: onOpen),
      ),
      InvitationOutcome.invalid => _State(
        title: l10n.invInvalidTitle,
        body: l10n.invInvalidBody,
        icon: Icons.help_outline,
        primary: (label: l10n.invGetHelp, onPressed: onGetHelp),
      ),
      InvitationOutcome.expired => _State(
        title: l10n.invExpiredTitle,
        body: l10n.invExpiredBody,
        icon: Icons.history_toggle_off,
        primary: (label: l10n.invGetHelp, onPressed: onGetHelp),
      ),
      InvitationOutcome.completed => _State(
        title: l10n.invCompletedTitle,
        body: l10n.invCompletedBody,
        // Not an error icon: the user did what was asked.
        icon: Icons.check_circle_outline,
        primary: (label: l10n.commonBack, onPressed: onBack),
        secondary: (label: l10n.invGetHelp, onPressed: onGetHelp),
      ),
      InvitationOutcome.revoked => _State(
        title: l10n.invRevokedTitle,
        body: l10n.invRevokedBody,
        icon: Icons.cancel_outlined,
        primary: (label: l10n.invGetHelp, onPressed: onGetHelp),
      ),
      InvitationOutcome.emailMismatch => _State(
        title: l10n.invMismatchTitle,
        // **Both addresses**, because the user usually cannot remember which account
        // they are signed into — which is the entire cause of this state.
        //
        // **Except that the app cannot know the second one.** `AUTH-1`'s `Session` holds
        // an opaque `accountReference` and no email, on purpose, so `InvitationRoute`
        // passes `signedInEmail: null` — and this sentence then rendered "you're signed
        // in as ." with a gap and a floating full stop. The variant describes the other
        // account instead of naming it; the invited address, which is the one the user
        // has to act on, is named in both.
        body: currentAccount == null
            ? l10n.invMismatchBodyUnknownAccount(resolved.invitedEmail ?? '')
            : l10n.invMismatchBody(resolved.invitedEmail ?? '', currentAccount),
        icon: Icons.swap_horiz,
        primary: (
          label: l10n.invMismatchSwitch(resolved.invitedEmail ?? ''),
          onPressed: onSwitchAccount,
        ),
        secondary: (label: l10n.invGetHelp, onPressed: onGetHelp),
      ),
    };
  }
}

typedef _Action = ({String label, VoidCallback? onPressed});

class _State extends StatelessWidget {
  const _State({
    required this.title,
    required this.body,
    required this.icon,
    required this.primary,
    this.secondary,
  });

  final String title;
  final String body;
  final IconData icon;
  final _Action primary;
  final _Action? secondary;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return QFormLayout(
      primaryAction: QButton.primary(
        label: primary.label,
        onPressed: primary.onPressed,
        analyticsAction: 'invitation_primary',
      ),
      secondaryAction: secondary == null
          ? null
          : QButton.secondary(
              label: secondary!.label,
              onPressed: secondary!.onPressed,
              analyticsAction: 'invitation_secondary',
            ),
      children: <Widget>[
        // One announcement: what happened and what it means. Two nodes would make a
        // screen reader pause between the heading and the explanation that carries it.
        Semantics(
          liveRegion: true,
          label: '$title. $body',
          excludeSemantics: true,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  // Icon **and** words — never colour alone (SF-07).
                  Icon(icon, size: AppSizing.iconLg),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(
                    child: Text(title, style: theme.textTheme.headlineMedium),
                  ),
                ],
              ),
              const SizedBox(height: AppSpacing.sm),
              Text(body, style: theme.textTheme.bodyLarge),
            ],
          ),
        ),
      ],
    );
  }
}
