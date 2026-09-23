import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/signing_plan.dart';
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
    this.onAcceptCash,
    this.onCancelBooking,
    required this.onCancel,
    required this.onBack,
    this.isBusy = false,
    this.isAccepted = false,
    this.onPay,
    this.onCheckPayment,
    this.isAwaitingPayment = false,
    this.isChargePending = false,
    this.chargeFailureMessage,
  });

  /// Null while the notary has not quoted. Not an error — see [l10n.reqQuoteWaiting].
  ///
  /// **Its price fields may already be the real charge.** PAL-16: whenever
  /// [BookingQuote.quoteAppointmentId] is non-null, the caller is expected to have
  /// overlaid [BookingQuote.withCharge] once the meeting payment status has loaded —
  /// [isChargePending] and [chargeFailureMessage] cover the two states where it has not.
  final BookingQuote? quote;

  /// Called with the time the user chose, or null when none was offered.
  final void Function(DateTime? selectedSlot) onAccept;

  /// Accepts the quote to be settled in cash at the session (NPR-2).
  ///
  /// **Offered only where the server permits it** — `bookingQuoteCashAllowed` is in-person
  /// only, which is what [BookingQuote.allowsCashPayment] reads. Null where the caller
  /// cannot provide it, which draws no control rather than one that cannot finish.
  final void Function(DateTime? selectedSlot)? onAcceptCash;

  /// Cancels the **booked** appointment, through the server's preview (NPR-2).
  ///
  /// Distinct from [onCancel], which declines an unanswered quote and costs nothing. Null
  /// until there is a booking to cancel, which draws no control rather than one that would
  /// be refused.
  final VoidCallback? onCancelBooking;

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

  /// True while the real charge (PAL-16) is being fetched for a quote that has one
  /// (`quote.quoteAppointmentId != null`).
  ///
  /// **While this is true, [quote]'s own price fields are the ENP's figure, not the
  /// charge — never shown as if they were.** `QA-PAY-1` is the reason this exists: a
  /// client accepted a ₱500 quote and was charged ₱750, because the screen that asked for
  /// agreement never read the number it was about to bill. The caller (the route) sets
  /// this from its own fetch; the screen's job is only to refuse to guess while it is true.
  final bool isChargePending;

  /// Set when the charge fetch failed (PAL-16).
  ///
  /// **Never a reason to fall back to [quote]'s own totalFeePhp.** An unreadable charge is
  /// not evidence that the ENP's figure was the right one — it is evidence that the real
  /// number has not been read yet, which is exactly the state that produced `QA-PAY-1`'s
  /// finding. The message is the caller's own `FailureCopy` text, shown as-is.
  final String? chargeFailureMessage;

  @override
  State<BookingQuoteScreen> createState() => _BookingQuoteScreenState();
}

/// The client's word for a signer role (NPR-2).
///
/// "You" rather than "Principal": the person reading this screen is the principal, and the
/// legal term names them in a vocabulary they did not ask to learn.
String _roleLabel(AppL10n l10n, SessionSignerRole role) => switch (role) {
  SessionSignerRole.enp => l10n.reqQuoteSignerRoleEnp,
  SessionSignerRole.principal => l10n.reqQuoteSignerRolePrincipal,
  SessionSignerRole.witness => l10n.reqQuoteSignerRoleWitness,
};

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

    // PAL-16 — while the real charge is unresolved, [value]'s own price fields are the
    // ENP's figure, never the charge: nothing below this point may present them as the
    // amount that will be billed. Both only apply to a quote that actually has a charge
    // to fetch (`quoteAppointmentId != null`); a free quote sets neither and behaves
    // exactly as it always has.
    final bool awaitingCharge = widget.isChargePending;
    final bool chargeFailed = widget.chargeFailureMessage != null;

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
        // PAL-16 — the button must not commit to a price, or to whether one is even owed,
        // before the real charge has been read. This sits ahead of the
        // `isPaymentRequired` check below on purpose: that check trusts `value`'s own
        // figure, which is exactly what must not be trusted yet.
        : awaitingCharge
        ? l10n.reqQuoteCheckingTotal
        : chargeFailed
        ? widget.chargeFailureMessage
        // **A priced quote is paid first** (`WN-185`, `WN-186`). The server refuses an
        // unpaid one, so the primary action becomes Pay rather than Accept — and where
        // payment cannot run at all, the control still says why instead of failing.
        : value.isPaymentRequired && widget.onPay == null
        ? l10n.reqQuotePaymentNotInApp
        // FR-REQ-06 — a price whose parts do not add up has not been shown in full, so it
        // can be queried but not accepted.
        //
        // **The reason says what this is, not what happens next.** It used to borrow
        // REQ-1's `reqReviewFeeUnavailable` — "We'll show the full price before you pay" —
        // which is true on the review step, where a quote has simply not arrived yet. Here
        // the quote HAS arrived and is malformed: the screen is terminal, nothing
        // recalculates, and the only exit is Decline. So the borrowed sentence promised a
        // step that does not exist.
        : !value.isItemisable
        ? l10n.reqQuoteNotItemisable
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
        primaryAction: QButton.primary(
          // PAL-16 — `awaitingCharge`/`chargeFailed` gate the amount, not just whether the
          // control is enabled: `blocked` already disables it in both cases, but the
          // *label* is a separate render and would still show `value.totalFeePhp` — the
          // ENP's figure — if it were not gated here too. Falling back to the plain
          // Accept wording never states a number, so there is nothing on screen to be
          // wrong about while the real charge is unresolved.
          label:
              value != null &&
                  !awaitingCharge &&
                  !chargeFailed &&
                  value.isPaymentRequired &&
                  widget.onPay != null
              ? l10n.reqQuotePayAction(PhFormats.currency(value.totalFeePhp))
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
          onPressed: blocked != null
              ? null
              : (value != null &&
                    value.isPaymentRequired &&
                    widget.onPay != null)
              ? () => widget.onPay!(_slot)
              : () => widget.onAccept(_slot),
          disabledReason: blocked,
          analyticsAction: 'request_quote_accepted',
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
              child: Text(
                l10n.reqQuoteWaiting,
                style: theme.textTheme.bodyLarge,
              ),
            )
          else ...<Widget>[
            // PAL-16 — neither of these two states may show `value.totalFeePhp`: it is
            // the ENP's figure, and both exist precisely because that figure is not the
            // charge. They take priority over the ordinary breakdown/total rendering
            // below, which trusts `value` completely.
            if (awaitingCharge)
              QCard(
                tone: QCardTone.tinted,
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: <Widget>[
                    const SizedBox(
                      width: AppSizing.iconSm,
                      height: AppSizing.iconSm,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    Expanded(
                      child: Text(
                        l10n.reqQuoteCheckingTotal,
                        style: theme.textTheme.bodyLarge,
                      ),
                    ),
                  ],
                ),
              )
            else if (widget.chargeFailureMessage case final String message)
              QCard(
                tone: QCardTone.tinted,
                child: Text(message, style: theme.textTheme.bodyLarge),
              )
            else if (value.breakdown case final breakdown?)
              RequestFeeCard(fee: breakdown)
            else
              // **The price, as one figure.** `RequestFeeCard` is the only total-bearing
              // card on this screen and it needs a `FeeBreakdown`, which an ENP quote
              // deliberately does not carry (`WN-181`). So on the ordinary ENP path the
              // screen said "Your price" and "Accept this price" without ever printing
              // one: the user was shown per-document lines and left to add them up. Two
              // lines are easy to total mentally; ten are not.
              //
              // Same words and same shape as `RequestFeeCard`'s own total block, because
              // a second vocabulary for "total" is how two screens start disagreeing.
              // **Without its "Everything is included" line**, which is a claim about
              // composition that `WN-181` is precisely about not making here.
              QCard(
                tone: QCardTone.tinted,
                child: Semantics(
                  label:
                      '${l10n.reqReviewTotal}: '
                      '${PhFormats.currency(value.totalFeePhp)}',
                  excludeSemantics: true,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(
                        l10n.reqReviewTotal,
                        style: theme.textTheme.titleMedium,
                      ),
                      const SizedBox(height: AppSpacing.xxs),
                      Text(
                        PhFormats.currency(value.totalFeePhp),
                        style: theme.textTheme.headlineMedium?.copyWith(
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            // **Cancelling the booking** (NPR-2). Appears once the quote is accepted,
            // which is when an appointment exists to cancel. The preview and its financial
            // consequence live in the sheet, because the numbers are the server's.
            if (widget.onCancelBooking != null) ...<Widget>[
              const SizedBox(height: AppSpacing.md),
              QButton.tertiary(
                label: l10n.apptCancelAction,
                onPressed: widget.isBusy ? null : widget.onCancelBooking,
                disabledReason: widget.isBusy ? l10n.shellLoadingBody : null,
                analyticsAction: 'appointment_cancel_started',
              ),
            ],

            // **Cash, where the server allows it** (NPR-2). `bookingQuoteCashAllowed` is
            // in-person only; a remote or hybrid quote is refused outright by `acceptQuote`,
            // so the control is absent rather than disabled. Web offers the same action on
            // the same condition.
            //
            // In the body rather than as a second footer action: the footer already carries
            // Pay and Decline, and a third equally-weighted button there would make the
            // choice look like three ways out rather than two ways to pay.
            if (value.allowsCashPayment &&
                value.isPaymentRequired &&
                widget.onAcceptCash != null) ...<Widget>[
              const SizedBox(height: AppSpacing.md),
              QCard(
                tone: QCardTone.tinted,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      l10n.reqQuoteAcceptCashDetail(
                        PhFormats.currency(value.totalFeePhp),
                      ),
                      style: theme.textTheme.bodyMedium,
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    QButton.secondary(
                      label: l10n.reqQuoteAcceptCash,
                      // Blocked for the same reasons Accept is, minus the payment ones:
                      // cash is the answer to those. A missing slot still blocks it.
                      onPressed:
                          widget.isAccepted || widget.isBusy || slotMissing
                          ? null
                          : () => widget.onAcceptCash!(_slot),
                      disabledReason: widget.isAccepted
                          ? l10n.reqQuoteAcceptedAlready
                          : widget.isBusy
                          ? l10n.shellLoadingBody
                          : slotMissing
                          ? l10n.reqQuoteSlotRequired
                          : null,
                      analyticsAction: 'request_quote_accepted_cash',
                    ),
                  ],
                ),
              ),
            ],

            // **Who signs, and when** (NPR-2). The ENP sets the signing mode, the signer
            // count, each role and each signer's own scheduled time when it sends the
            // quote. A quote that showed only a total and a list of times left a principal
            // unaware that two other people were expected, or that their own slot was an
            // hour after everyone else's.
            if (value.plan.isStated) ...<Widget>[
              const SizedBox(height: AppSpacing.md),
              Text(
                l10n.reqQuoteSigningTitle,
                style: theme.textTheme.titleMedium,
              ),
              const SizedBox(height: AppSpacing.xxs),
              QCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    if (value.plan.signingMode case final SigningMode mode) ...<Widget>[
                      Text(
                        switch (mode) {
                          SigningMode.live => l10n.reqQuoteSigningModeLive,
                          SigningMode.preSigned =>
                            l10n.reqQuoteSigningModePreSigned,
                        },
                        style: theme.textTheme.bodyMedium,
                      ),
                      const SizedBox(height: AppSpacing.xs),
                    ],
                    if (value.plan.expectedSignerCount case final int count) ...<Widget>[
                      Text(
                        l10n.reqQuoteSignerCount(count),
                        style: theme.textTheme.bodyMedium,
                      ),
                      const SizedBox(height: AppSpacing.xs),
                    ],
                    // **Every slot, at its own time** (NPR-2). Collapsing distinct times to
                    // one is the thing this row exists to prevent.
                    for (final SessionSignerSlot slot in value.plan.slots)
                      Padding(
                        padding: const EdgeInsets.only(bottom: AppSpacing.xxs),
                        child: Text(
                          l10n.reqQuoteSignerSlot(
                            _roleLabel(l10n, slot.role),
                            PhFormats.dateTime(slot.scheduledAt),
                          ),
                          style: theme.textTheme.bodyMedium,
                        ),
                      ),
                    // The roles alone, when the ENP stated them without schedules.
                    if (value.plan.slots.isEmpty)
                      for (final SessionSignerRole role in value.plan.roles)
                        Padding(
                          padding: const EdgeInsets.only(bottom: AppSpacing.xxs),
                          child: Text(
                            _roleLabel(l10n, role),
                            style: theme.textTheme.bodyMedium,
                          ),
                        ),
                    if (value.plan.hasSplitSchedules) ...<Widget>[
                      const SizedBox(height: AppSpacing.xs),
                      Text(
                        l10n.reqQuoteSchedulesSplit,
                        style: theme.textTheme.bodyMedium,
                      ),
                    ],
                  ],
                ),
              ),
            ],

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
                    trailing: _slot == slot ? const Icon(Icons.check) : null,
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
                      Text(
                        l10n.reqQuotePayReturned,
                        style: theme.textTheme.bodyLarge,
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
                  child: Text(
                    // The two outcomes are genuinely different and one sentence cannot
                    // cover both — the same distinction the web client draws.
                    value.isVideoMeeting
                        ? l10n.reqQuoteAcceptedVideo
                        : l10n.reqQuoteAcceptedInPerson,
                    style: theme.textTheme.bodyLarge,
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
          Text(
            l10n.reqSentReference(request.displayReference),
            style: theme.textTheme.titleMedium,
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
