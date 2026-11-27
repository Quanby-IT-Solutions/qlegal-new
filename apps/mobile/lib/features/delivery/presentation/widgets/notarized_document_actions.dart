import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/delivery/domain/certified_copy.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The post-notarization controls, on the screen the document is read from (`WN-246`).
///
/// **The same three affordances web's Signed row has had all along** — request a certified
/// true copy, verify the document against the registry, ask for the entry to be voided —
/// and the same gating, taken from the same payload. NPR-6 built the client and the five
/// states behind it; nothing rendered them, so a finished document on a phone still
/// offered reading and nothing more.
///
/// A dumb widget: every decision is [record]'s, every action is the caller's. What it will
/// not do is draw a control the record does not permit — a request that is already moving,
/// a payment the wallet cannot cover, a void on an entry that does not exist. Each of
/// those is a refusal the server would issue, and offering it is how a user learns the app
/// guesses.
class NotarizedDocumentActions extends StatelessWidget {
  const NotarizedDocumentActions({
    super.key,
    required this.record,
    required this.onRequestCertifiedCopy,
    required this.onPayCheckout,
    required this.onVerify,
    required this.onRequestVoid,
    required this.onRefresh,
    this.isPaying = false,
    this.isRefreshing = false,
    this.failure,
  });

  final SignedDocumentRecord record;

  /// Opens the ENB compliance form. Never called where [SignedDocumentRecord.allowsCtcRequest]
  /// is false — the control is not drawn there at all.
  final VoidCallback onRequestCertifiedCopy;

  final VoidCallback onPayCheckout;

  /// Opens the registry check.
  final VoidCallback onVerify;

  final VoidCallback onRequestVoid;

  /// Asks the server for this document's state again (`WN-249`).
  ///
  /// **A control, because the phone is not told.** A quote, a grant and a refusal are the
  /// ENP's acts on another device, and the server emits nothing to the client when they
  /// happen. The section polls while a decision is outstanding and re-reads when the app
  /// comes back — this is the same question asked deliberately, and the stage copy has
  /// been telling users to refresh since NPR-6 without giving them anything to press.
  final VoidCallback onRefresh;

  final bool isPaying;
  final bool isRefreshing;

  /// Approved copy for a refusal, from the shell (FND-6). Null when nothing has failed.
  final String? failure;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;

    // **Capped here, not by whoever mounts it** (`WN-242`). These are cards and buttons,
    // and a card 1366 points wide is not a readable column — the component owns its own
    // width so it cannot escape the cap on a surface that forgot to apply one.
    return QReadableWidth(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          _CertifiedCopyCard(
            record: record,
            isPaying: isPaying,
            isRefreshing: isRefreshing,
            failure: failure,
            onRequest: onRequestCertifiedCopy,
            onPay: onPayCheckout,
            onRefresh: onRefresh,
          ),
          const SizedBox(height: AppSpacing.md),

          // Verification is offered on every notarized document, and needs nothing from the
          // record: the check is anonymous and takes a reference the user reads off their
          // own document. Web puts the same control beside every signed row.
          QButton.secondary(
            label: l10n.verifyOpenAction,
            icon: Icons.verified_outlined,
            onPressed: onVerify,
            analyticsAction: 'ctc_open_verify',
          ),

          // **Only where there is an entry to void.** `registryActId` is the server's own
          // answer to "is this document in a notarial book", and it is the rule web applies
          // before drawing this control. Nothing is drawn on a document that has no entry:
          // there is no answer a disabled button could give.
          if (record.voidRequest.stage != VoidStage.available ||
              record.allowsVoidRequest) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            _VoidCard(record: record, onRequest: onRequestVoid),
          ],
        ],
      ),
    );
  }
}

class _CertifiedCopyCard extends StatelessWidget {
  const _CertifiedCopyCard({
    required this.record,
    required this.isPaying,
    required this.isRefreshing,
    required this.failure,
    required this.onRequest,
    required this.onPay,
    required this.onRefresh,
  });

  final SignedDocumentRecord record;
  final bool isPaying;
  final bool isRefreshing;
  final String? failure;
  final VoidCallback onRequest;
  final VoidCallback onPay;
  final VoidCallback onRefresh;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final CertifiedCopyRequest? ctc = record.ctc;
    final CtcStage stage = record.ctcStage;

    // **The figure is the server's, formatted here and computed nowhere.** A client that
    // worked out its own total would quote a fee the gateway then refused.
    final String? amount = ctc?.quotedFeePhp == null
        ? null
        : PhFormats.currency(ctc!.quotedFeePhp!);

    return QCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Semantics(
            header: true,
            child: Text(
              l10n.ctcSectionHeading,
              style: theme.textTheme.titleMedium,
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
          _StageLine(
            // `WN-253`'s shortfall workaround lived here: an unreported wallet balance
            // resolved to `insufficientBalance`, which rendered "your wallet has . Top up
            // to continue." beside no control to pay with. There is no wallet in this flow
            // and no shortfall to name, so the state and its workaround both went.
            text: stage.labelOf(l10n, amount: amount),
            icon: _iconFor(stage),
          ),

          // **Said plainly when the fee is invoiced, because there is no control for it.**
          // e-Snapped bills it on the ENP's or firm's behalf, so the client is told what is
          // happening rather than shown a quote with nothing to tap.
          if (stage == CtcStage.paymentDue &&
              ctc?.isClientPayable == false) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            Text(
              (ctc?.einvoiceReferenceNo ?? '').trim().isEmpty
                  ? l10n.ctcEinvoicePending
                  : l10n.ctcEinvoiceIssued(ctc!.einvoiceReferenceNo!.trim()),
              style: theme.textTheme.bodyMedium,
            ),
          ],

          // The ENP's own words, shown verbatim. A refusal a client cannot read is one
          // they cannot answer with a corrected request.
          if (stage == CtcStage.refused &&
              (ctc?.refusalReason ?? '').trim().isNotEmpty) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            Text(
              l10n.ctcRefusalReason(ctc!.refusalReason!.trim()),
              style: theme.textTheme.bodyMedium,
            ),
          ],

          if (failure case final String message?) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            Semantics(
              liveRegion: true,
              child: Text(
                message,
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: theme.colorScheme.error,
                ),
              ),
            ),
          ],

          if (record.allowsCtcPayment) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            QButton.primary(
              label: l10n.ctcPayAction,
              icon: Icons.payment_outlined,
              onPressed: isPaying ? null : onPay,
              disabledReason: isPaying ? l10n.ctcPaying : null,
              isLoading: isPaying,
              loadingLabel: l10n.ctcPaying,
              analyticsAction: 'ctc_pay_checkout',
            ),
          ],

          // **Only while somebody still owes an answer.** On a granted or refused row
          // there is nothing left to find out, and a refresh control there would invite
          // the user to keep asking a question that has been answered.
          if (record.awaitsDecision) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            QButton.secondary(
              label: l10n.commonRefresh,
              icon: Icons.refresh,
              onPressed: isRefreshing ? null : onRefresh,
              disabledReason: isRefreshing ? l10n.ctcRefreshing : null,
              isLoading: isRefreshing,
              loadingLabel: l10n.ctcRefreshing,
              analyticsAction: 'ctc_refresh_state',
            ),
          ],

          if (record.allowsCtcRequest) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            QButton.primary(
              // A first request and a request after a refusal are different acts, and the
              // label says which: "Request…" beside a refusal reason reads as though the
              // refusal had not happened.
              label: stage == CtcStage.refused
                  ? l10n.ctcRequestAgainAction
                  : l10n.ctcRequestAction,
              icon: Icons.description_outlined,
              onPressed: onRequest,
              analyticsAction: 'ctc_open_request_form',
            ),
          ],
        ],
      ),
    );
  }

  /// Icon **and** words for every state (SF-07).
  ///
  /// The states must stay tellable apart in greyscale, and the one that means "you owe
  /// money" must not be the same glyph as "we are waiting on your notary". It is no longer
  /// a wallet: the fee is settled at a gateway or billed on an invoice.
  static IconData _iconFor(CtcStage stage) => switch (stage) {
    CtcStage.available => Icons.description_outlined,
    CtcStage.awaitingQuote => Icons.schedule_outlined,
    CtcStage.paymentDue => Icons.payment_outlined,
    CtcStage.paidAwaitingGrant => Icons.schedule_outlined,
    CtcStage.granted => Icons.verified_outlined,
    CtcStage.refused => Icons.report_problem_outlined,
    CtcStage.unknown => Icons.help_outline,
  };
}

class _VoidCard extends StatelessWidget {
  const _VoidCard({required this.record, required this.onRequest});

  final SignedDocumentRecord record;
  final VoidCallback onRequest;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final VoidRequest request = record.voidRequest;

    return QCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Semantics(
            header: true,
            child: Text(
              l10n.voidSectionHeading,
              style: theme.textTheme.titleMedium,
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
          _StageLine(
            text: request.stage.labelOf(l10n),
            icon: switch (request.stage) {
              VoidStage.available => Icons.gavel_outlined,
              VoidStage.pending => Icons.schedule_outlined,
              VoidStage.voided => Icons.block_outlined,
              VoidStage.unknown => Icons.help_outline,
            },
          ),

          // Both reasons, each attributed. A pending request shows what the client asked
          // for; a voided entry shows what the notary recorded, and they are not the same
          // sentence written twice.
          if ((request.reason ?? '').trim().isNotEmpty) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            Text(
              l10n.voidYourReason(request.reason!.trim()),
              style: theme.textTheme.bodyMedium,
            ),
          ],
          if ((request.voidReason ?? '').trim().isNotEmpty) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            Text(
              l10n.voidEnpReason(request.voidReason!.trim()),
              style: theme.textTheme.bodyMedium,
            ),
          ],

          if (record.allowsVoidRequest) ...<Widget>[
            const SizedBox(height: AppSizing.destructiveNeighbourSpacing),
            QButton.destructive(
              label: l10n.voidRequestAction,
              icon: Icons.gavel_outlined,
              onPressed: onRequest,
              analyticsAction: 'void_open_request_form',
            ),
          ],
        ],
      ),
    );
  }
}

/// One state, said in words beside a glyph, announced as a single node.
///
/// A live region: the sentence is the only thing that changes when a payment lands or a
/// notary decides, and a screen-reader user would otherwise be told nothing happened.
class _StageLine extends StatelessWidget {
  const _StageLine({required this.text, required this.icon});

  final String text;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Semantics(
      liveRegion: true,
      label: text,
      excludeSemantics: true,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Icon(icon, color: theme.colorScheme.onSurfaceVariant),
          const SizedBox(width: AppSpacing.xs),
          Expanded(child: Text(text, style: theme.textTheme.bodyMedium)),
        ],
      ),
    );
  }
}
