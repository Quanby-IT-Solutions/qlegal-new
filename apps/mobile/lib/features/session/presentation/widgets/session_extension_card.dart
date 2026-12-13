import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/payment/domain/external_payment.dart';
import 'package:mobile/features/session/data/meeting_extension_client.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// "Add 30 minutes for ₱50" in the REN room (FLOW-4, PAL-191).
///
/// **The video left alone** (Miguel's call, 10/29): the people in the call can still see
/// and talk while the client decides. The room raises this card as a sheet in place of
/// the call controls, and after "Later" keeps it in the dock above them (Miguel's call
/// after the device walk, 10/29: in the dock alone only its title showed).
///
/// The states are web's `meeting-payment-panel`, from [MeetingExtension.channel]:
///
/// | | Client | Notary |
/// |---|---|---|
/// | choose | online, the notary directly, or cash | waiting for the client |
/// | cash | waiting for the notary | "₱50 received" |
/// | direct | the receipt to send, sent, or rejected | the receipt to confirm or reject |
///
/// Nothing owed draws nothing, so the dock can always hold it.
class SessionExtensionCard extends StatelessWidget {
  const SessionExtensionCard({
    super.key,
    required this.extension,
    required this.isNotary,
    this.busy = false,
    this.onPayOnline,
    this.onPayDirect,
    this.onPayCash,
    this.onSendReceipt,
    this.onCashReceived,
    this.onConfirmReceipt,
    this.onRejectReceipt,
    this.onCoverMyself,
  });

  final MeetingExtension extension;
  final bool isNotary;

  /// A write is on its way: every control waits for it, so the ₱50 is not asked twice.
  final bool busy;

  final VoidCallback? onPayOnline;
  final VoidCallback? onPayDirect;
  final VoidCallback? onPayCash;
  final VoidCallback? onSendReceipt;
  final VoidCallback? onCashReceived;
  final VoidCallback? onConfirmReceipt;
  final VoidCallback? onRejectReceipt;

  /// The notary grants the block at their own cost instead of waiting for the client.
  final VoidCallback? onCoverMyself;

  @override
  Widget build(BuildContext context) {
    if (!extension.owed) return const SizedBox.shrink();
    final AppL10n l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final int amount = extension.amountPhp;
    final ExternalQuotePayment? direct = extension.direct;

    final (String body, List<Widget> actions) = switch ((
      extension.channel,
      isNotary,
    )) {
      (ExtensionChannel.choose, false) => (
        l10n.vidExtBody(amount),
        <Widget>[
          _primary(
            l10n,
            l10n.vidExtPayOnline,
            onPayOnline,
            'session_ext_online',
          ),
          _secondary(
            l10n,
            l10n.vidExtPayDirect,
            onPayDirect,
            'session_ext_direct',
          ),
          _secondary(l10n, l10n.vidExtPayCash, onPayCash, 'session_ext_cash'),
        ],
      ),
      (ExtensionChannel.choose, true) => (
        l10n.vidExtNotaryWaiting(amount),
        const <Widget>[],
      ),
      (ExtensionChannel.cash, false) => (
        l10n.vidExtCashClient(amount),
        const <Widget>[],
      ),
      (ExtensionChannel.cash, true) => (
        l10n.vidExtCashNotary(amount),
        <Widget>[
          _primary(
            l10n,
            l10n.vidExtCashReceived(amount),
            onCashReceived,
            'session_ext_cash_received',
          ),
        ],
      ),
      (ExtensionChannel.direct, false) => switch (direct?.proofStatus) {
        ExternalProofStatus.submitted => (
          l10n.vidExtDirectSent,
          const <Widget>[],
        ),
        ExternalProofStatus.rejected => (
          l10n.vidExtDirectRejected(direct?.rejectionReason ?? ''),
          <Widget>[
            _primary(
              l10n,
              l10n.vidExtSendAnother,
              onSendReceipt,
              'session_ext_receipt_again',
            ),
          ],
        ),
        _ => (
          l10n.vidExtDirectClient(amount),
          <Widget>[
            _primary(
              l10n,
              l10n.vidExtSendReceipt,
              onSendReceipt,
              'session_ext_receipt',
            ),
          ],
        ),
      },
      (ExtensionChannel.direct, true) => switch (direct?.proofStatus) {
        ExternalProofStatus.submitted => (
          l10n.vidExtNotaryReceipt(direct?.referenceNo ?? '-'),
          <Widget>[
            _primary(
              l10n,
              l10n.vidExtConfirmReceipt(amount),
              onConfirmReceipt,
              'session_ext_confirm',
            ),
            _secondary(
              l10n,
              l10n.vidExtRejectReceipt,
              onRejectReceipt,
              'session_ext_reject',
            ),
          ],
        ),
        _ => (l10n.vidExtNotaryAwaitingReceipt, const <Widget>[]),
      },
    };

    final Widget content = Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        Semantics(
          header: true,
          child: Text(
            l10n.vidExtTitle(amount),
            style: theme.textTheme.titleSmall,
          ),
        ),
        const SizedBox(height: AppSpacing.xs),
        Text(body, style: theme.textTheme.bodyMedium),
        for (final Widget action in actions) ...<Widget>[
          const SizedBox(height: AppSizing.minNeighbourSpacing),
          action,
        ],
        // Only while nothing has been sent for the notary to check.
        if (isNotary &&
            onCoverMyself != null &&
            direct?.proofStatus != ExternalProofStatus.submitted) ...<Widget>[
          const SizedBox(height: AppSizing.minNeighbourSpacing),
          QButton.tertiary(
            key: const Key('session-ext-cover'),
            label: 'Cover it myself',
            fullWidth: true,
            onPressed: busy ? null : onCoverMyself,
            disabledReason: busy ? l10n.shellLoadingLabel : null,
            analyticsAction: 'session_ext_cover',
          ),
        ],
      ],
    );
    return Semantics(
      key: const Key('session-extension-card'),
      container: true,
      liveRegion: true,
      // In the room's sheet the sheet is the surface: a tinted card inside it took 40 dp
      // of padding and narrowed the text, and "Pay cash" fell off a 375x667 phone.
      child: ExtensionCardInSheet.of(context)
          ? content
          : QCard(tone: QCardTone.tinted, child: content),
    );
  }

  Widget _primary(
    AppL10n l10n,
    String label,
    VoidCallback? onPressed,
    String action,
  ) => QButton.primary(
    label: label,
    isLoading: busy,
    loadingLabel: label,
    onPressed: onPressed,
    disabledReason: onPressed == null ? l10n.shellLoadingLabel : null,
    analyticsAction: action,
  );

  Widget _secondary(
    AppL10n l10n,
    String label,
    VoidCallback? onPressed,
    String action,
  ) => QButton.secondary(
    label: label,
    onPressed: busy ? null : onPressed,
    disabledReason: busy || onPressed == null ? l10n.shellLoadingLabel : null,
    analyticsAction: action,
  );
}

/// Marks a [SessionExtensionCard] as drawn inside the room's extension sheet, which is
/// already its surface (FLOW-4). The room owns the sheet; the card only drops its chrome.
class ExtensionCardInSheet extends InheritedWidget {
  const ExtensionCardInSheet({super.key, required super.child});

  static bool of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<ExtensionCardInSheet>() !=
      null;

  @override
  bool updateShouldNotify(ExtensionCardInSheet oldWidget) => false;
}

/// Asks why the notary is covering the block: the server records the reason. Pops it,
/// or null when the notary backs out.
class CoverExtensionDialog extends StatefulWidget {
  const CoverExtensionDialog({super.key});

  @override
  State<CoverExtensionDialog> createState() => _CoverExtensionDialogState();
}

class _CoverExtensionDialogState extends State<CoverExtensionDialog> {
  final TextEditingController _reason = TextEditingController();

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final String reason = _reason.text.trim();
    // The actions sit in the content: a dialog's action bar cannot size a `QButton`.
    return Dialog(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Text(
              'Cover this extension?',
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: AppSpacing.sm),
            const Text(
              'The client is not charged. 1 Qredit is debited from you.',
            ),
            const SizedBox(height: AppSpacing.sm),
            QTextField(
              label: 'Reason',
              controller: _reason,
              onChanged: (_) => setState(() {}),
              maxLines: 3,
              minLines: 1,
            ),
            const SizedBox(height: AppSpacing.md),
            QButton.primary(
              key: const Key('session-ext-cover-confirm'),
              label: 'Cover it',
              fullWidth: true,
              onPressed: reason.isEmpty
                  ? null
                  : () => Navigator.of(context).pop(reason),
              disabledReason: reason.isEmpty ? 'Enter a reason.' : null,
              analyticsAction: 'session_ext_cover_confirm',
            ),
            const SizedBox(height: AppSizing.minNeighbourSpacing),
            QButton.tertiary(
              label: 'Keep waiting',
              fullWidth: true,
              onPressed: () => Navigator.of(context).pop(),
              analyticsAction: 'session_ext_cover_dismiss',
            ),
          ],
        ),
      ),
    );
  }
}
