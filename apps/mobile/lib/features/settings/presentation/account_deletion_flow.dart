import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/settings/data/account_deletion_client.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Settings' "Delete my account" (SHIP-5): confirm, file the request, show the receipt.
///
/// **The consequence comes first, in the confirmation.** `setRightDeleteConsequence`
/// carries the two things a person would be wrong to assume: that their notarized
/// documents stop being valid, and that everything disappears. Nothing is sent until they
/// confirm.
///
/// **The user stays signed in, on success and on failure.** The server records a request
/// rather than erasing the account (`AccountDeletionClient`), so signing out after it would
/// claim a deletion that has not happened; and a failed request must leave everything as
/// it was, with a sentence saying so.
///
/// Answers the receipt, or null when the user cancelled or the request failed.
Future<DeletionReceipt?> confirmAndRequestDeletion(
  BuildContext context,
  WidgetRef ref,
) async {
  final AppL10n l10n = context.l10n;
  final bool confirmed = await QConfirmationDialog.show(
    context,
    title: l10n.setDeleteConfirmTitle,
    consequence: l10n.setRightDeleteConsequence,
    confirmLabel: l10n.setRightDelete,
    cancelLabel: l10n.commonCancel,
  );
  if (!confirmed) return null;

  final DeletionReceipt receipt;
  try {
    receipt = await ref.read(accountDeletionClientProvider).requestDeletion();
  } on Object {
    // A dialog, like the receipt, not a snackbar (MQA-9): Settings has no Scaffold of
    // its own, so a snackbar raised here is drawn on the hidden screen underneath and a
    // refused request looked like nothing happened.
    if (context.mounted) {
      await showDialog<void>(
        context: context,
        builder: (BuildContext context) => AlertDialog(
          key: const Key('deletion-failed'),
          content: Text(l10n.setDeleteFailed),
          actions: <Widget>[
            TextButton(
              onPressed: () => Navigator.of(context).pop(),
              child: Text(MaterialLocalizations.of(context).okButtonLabel),
            ),
          ],
        ),
      );
    }
    return null;
  }

  if (context.mounted) {
    await showDialog<void>(
      context: context,
      builder: (BuildContext context) =>
          DeletionReceiptDialog(receipt: receipt),
    );
  }
  return receipt;
}

/// The receipt: a reference to quote, and what is kept regardless.
class DeletionReceiptDialog extends StatelessWidget {
  const DeletionReceiptDialog({super.key, required this.receipt});

  final DeletionReceipt receipt;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    return AlertDialog(
      key: const Key('deletion-receipt'),
      icon: QIcon(QIcons.receipt, color: theme.colorScheme.primary),
      title: Text(l10n.setReceiptTitle),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            SelectableText(l10n.setReceiptBody(receipt.reference)),
            if (receipt.retentionNotice case final String notice) ...<Widget>[
              const SizedBox(height: AppSpacing.sm),
              Text(
                notice,
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
            ],
          ],
        ),
      ),
      actions: <Widget>[
        QButton.tertiary(
          label: l10n.setReceiptDone,
          onPressed: () => Navigator.of(context).pop(),
          analyticsAction: 'settings_deletion_receipt_done',
        ),
      ],
    );
  }
}
