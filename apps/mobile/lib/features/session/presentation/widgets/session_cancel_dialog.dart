import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The notary's "Cancel ongoing session": the Qredit policy first, then a reason.
/// Answers the reason, or null when they went back.
class CancelOngoingSessionDialog extends StatefulWidget {
  const CancelOngoingSessionDialog({super.key});

  /// `ENP_FULL_CANCELLATION_POLICY` in the contracts.
  static const String policy =
      'Cancelling this transaction entirely debits 1 Qredit (PHP 50) from your '
      'Qredit wallet. That Qredit is non-refundable. Reschedule instead if you '
      'will continue with this client. Rescheduling also debits 1 Qredit '
      '(PHP 50) from your Qredit wallet. That Qredit is non-refundable. The '
      'client pays nothing when you reschedule.';

  @override
  State<CancelOngoingSessionDialog> createState() =>
      _CancelOngoingSessionDialogState();
}

class _CancelOngoingSessionDialogState
    extends State<CancelOngoingSessionDialog> {
  final TextEditingController _reason = TextEditingController();

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final String reason = _reason.text.trim();
    return AlertDialog(
      scrollable: true,
      title: const Text('Cancel ongoing session'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: AppSpacing.sm,
        children: <Widget>[
          const Text(CancelOngoingSessionDialog.policy),
          const Text('This cannot be undone.'),
          TextField(
            controller: _reason,
            maxLines: 3,
            maxLength: 500,
            decoration: const InputDecoration(
              labelText: 'Reason',
              border: OutlineInputBorder(),
            ),
            onChanged: (_) => setState(() {}),
          ),
          QButton.secondary(
            label: 'Go back',
            onPressed: () => Navigator.of(context).pop(),
          ),
          QButton.destructive(
            label: 'Confirm cancellation',
            onPressed: reason.isEmpty
                ? null
                : () => Navigator.of(context).pop(reason),
            disabledReason: 'Give a reason first.',
          ),
        ],
      ),
    );
  }
}
