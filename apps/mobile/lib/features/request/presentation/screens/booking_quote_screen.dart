import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The notary's price, and the two ways out of it (WIR-14, FR-REQ-06, FR-REQ-07).
///
/// **This is the screen that precedes payment**, so this is where FR-REQ-05's rule bites:
/// no full breakdown, no accept. The review step cannot enforce it — a quote does not
/// exist until the notary sends one, which cannot happen before the appointment is created
/// (`WN-078`).
class BookingQuoteScreen extends StatefulWidget {
  const BookingQuoteScreen({
    super.key,
    required this.quote,
    required this.onAccept,
    required this.onCancel,
    required this.onBack,
    this.isBusy = false,
    this.isAccepted = false,
    this.onPay,
    this.onCheckPayment,
    this.isAwaitingPayment = false,
  });

  /// Null while the notary has not quoted. Not an error — see [l10n.reqQuoteWaiting].
  final BookingQuote? quote;

  /// Called with the time the user chose, or null when none was offered.
  final void Function(DateTime? selectedSlot) onAccept;

  /// Opens the provider's checkout for a priced quote (`WN-186`). Null where payment is
  /// unavailable — the feature flag is off — and the control then says so instead.
  final void Function(DateTime? selectedSlot)? onPay;

  /// Asks the server whether the payment has landed.
  final VoidCallback? onCheckPayment;

  /// True once the checkout has been opened, so the screen offers the check rather than
  /// the pay action.
  final bool isAwaitingPayment;
  final VoidCallback onCancel;
  final VoidCallback onBack;
  final bool isBusy;
  final bool isAccepted;

  @override
  State<BookingQuoteScreen> createState() => _BookingQuoteScreenState();
}

class _BookingQuoteScreenState extends State<BookingQuoteScreen> {
  /// The time the user picked, when the notary offered any.
  DateTime? _slot;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final BookingQuote? value = widget.quote;
    final bool needsSlot = value?.requiresSlot ?? false;
    final bool slotMissing = needsSlot && _slot == null;

    /// Why Accept cannot be used, or null when it can.
    ///
    /// Every reason the control is unavailable lives here, in the order the user should be
    /// told about them: what has already happened, what is happening, then what is missing.
    final String? blocked = value == null
        ? l10n.reqQuoteWaiting
        : widget.isAccepted
        ? l10n.reqQuoteAcceptedAlready
        : widget.isBusy
        ? l10n.shellLoadingBody
        // **A priced quote is paid first** (`WN-185`, `WN-186`). The server refuses an
        // unpaid one, so the primary action becomes Pay rather than Accept — and where
        // payment cannot run at all, the control still says why instead of failing.
        : value.isPaymentRequired && widget.onPay == null
        ? l10n.reqQuotePaymentNotInApp
        // FR-REQ-06 — a price whose parts do not add up has not been shown in full, so it
        // can be queried but not accepted.
        : !value.isItemisable
        ? l10n.reqReviewFeeUnavailable
        // Refused here rather than by the server: accepting without one of the offered
        // times is a BAD_REQUEST the user cannot act on (`WN-180`).
        : slotMissing
        ? l10n.reqQuoteSlotRequired
        : null;

    /// Why Decline cannot be used, or null when it can.
    ///
    /// **Accepting settles the price, both ways** (`WN-232`). This control checked only
    /// `isBusy`, so it stayed live after the quote was accepted and paid — and the server
    /// refuses it there ("Only pending or quote-sent appointments can be declined"), so
    /// the one thing a tap could produce was an error about a decision already made.
    ///
    /// Same order as `blocked` above: what has already happened, then what is happening.
    final String? declineBlocked = widget.isAccepted
        ? l10n.reqQuoteAcceptedAlready
        : widget.isBusy
        ? l10n.shellLoadingBody
        : null;

    return QAnalyticsStep(
      flow: 'request',
      step: 'quote',
      index: 1,
      count: 1,
      child: QFormLayout(
        primaryAction: blocked == null
            ? QButton.primary(
                key: const Key('booking-quote-action'),
                label:
                    value != null &&
                        value.isPaymentRequired &&
                        widget.onPay != null
                    ? l10n.reqQuotePayAction(
                        PhFormats.currency(value.totalFeePhp),
                      )
                    : l10n.reqQuoteAccept,
                // **Accepting is its own action.** FR-REQ-06 requires the breakdown in full
                // before any payment step, and a price whose parts do not add up has not been
                // shown in full — so it cannot be accepted, only queried.
                // **One expression decides both** (`WN-184`). This was two — a condition for
                // `onPressed` and a separate ladder for `disabledReason` — and they have now
                // disagreed twice: `isAccepted` and `isBusy` disabled the control while the
                // ladder returned null, which is the SF-08 assertion, on screen, in red, at the
                // moment the user tapped Accept. Derived from a single value they cannot fall out
                // of step.
                onPressed:
                    value != null &&
                        value.isPaymentRequired &&
                        widget.onPay != null
                    ? () => widget.onPay!(_slot)
                    : () => widget.onAccept(_slot),
                analyticsAction: 'request_quote_accepted',
              )
            : _BlockedQuoteAction(
                label:
                    value != null &&
                        value.isPaymentRequired &&
                        widget.onPay != null
                    ? l10n.reqQuotePayAction(
                        PhFormats.currency(value.totalFeePhp),
                      )
                    : l10n.reqQuoteAccept,
                reason: blocked,
              ),
        secondaryAction: QButton.tertiary(
          label: l10n.reqQuoteCancel,
          // Same rule, same shape as the primary above: disabled and silent is the SF-08
          // assertion, and this control had it too (`WN-184`).
          onPressed: declineBlocked != null ? null : widget.onCancel,
          disabledReason: declineBlocked,
          analyticsAction: 'request_cancel_started',
        ),
        children: <Widget>[
          QBackControl(label: l10n.commonBack, onPressed: widget.onBack),
          const SizedBox(height: AppSpacing.xs),
          Semantics(
            header: true,
            child: Text(
              l10n.reqQuoteTitle,
              style: theme.textTheme.headlineMedium,
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          if (value == null)
            QCard(
              tone: QCardTone.tinted,
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  const QIcon(QIcons.trackStatus, size: AppSizing.iconLg),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(
                    child: Text(
                      l10n.reqQuoteWaiting,
                      style: theme.textTheme.bodyLarge,
                    ),
                  ),
                ],
              ),
            )
          else ...<Widget>[
            if (value.breakdown case final breakdown?)
              RequestFeeCard(
                key: const Key('booking-quote-fee'),
                fee: breakdown,
              ),
            // **The ENP's own lines, not a platform breakdown** (`WN-181`). A quote prices
            // each instrument; writing it into `FeeBreakdown` would add "VAT ₱0" and
            // "Processing ₱0" beside a price whose composition nobody declared.
            if (value.documentLines.isNotEmpty) ...<Widget>[
              const SizedBox(height: AppSpacing.md),
              Text(
                l10n.reqQuotePerDocumentTitle,
                style: theme.textTheme.titleMedium,
              ),
              const SizedBox(height: AppSpacing.xxs),
              QCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    for (final QuotedDocument line in value.documentLines)
                      Padding(
                        padding: const EdgeInsets.only(bottom: AppSpacing.xxs),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: <Widget>[
                            Expanded(
                              child: Text(
                                line.label,
                                style: theme.textTheme.bodyLarge,
                              ),
                            ),
                            const SizedBox(width: AppSpacing.sm),
                            Text(
                              PhFormats.currency(line.feePhp),
                              style: theme.textTheme.bodyLarge,
                            ),
                          ],
                        ),
                      ),
                  ],
                ),
              ),
            ],
            if (value.notes case final String note
                when note.trim().isNotEmpty) ...<Widget>[
              const SizedBox(height: AppSpacing.md),
              Text(l10n.reqQuoteNotesTitle, style: theme.textTheme.titleMedium),
              const SizedBox(height: AppSpacing.xxs),
              QCard(child: Text(note.trim(), style: theme.textTheme.bodyLarge)),
            ],
            if (needsSlot && !widget.isAccepted) ...<Widget>[
              const SizedBox(height: AppSpacing.md),
              Text(l10n.reqQuoteSlotsTitle, style: theme.textTheme.titleMedium),
              const SizedBox(height: AppSpacing.xxs),
              Text(l10n.reqQuoteSlotsIntro, style: theme.textTheme.bodyMedium),
              const SizedBox(height: AppSpacing.sm),
              for (final DateTime slot in value.offeredSlots)
                Padding(
                  padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                  child: QOptionTile(
                    title: PhFormats.dateTime(slot),
                    semanticLabel: PhFormats.dateTime(slot),
                    trailing: _slot == slot
                        ? const QIcon(QIcons.success)
                        : null,
                    onTap: () => setState(() => _slot = slot),
                  ),
                ),
            ],
            if (widget.isAwaitingPayment && !widget.isAccepted) ...<Widget>[
              const SizedBox(height: AppSpacing.md),
              Semantics(
                liveRegion: true,
                child: QCard(
                  tone: QCardTone.tinted,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: <Widget>[
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          const QIcon(
                            QIcons.trackStatus,
                            size: AppSizing.iconLg,
                          ),
                          const SizedBox(width: AppSpacing.sm),
                          Expanded(
                            child: Text(
                              l10n.reqQuotePayReturned,
                              style: theme.textTheme.bodyLarge,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      // **Asked, never assumed** (`WN-186`). The user pays on the
                      // provider's page and nothing tells the app when they are done;
                      // returning from the browser is evidence of leaving it, not of
                      // paying. So this asks the server.
                      QButton.secondary(
                        label: l10n.reqQuotePayCheck,
                        onPressed: widget.isBusy ? null : widget.onCheckPayment,
                        disabledReason: widget.isBusy
                            ? l10n.shellLoadingBody
                            : null,
                        analyticsAction: 'request_quote_payment_checked',
                      ),
                    ],
                  ),
                ),
              ),
            ],
            if (widget.isAccepted) ...<Widget>[
              const SizedBox(height: AppSpacing.md),
              Semantics(
                liveRegion: true,
                child: QCard(
                  tone: QCardTone.tinted,
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      const QIcon(QIcons.success, size: AppSizing.iconLg),
                      const SizedBox(width: AppSpacing.sm),
                      Expanded(
                        child: Text(
                          // The two outcomes are genuinely different and one sentence cannot
                          // cover both — the same distinction the web client draws.
                          value.isVideoMeeting
                              ? l10n.reqQuoteAcceptedVideo
                              : l10n.reqQuoteAcceptedInPerson,
                          style: theme.textTheme.bodyLarge,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ],
        ],
      ),
    );
  }
}

/// A quote that cannot be accepted is deliberately lower-weight than an available
/// decision. The local theme keeps both the disabled label and its required explanation
/// readable against the disabled control surface without changing application-wide
/// component behavior from this task-focused screen.
class _BlockedQuoteAction extends StatelessWidget {
  const _BlockedQuoteAction({required this.label, required this.reason});

  final String label;
  final String reason;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final Color readableInk = theme.colorScheme.onSurfaceVariant;
    final QSemanticColors semantic = context.semanticColors;

    return Theme(
      data: theme.copyWith(
        extensions: <ThemeExtension<dynamic>>[
          semantic.copyWith(disabledForeground: readableInk),
        ],
        outlinedButtonTheme: OutlinedButtonThemeData(
          style: theme.outlinedButtonTheme.style?.copyWith(
            foregroundColor: WidgetStatePropertyAll<Color>(readableInk),
          ),
        ),
      ),
      child: QButton.secondary(
        key: const Key('booking-quote-action'),
        label: label,
        onPressed: null,
        disabledReason: reason,
        analyticsAction: 'request_quote_accepted',
      ),
    );
  }
}

/// The confirmation after `POST /appointments` (WIR-14, FR-REQ-02).
class RequestSentScreen extends StatelessWidget {
  const RequestSentScreen({
    super.key,
    required this.request,
    required this.onDone,
  });

  final SubmittedRequest request;
  final VoidCallback onDone;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'request',
      step: 'sent',
      index: 1,
      count: 1,
      child: QFormLayout(
        primaryAction: QButton.primary(
          label: l10n.commonContinue,
          onPressed: onDone,
          analyticsAction: 'request_sent_acknowledged',
        ),
        children: <Widget>[
          QBackControl(label: l10n.commonBack, onPressed: onDone),
          const SizedBox(height: AppSpacing.xs),
          const Center(
            child: QIllustration(
              QIllustrations.requestSent,
              height: AppSizing.illustrationMd,
              semantics: QImageSemantics.decorative(),
            ),
          ),
          const SizedBox(height: AppSpacing.xl),
          Semantics(
            header: true,
            child: Text(
              l10n.reqSentTitle,
              style: theme.textTheme.headlineMedium,
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
          // Plain text, not `SelectableText`. Selectable text registers a long-press tap
          // target the height of one line, which is 25 logical pixels — below DES-20's 48,
          // and the a11y check catches it. A copy affordance would need a real 48-pixel
          // control; the reference is short enough to read aloud meanwhile.
          QCard(
            tone: QCardTone.neutral,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                const QIcon(QIcons.requests, size: AppSizing.iconMd),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Text(
                    l10n.reqSentReference(request.displayReference),
                    style: theme.textTheme.titleMedium,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
          Text(l10n.reqSentBody, style: theme.textTheme.bodyLarge),
          if (request.wasAlreadyCreated) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            QCard(
              tone: QCardTone.tinted,
              child: Text(
                l10n.reqSentAlready,
                style: theme.textTheme.bodyMedium,
              ),
            ),
          ],
        ],
      ),
    );
  }
}
