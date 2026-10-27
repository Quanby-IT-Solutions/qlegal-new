import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Whether the client owes a decision on the notary who claimed this upload (FLOW-7).
final pendingClaimProvider = FutureProvider.autoDispose
    .family<PendingClaim?, String>(
      (Ref ref, String requestId) =>
          ref.watch(requestClientProvider).pendingClaim(requestId),
    );

/// Accept or deny the notary who claimed the client's upload (FLOW-7, `dev`).
///
/// On `dev` the notary cannot quote until the client accepts them; denying sends the
/// upload back to the open pool and keeps that notary off it for 30 minutes. Draws nothing
/// unless the server says a decision is owed, so against today's staging nothing changes.
class PendingClaimSection extends ConsumerStatefulWidget {
  const PendingClaimSection({
    super.key,
    required this.requestId,
    required this.onDecided,
  });

  final String requestId;

  /// Refreshes whatever lists the request, once a decision is recorded.
  final VoidCallback onDecided;

  @override
  ConsumerState<PendingClaimSection> createState() =>
      _PendingClaimSectionState();
}

class _PendingClaimSectionState extends ConsumerState<PendingClaimSection> {
  bool _busy = false;

  Future<void> _decide(Future<void> Function(RequestClient c) call) async {
    final AppL10n l10n = context.l10n;
    setState(() => _busy = true);
    try {
      await call(ref.read(requestClientProvider));
      ref.invalidate(pendingClaimProvider(widget.requestId));
      widget.onDecided();
    } on Object catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.maybeOf(context)?.showSnackBar(
        SnackBar(
          content: Text(FailureCopy.of(l10n, FailureMapper.map(error)).body),
        ),
      );
      ref.invalidate(pendingClaimProvider(widget.requestId));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _deny() async {
    // The dialog owns its field, so it is not disposed while the dialog animates out.
    final String? reason = await showDialog<String>(
      context: context,
      builder: (BuildContext _) => const _DenyDialog(),
    );
    if (reason == null || !mounted) return;
    await _decide(
      (RequestClient c) => c.denyAssignedEnp(widget.requestId, reason: reason),
    );
  }

  @override
  Widget build(BuildContext context) {
    final PendingClaim? claim = ref
        .watch(pendingClaimProvider(widget.requestId))
        .value;
    if (claim == null) return const SizedBox.shrink();
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QCard(
      key: const Key('pending-claim'),
      tone: QCardTone.tinted,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Text(
            claim.notaryName.isEmpty
                ? l10n.claimTitleUnnamed
                : l10n.claimTitle(claim.notaryName),
            style: theme.textTheme.titleMedium,
          ),
          const SizedBox(height: AppSpacing.xs),
          Text(l10n.claimBody, style: theme.textTheme.bodyMedium),
          const SizedBox(height: AppSpacing.md),
          QButton.primary(
            key: const Key('claim-accept'),
            label: l10n.claimAccept,
            isLoading: _busy,
            onPressed: _busy
                ? null
                : () => _decide(
                    (RequestClient c) => c.acceptAssignedEnp(widget.requestId),
                  ),
            analyticsAction: 'claim_accept',
          ),
          const SizedBox(height: AppSpacing.xs),
          QButton.tertiary(
            key: const Key('claim-deny'),
            label: l10n.claimDeny,
            onPressed: _busy ? null : _deny,
            disabledReason: _busy ? l10n.claimDeciding : null,
            fullWidth: true,
            analyticsAction: 'claim_deny',
          ),
        ],
      ),
    );
  }
}

/// Confirms a denial and takes an optional reason; pops with the reason, or null.
class _DenyDialog extends StatefulWidget {
  const _DenyDialog();

  @override
  State<_DenyDialog> createState() => _DenyDialogState();
}

class _DenyDialogState extends State<_DenyDialog> {
  final TextEditingController _reason = TextEditingController();

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return AlertDialog(
      title: Text(l10n.claimDenyTitle),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(l10n.claimDenyBody),
          const SizedBox(height: AppSpacing.sm),
          TextField(
            key: const Key('claim-deny-reason'),
            controller: _reason,
            maxLines: 3,
            inputFormatters: <TextInputFormatter>[
              LengthLimitingTextInputFormatter(500),
            ],
            decoration: InputDecoration(labelText: l10n.claimDenyReason),
          ),
        ],
      ),
      actions: <Widget>[
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: Text(l10n.commonCancel),
        ),
        TextButton(
          key: const Key('claim-deny-confirm'),
          onPressed: () => Navigator.of(context).pop(_reason.text),
          child: Text(l10n.claimDeny),
        ),
      ],
    );
  }
}
