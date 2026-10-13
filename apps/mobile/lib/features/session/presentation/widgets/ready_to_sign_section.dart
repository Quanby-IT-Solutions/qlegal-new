import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/domain/pending_ien_signing.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// What a pending signing says under its title, in the user's words.
String pendingSigningDetail(
  AppL10n l10n,
  PendingIenSigning item,
  DateTime now,
) => switch (item.stateAt(now)) {
  PendingSigningState.waitingForNotary => l10n.ienPendingWaitingNotary,
  PendingSigningState.opensAt => l10n.ienPendingOpensAt(
    PhFormats.dateTime(item.availableAt!),
  ),
  PendingSigningState.signNow => l10n.ienPendingSignNow,
  PendingSigningState.waitingForTurn => l10n.ienPendingWaitingTurn,
};

/// The in-person signings waiting for this user, on Home (IEN-5, PAL-137).
///
/// Nothing is drawn for an empty list: "no pending signings" is not a message a client
/// needs, and an empty heading would claim the account has a signing area it does not use.
class ReadyToSignSection extends StatelessWidget {
  const ReadyToSignSection({
    super.key,
    required this.items,
    required this.onSign,
    this.now,
  });

  final List<PendingIenSigning> items;

  /// Opens the sign page for one item, with its document and role.
  final void Function(PendingIenSigning item) onSign;

  final DateTime? now;

  @override
  Widget build(BuildContext context) =>
      QReadableWidth(child: _content(context));

  Widget _content(BuildContext context) {
    if (items.isEmpty) return const SizedBox.shrink();
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final DateTime at = now ?? DateTime.now();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        Semantics(
          header: true,
          child: Text(l10n.ienPendingTitle, style: theme.textTheme.titleLarge),
        ),
        const SizedBox(height: AppSpacing.xs),
        for (final PendingIenSigning item in items)
          Padding(
            padding: const EdgeInsets.only(
              bottom: AppSizing.minNeighbourSpacing,
            ),
            child: _PendingCard(item: item, at: at, onSign: () => onSign(item)),
          ),
        const SizedBox(height: AppSpacing.xs),
      ],
    );
  }
}

class _PendingCard extends StatelessWidget {
  const _PendingCard({
    required this.item,
    required this.at,
    required this.onSign,
  });

  final PendingIenSigning item;
  final DateTime at;
  final VoidCallback onSign;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final PendingSigningState state = item.stateAt(at);
    final String role = item.role == PendingSignerRole.witness
        ? l10n.ienPendingRoleWitness
        : l10n.ienPendingRolePrincipal;
    final String who = item.enpName.isEmpty
        ? role
        : l10n.ienPendingNotaryRole(item.enpName, role);
    final String detail = pendingSigningDetail(l10n, item, at);
    final bool canSign = state == PendingSigningState.signNow;

    return QCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          // One node for the facts; the button below stays its own control.
          Semantics(
            container: true,
            label: QSemantics.spoken(<String>[
              if (item.documentTitle.isNotEmpty) item.documentTitle,
              who,
              if (!canSign) detail,
            ]),
            excludeSemantics: true,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                if (item.documentTitle.isNotEmpty)
                  QWordSafeText(
                    item.documentTitle,
                    style: theme.textTheme.titleMedium,
                  ),
                const SizedBox(height: AppSpacing.xxs),
                QWordSafeText(
                  who,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
                if (!canSign) ...<Widget>[
                  const SizedBox(height: AppSpacing.xxs),
                  QWordSafeText(detail, style: theme.textTheme.bodyMedium),
                ],
              ],
            ),
          ),
          if (canSign) ...<Widget>[
            const SizedBox(height: AppSpacing.sm),
            QButton.primary(
              label: l10n.ienPendingSignNow,
              onPressed: onSign,
              fullWidth: true,
              analyticsAction: 'ien_pending_sign_now',
            ),
          ],
        ],
      ),
    );
  }
}
