import 'dart:async';

import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/payment/domain/external_payment.dart';
import 'package:mobile/features/payment/presentation/widgets/proof_of_payment_sheet.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/presentation/widgets/booking_quote_content.dart';
import 'package:mobile/features/request/presentation/widgets/quote_expiry_card.dart';
import 'package:mobile/shared/widgets/widgets.dart';

export 'package:mobile/features/request/presentation/widgets/request_sent_screen.dart';

/// Which of this screen's acts is in flight (`WN-243`).
///
/// **One boolean could not say which.** The screen took a single `isBusy`, so tapping Pay
/// greyed out Decline as well, and both controls explained themselves with
/// `shellLoadingBody` — "we're getting this ready for you", which is the sentence for a
/// screen that is loading, not for an act the user has just taken. Naming the act lets the
/// control the user tapped show its own progress (SF-30) and lets its neighbours say what
/// they are waiting for (SF-08).
enum QuoteAction {
  pay,
  accept,

  /// Accepting to settle in cash — its own value because it is its own control, and a
  /// spinner has to appear on the one that was tapped.
  acceptCash,
  checkPayment,
  decline,
  cancelBooking,

  /// Recording how the client will pay a quote the notary left open (#1186).
  chooseChannel,
}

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
    this.busyAction,
    this.isAccepted = false,
    this.onPay,
    this.onCheckPayment,
    this.isAwaitingPayment = false,
    this.onAcceptCash,
    this.onCancelBooking,
    this.isChargePending = false,
    this.chargeFailureMessage,
    this.onQuoteExpired,
    this.onSelectPaymentChannel,
    this.inSheet = false,
    this.directConfirmed = false,
    this.sessionStarted = false,
    this.bookingStatus,
    this.onJoinRen,
    this.directPayment,
    this.onSubmitProof,
    this.directAmountDuePhp,
  });

  /// The notary's direct-payment details and the state of the client's proof, when the
  /// quote is paid directly to the notary (GCash, Maya, bank transfer) and is still
  /// unpaid. Null otherwise, which keeps the screen as it was.
  final ExternalQuotePayment? directPayment;

  /// Opens the "Submit proof of payment" sheet. Null where the caller cannot submit.
  final VoidCallback? onSubmitProof;

  /// amountDuePhp of the charge, what is still owed after any token credit. Null falls
  /// back to the quote total, as web's panel does.
  final int? directAmountDuePhp;

  /// Records the client's choice of how to pay, when the notary left it open (#1186).
  ///
  /// Shown only while [BookingQuote.needsPaymentChannelChoice] holds; until a method is
  /// chosen there is nothing to pay or accept, so the choice replaces those controls.
  /// Null where the caller cannot record one, which keeps the older controls.
  final void Function(QuotePaymentChannel channel)? onSelectPaymentChannel;

  /// VD-29 redesign: drawn inside the Review quote bottom sheet (handle, title, X)
  /// instead of the full page (back arrow and brand).
  final bool inSheet;

  /// VD-29: the notary confirmed the client's direct payment (the charge's `paid`, or
  /// the review request `approved`). Shows the Payment confirmed card and the guide.
  final bool directConfirmed;

  /// VD-29: the booked appointment is `in_session`: the notary started the REN.
  final bool sessionStarted;

  /// VD-29: the booked appointment's status (GET /appointments/{id}). Join session
  /// is enabled only while it is `in_session`.
  final String? bookingStatus;

  /// Opens the session lobby. Null where the caller cannot navigate.
  final VoidCallback? onJoinRen;

  /// Called once when [BookingQuote.expiresAt] passes with the quote unpaid (FLOW-3).
  final VoidCallback? onQuoteExpired;

  /// Accepts the quote to be settled in cash at the session (NPR-2).
  ///
  /// **Offered only where the server permits it** — `bookingQuoteCashAllowed` is
  /// in-person only. Null where the caller cannot provide it, which draws no control
  /// rather than one that cannot finish.
  final void Function(DateTime? selectedSlot)? onAcceptCash;

  /// Cancels the **booked** appointment, through the server's preview (NPR-2).
  ///
  /// Distinct from [onCancel], which declines an unanswered quote and costs nothing.
  /// Null until there is a booking to cancel.
  final VoidCallback? onCancelBooking;

  /// Whether the real charge is still being read from the server.
  ///
  /// **While this is true, [quote]'s own price fields are the ENP's figure, not the
  /// charge — never shown as if they were.** `QA-PAY-1` is why this exists: a client
  /// accepted a PHP 500 quote and was billed PHP 750, because the screen that asked for
  /// agreement never read the number it was about to charge.
  final bool isChargePending;

  /// Set when the charge fetch failed (PAL-16).
  ///
  /// **Never a reason to fall back to [quote]'s own totalFeePhp.** An unreadable charge
  /// is not evidence that the ENP's figure was right — it is evidence the real number
  /// has not been read, which is exactly the state that produced `QA-PAY-1`.
  final String? chargeFailureMessage;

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

  /// Whether **something** is in flight. Kept for callers that cannot say which act.
  ///
  /// With [busyAction] set this is redundant — the screen derives it — and with only this
  /// set the screen falls back to the old behaviour: every control disabled, none of them
  /// claiming to know what is happening.
  final bool isBusy;

  /// The act in flight, when the caller knows which (`WN-243`).
  final QuoteAction? busyAction;

  final bool isAccepted;

  @override
  State<BookingQuoteScreen> createState() => _BookingQuoteScreenState();
}

class _BookingQuoteScreenState extends State<BookingQuoteScreen> {
  /// The time the user picked, when the notary offered any.
  DateTime? _slot;

  /// The time accepting sends: the one picked, or the only one offered.
  DateTime? get _chosenSlot => _slot ?? widget.quote?.soleSlot;

  /// The client's tick on a hybrid session's signing setup (SHIP-17). Never starts
  /// ticked: the server asks the client to confirm it, so the phone cannot.
  bool _hybridConfirmed = false;

  /// The way to pay the client has picked but not yet sent (#1186).
  QuotePaymentChannel? _pickedChannel;

  /// The picked channel when it is still offered, else the first one offered.
  QuotePaymentChannel? get _channel {
    final List<QuotePaymentChannel> offered = <QuotePaymentChannel>[
      for (final QuotePaymentChannel c
          in widget.quote?.availablePaymentChannels ??
              const <QuotePaymentChannel>[])
        if (paymongoEnabledForClients || c != QuotePaymentChannel.paymongo) c,
    ];
    final QuotePaymentChannel? picked = _pickedChannel;
    if (picked != null && offered.contains(picked)) return picked;
    return offered.isEmpty ? null : offered.first;
  }

  /// Whether this screen is asking how the client will pay.
  /// The quote as priced for the method picked while the client is choosing: the
  /// processing fee only for AltPayNet online payment (BookingQuote.breakdownFor).
  BookingQuote? get _shownQuote {
    final BookingQuote? q = widget.quote;
    if (q == null || !_choosingChannel) return q;
    final FeeBreakdown? fee = q.breakdownFor(_channel);
    if (identical(fee, q.breakdown)) return q;
    return q.withBreakdown(fee, q.totalFor(_channel));
  }

  bool get _choosingChannel =>
      !widget.isAccepted &&
      widget.onSelectPaymentChannel != null &&
      (widget.quote?.needsPaymentChannelChoice ?? false);

  /// What a control says while it is working (SF-30).
  ///
  /// **The sentence names the act, not the screen.** All five used to share
  /// `shellLoadingBody` — "we're getting this ready for you" — printed in grey under a
  /// control the user had just tapped, which tells them neither what is happening nor that
  /// their tap registered.
  String _working(QuoteAction action, AppL10n l10n) => switch (action) {
    QuoteAction.pay => l10n.reqQuotePayOpening,
    QuoteAction.accept || QuoteAction.acceptCash => l10n.reqQuoteAcceptWorking,
    QuoteAction.checkPayment => l10n.reqQuotePayChecking,
    QuoteAction.decline => l10n.reqQuoteDeclining,
    QuoteAction.cancelBooking => l10n.reqQuoteCancelBookingWorking,
    QuoteAction.chooseChannel => l10n.reqQuoteChannelWorking,
  };

  /// Says the booking went through, at the moment it does (CON-DEV-15).
  ///
  /// The accepted card is a live region, but Android speaks a live region only when its
  /// text changes, not when it first appears, so TalkBack said nothing when the card
  /// arrived (CON-21 step 3, 2026-10-09). Only on the transition: reopening a quote that
  /// was accepted earlier is not news.
  @override
  void didUpdateWidget(BookingQuoteScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    final BookingQuote? value = widget.quote;
    if (oldWidget.isAccepted || !widget.isAccepted || value == null) return;
    final String message = bookingQuoteAcceptedMessage(
      context.l10n,
      value,
      _slot,
    );
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) unawaited(QSemantics.announce(context, message));
    });
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final BookingQuote? value = _shownQuote;
    final bool consultation = value?.purpose == AppointmentPurpose.consultation;

    final QuoteAction? running = widget.busyAction;

    /// A caller that says only "busy" keeps the behaviour it had: everything disabled, and
    /// the one sentence that does not pretend to know which act is in flight.
    final bool busyUnnamed = widget.isBusy && running == null;

    /// Why a control that is **not** the one running is unavailable, or null when nothing
    /// is running (SF-08).
    final String? elsewhere = busyUnnamed
        ? l10n.shellLoadingBody
        : running == null
        ? null
        : _working(running, l10n);

    /// The pinned action area, in whichever of its two shapes applies.
    ///
    /// **One expression decides every control's state** (`WN-184`'s rule). That ticket
    /// came from `onPressed` and `disabledReason` being computed separately and
    /// disagreeing; this keeps going — the label, the handler, the spinner and the reason
    /// are all resolved together, per control, from the same facts.
    final bool proofWaiting =
        !widget.directConfirmed &&
        widget.directPayment?.proofStatus == ExternalProofStatus.submitted;
    final bool afterProof = widget.directConfirmed || proofWaiting;
    final ({Widget primary, Widget? secondary}) actions = afterProof
        ? _afterProofActions(l10n, running: running, elsewhere: elsewhere)
        : widget.isAccepted
        ? _settledActions(l10n, running: running, elsewhere: elsewhere)
        : _decidingActions(l10n, running: running, elsewhere: elsewhere);
    // Side by side only in the Review quote sheet; the full page keeps the
    // stacked layout the tablet width check measures.
    final bool sideBySide =
        widget.inSheet &&
        (!widget.isAccepted || afterProof) &&
        actions.secondary != null;

    return QAnalyticsStep(
      flow: 'request',
      step: 'quote',
      index: 1,
      count: 1,
      child: SafeArea(
        bottom: false,
        child: Column(
          children: <Widget>[
            if (widget.inSheet)
              _SheetHeader(onClose: widget.onBack)
            else
              Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: AppLayout.pageGutter,
                ),
                child: Row(
                  children: <Widget>[
                    QBackControl(
                      label: l10n.commonBack,
                      onPressed: widget.onBack,
                      showLabel: false,
                    ),
                    // Centred on the page rather than on what is left of it, so the back
                    // control's width is held again on the far side.
                    Expanded(
                      child: Center(
                        child: QBrandLockup(
                          height: AppSizing.brandLockupHeight,
                          semantics: QImageSemantics.informative(l10n.appTitle),
                        ),
                      ),
                    ),
                    const SizedBox(width: AppSizing.minTouchTarget),
                  ],
                ),
              ),
            Expanded(
              child: QFormLayout(
                pinActionsToBottom: widget.inSheet,
                primaryAction: sideBySide
                    ? Row(
                        key: const Key('booking-quote-actions-row'),
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          Expanded(child: actions.secondary!),
                          const SizedBox(width: AppSpacing.sm),
                          Expanded(child: actions.primary),
                        ],
                      )
                    : actions.primary,
                secondaryAction: sideBySide ? null : actions.secondary,
                children: <Widget>[
                  if (proofWaiting) ...<Widget>[
                    const _WaitingForConfirmationCard(),
                    const SizedBox(height: AppSpacing.sm),
                  ],
                  if (widget.directConfirmed) ...<Widget>[
                    const _PaymentConfirmedCard(),
                    const SizedBox(height: AppSpacing.sm),
                    const _WaitingForSessionCard(),
                    const SizedBox(height: AppSpacing.sm),
                  ],
                  if (!widget.inSheet) ...<Widget>[
                    Text(
                      consultation ? l10n.reqEyebrowNeutral : l10n.reqEyebrow,
                      style: theme.textTheme.labelLarge?.copyWith(
                        color: theme.colorScheme.primary,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.xxs),
                    Semantics(
                      header: true,
                      child: Text(
                        widget.isAccepted
                            ? l10n.reqQuoteTitleAccepted
                            : l10n.reqQuoteTitle,
                        style: theme.textTheme.displaySmall,
                      ),
                    ),
                  ],
                  // FLOW-3: the server cancels an unpaid priced quote after 30 minutes.
                  if (value?.expiresAt case final DateTime expiresAt
                      when !widget.isAccepted && !value!.isPaid) ...<Widget>[
                    QuoteExpiryCard(
                      expiresAt: expiresAt,
                      onExpired: widget.onQuoteExpired,
                    ),
                    const SizedBox(height: AppSpacing.sm),
                  ],
                  BookingQuoteContent(
                    outlinedFees: widget.inSheet,
                    quote: value,
                    selectedSlot: _slot,
                    isAccepted: widget.isAccepted,
                    isAwaitingPayment: widget.isAwaitingPayment,
                    onSlotSelected: (DateTime slot) =>
                        setState(() => _slot = slot),
                    hybridConfirmed: _hybridConfirmed,
                    onHybridConfirmed: (bool value) =>
                        setState(() => _hybridConfirmed = value),
                  ),
                  if (widget.directPayment
                      case final ExternalQuotePayment direct
                      when !widget.isAccepted &&
                          !_choosingChannel &&
                          !value!.isPaid) ...<Widget>[
                    const SizedBox(height: AppSpacing.sm),
                    QuoteDirectPaymentDetails(
                      payment: direct,
                      amountText: PhFormats.currency(
                        widget.directAmountDuePhp ?? value.totalFeePhp,
                      ),
                    ),
                  ],
                  if (_choosingChannel) ...<Widget>[
                    const SizedBox(height: AppSpacing.sm),
                    _PaymentChannelChoice(
                      offered: value!.availablePaymentChannels,
                      selected: _channel,
                      enabled: running == null && !busyUnnamed,
                      consultation:
                          value.purpose == AppointmentPurpose.consultation,
                      onSelected: (QuotePaymentChannel channel) =>
                          setState(() => _pickedChannel = channel),
                    ),
                  ],
                  // FLOW-6: who to contact after paying, as web's quote notice says.
                  if (value?.secretaryContact case final String contact
                      when value!.totalFeePhp > 0) ...<Widget>[
                    const SizedBox(height: AppSpacing.sm),
                    Text(
                      l10n.reqQuoteSecretaryContact(contact),
                      key: const Key('quote-secretary-contact'),
                      style: theme.textTheme.bodyMedium,
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  /// VD-29: from proof submission on: Cancel (the appointment cancel flow) on the
  /// left and Join session on the right. There is no Check again; the socket and
  /// the 10 s poll update the sheet.
  ({Widget primary, Widget? secondary}) _afterProofActions(
    AppL10n l10n, {
    required QuoteAction? running,
    required String? elsewhere,
  }) {
    final bool cancelling =
        running == QuoteAction.cancelBooking || running == QuoteAction.decline;
    // Joinable is the appointment `in_session`, as the documents list's Join now
    // (PlainStatus.sessionLive). Before confirmation, or once closed, disabled.
    final bool joinable =
        widget.directConfirmed &&
        (widget.bookingStatus ?? (widget.sessionStarted ? 'in_session' : null)) ==
            'in_session' &&
        widget.onJoinRen != null;
    final VoidCallback? cancel = widget.onCancelBooking;
    return (
      primary: _PillPrimaryButton(
        key: const Key('booking-quote-join-session'),
        label: l10n.reqQuoteJoinSession,
        onPressed: joinable && elsewhere == null ? widget.onJoinRen : null,
        disabledReason: joinable ? elsewhere : null,
      ),
      secondary: _DeclineButton(
        key: const Key('booking-quote-cancel'),
        label: l10n.commonCancel,
        onPressed: cancel != null && (cancelling || elsewhere == null)
            ? cancel
            : null,
        isLoading: cancelling,
        loadingLabel: cancelling ? l10n.reqQuoteCancelBookingWorking : null,
        disabledReason: cancelling ? null : elsewhere,
        analyticsAction: 'request_booking_cancel_started',
      ),
    );
  }

  /// The action area once the price is settled (`WN-243`).
  ///
  /// **The two controls that acted are gone, not greyed.** Accepting settles the price both
  /// ways (`WN-232`), so Pay and Decline are no longer acts this screen can perform — and a
  /// dead button labelled "Pay ₱500" with "you've already accepted this price" under it
  /// spends the one reachable region of the screen describing what cannot happen. What can
  /// happen goes there instead: carry on, or cancel the booking (NPR-2, SF-24) — the second
  /// of which this screen has always taken a callback for and never drawn.
  ({Widget primary, Widget? secondary}) _settledActions(
    AppL10n l10n, {
    required QuoteAction? running,
    required String? elsewhere,
  }) {
    final bool cancelling = running == QuoteAction.cancelBooking;
    return (
      primary: QButton.primary(
        key: const Key('booking-quote-done'),
        label: l10n.commonContinue,
        onPressed: elsewhere == null ? widget.onBack : null,
        disabledReason: elsewhere,
        analyticsAction: 'request_quote_settled_continue',
      ),
      secondary: widget.onCancelBooking == null
          ? null
          : QButton.secondary(
              key: const Key('booking-quote-cancel-booking'),
              label: l10n.reqQuoteCancelBooking,
              // Non-null while it is the control working: `isLoading` makes it inert, which
              // is what draws the spinner instead of a grey rectangle.
              onPressed: cancelling || elsewhere == null
                  ? widget.onCancelBooking
                  : null,
              isLoading: cancelling,
              loadingLabel: cancelling
                  ? l10n.reqQuoteCancelBookingWorking
                  : null,
              // The working sentence belongs on the control doing the work, and that is
              // this one — so it is announced as its loading label, not as a reason it
              // cannot be used.
              disabledReason: cancelling ? null : elsewhere,
              analyticsAction: 'request_booking_cancel_started',
            ),
    );
  }

  /// The action area while the price is still the user's to answer (`WN-243`).
  ///
  /// Three controls at most, in weight order: the one thing to do next, the cash
  /// alternative where the server allows one, and the way out.
  ({Widget primary, Widget? secondary}) _decidingActions(
    AppL10n l10n, {
    required QuoteAction? running,
    required String? elsewhere,
  }) {
    if (_choosingChannel) {
      return _channelActions(l10n, running: running, elsewhere: elsewhere);
    }
    if (widget.directPayment case final ExternalQuotePayment direct
        when widget.onSubmitProof != null && !(widget.quote?.isPaid ?? true)) {
      return _directPaymentActions(
        l10n,
        direct,
        running: running,
        elsewhere: elsewhere,
      );
    }
    final BookingQuote? value = widget.quote;
    final bool slotMissing =
        (value?.requiresSlot ?? false) && _chosenSlot == null;
    // The server refuses to accept or take payment for a hybrid session until the client
    // confirms its signing setup ("Confirm your signing setup before accepting or paying
    // the quote."), so the phone says so instead of making the round trip.
    final bool hybridUnconfirmed =
        (value?.hybridSetupNeedsConfirmation ?? false) && !_hybridConfirmed;
    // **A paid quote is never offered Pay again** (PAL-81). Its one remaining act is to
    // accept, which the route sends as paid online.
    final bool paysOnline =
        value != null &&
        value.isPaymentRequired &&
        !value.isPaid &&
        widget.onPay != null;

    /// **After the checkout, the main action is the check** (`WN-243`).
    ///
    /// Returning from the browser used to leave "Pay ₱500" as the primary — the act the
    /// user had just performed — while the control that could finish the booking sat in a
    /// card further down the scroll. The one thing left to do is ask the server whether the
    /// money landed, so that is the pinned action.
    final bool checkFirst =
        widget.isAwaitingPayment && widget.onCheckPayment != null;

    final QuoteAction act = checkFirst
        ? QuoteAction.checkPayment
        : paysOnline
        ? QuoteAction.pay
        : QuoteAction.accept;

    final String label = switch (act) {
      QuoteAction.checkPayment => l10n.reqQuotePayCheck,
      QuoteAction.pay => l10n.reqQuotePayAction(
        PhFormats.currency(value!.totalFeePhp),
      ),
      _ => l10n.reqQuoteAccept,
    };

    final VoidCallback? run = switch (act) {
      QuoteAction.checkPayment => widget.onCheckPayment,
      QuoteAction.pay => () => widget.onPay!(_chosenSlot),
      _ => () => widget.onAccept(_chosenSlot),
    };

    /// **QA-PAY-1 — never agree to a number we have not read**, and never by disabling.
    ///
    /// While the real charge is still being fetched the figure on screen is the ENP's, and
    /// accepting it is how a PHP 500 quote became a PHP 750 bill. The control is therefore
    /// unusable — but as a control that is *working*, which is what it is doing, rather
    /// than as a dead one under the app's generic loading sentence.
    final bool reading = widget.isChargePending && value != null;

    /// **The forward chain is one act to the user.** Paying opens a checkout, the checkout
    /// is checked, and the check confirms the booking — three server calls the client makes
    /// in sequence from a single tap. The primary therefore stays a working control through
    /// all three, with its label naming the step it is on, rather than flickering between a
    /// spinner and a dead button. Cash, declining and cancelling are the sibling acts: each
    /// of those disables this one and says so.
    const Set<QuoteAction> forward = <QuoteAction>{
      QuoteAction.pay,
      QuoteAction.accept,
      QuoteAction.checkPayment,
    };
    final bool working = running != null && forward.contains(running);
    final bool busy = working || reading;

    /// Why the primary cannot be used, or null when it can.
    ///
    /// Order: what is missing before anything can happen, then what else is in flight,
    /// then what the price itself refuses.
    final String? blocked = value == null
        ? l10n.reqQuoteWaiting
        : busy
        ? null
        : elsewhere ??
              (widget.chargeFailureMessage != null
                  ? widget.chargeFailureMessage!
                  // **A priced quote is paid first** (`WN-185`, `WN-186`). The server refuses an
                  // unpaid one, so the primary becomes Pay rather than Accept — and where payment
                  // cannot run at all, the control says why instead of failing.
                  : value.isPaymentRequired &&
                        !value.isPaid &&
                        widget.onPay == null
                  // A direct-payment quote is payable in this app; the only thing that
                  // stops it is the payments module being switched off.
                  ? (value.paysDirectly
                        ? l10n.payExtPaused
                        : l10n.reqQuotePaymentNotInApp)
                  // FR-REQ-06 — a price whose parts do not add up has not been shown in full, so it
                  // can be queried but not accepted.
                  : !value.isItemisable
                  ? l10n.reqReviewFeeUnavailable
                  // Refused here rather than by the server: accepting without one of the offered
                  // times is a BAD_REQUEST the user cannot act on (`WN-180`).
                  : slotMissing
                  ? l10n.reqQuoteSlotRequired
                  : hybridUnconfirmed
                  ? l10n.reqQuoteHybridConfirmFirst
                  : null);

    final Widget primary = blocked != null
        ? _BlockedQuoteAction(label: label, reason: blocked)
        : _PillPrimaryButton(
            key: const Key('booking-quote-action'),
            label: label,
            onPressed: run,
            isLoading: busy,
            loadingLabel: working
                ? _working(running, l10n)
                : reading
                ? l10n.reqQuoteReadingAmount
                : null,
          );

    /// Why a lower-weight control is unavailable, or null when it is not.
    ///
    /// Cash settles the same price, so everything that blocks agreeing to the figure
    /// blocks this too — the charge still being read included.
    final String? cashBlocked =
        elsewhere ??
        (reading
            ? l10n.reqQuoteReadingAmount
            : slotMissing
            ? l10n.reqQuoteSlotRequired
            : hybridUnconfirmed
            ? l10n.reqQuoteHybridConfirmFirst
            : null);

    final List<Widget> lower = <Widget>[];
    if (widget.onAcceptCash case final void Function(DateTime?) cash
        when value != null &&
            value.allowsCashPayment &&
            value.totalFeePhp > 0) {
      final bool paying = running == QuoteAction.acceptCash;
      lower.add(
        QButton.secondary(
          key: const Key('booking-quote-cash'),
          label: l10n.reqQuoteAcceptCash,
          onPressed: paying || cashBlocked == null
              ? () => cash(_chosenSlot)
              : null,
          isLoading: paying,
          loadingLabel: paying ? l10n.reqQuoteAcceptWorking : null,
          disabledReason: paying ? null : cashBlocked,
          analyticsAction: 'request_quote_accepted_cash',
        ),
      );
    }

    /// **The way out stays open until the price is settled** (`WN-232`).
    ///
    /// Declining needs no slot, no readable charge and no payment — only that nothing else
    /// is already in flight.
    final bool declining = running == QuoteAction.decline;
    lower.add(
      _DeclineButton(
        key: const Key('booking-quote-decline'),
        label: l10n.reqQuoteCancel,
        onPressed: declining || elsewhere == null ? widget.onCancel : null,
        isLoading: declining,
        loadingLabel: declining ? l10n.reqQuoteDeclining : null,
        disabledReason: declining ? null : elsewhere,
        analyticsAction: 'request_cancel_started',
      ),
    );

    return (
      primary: primary,
      secondary: lower.length == 1
          ? lower.single
          : Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                lower.first,
                const SizedBox(height: AppSpacing.xs),
                lower.last,
              ],
            ),
    );
  }
}

extension on _BookingQuoteScreenState {
  /// The action area for a quote paid directly to the notary: "Submit proof of payment"
  /// (or "Submit new proof of payment" after a rejection) opens the proof sheet; once a
  /// proof is in, the primary becomes "Check again" while the notary confirms. Declining
  /// stays open, as before the price is settled.
  ({Widget primary, Widget? secondary}) _directPaymentActions(
    AppL10n l10n,
    ExternalQuotePayment direct, {
    required QuoteAction? running,
    required String? elsewhere,
  }) {
    final BookingQuote? value = widget.quote;
    final bool reading = widget.isChargePending && value != null;
    final bool hybridUnconfirmed =
        (value?.hybridSetupNeedsConfirmation ?? false) && !_hybridConfirmed;
    final bool slotMissing =
        (value?.requiresSlot ?? false) && _chosenSlot == null;
    final String? blocked = reading
        ? l10n.reqQuoteReadingAmount
        : elsewhere ??
              (slotMissing
                  ? l10n.reqQuoteSlotRequired
                  : hybridUnconfirmed
                  ? l10n.reqQuoteHybridConfirmFirst
                  : null);
    final Widget primary;
    if (blocked != null) {
      primary = _BlockedQuoteAction(
        label: direct.proofStatus == ExternalProofStatus.rejected
            ? l10n.proofSheetResubmit
            : l10n.payExtSubmit,
        reason: blocked,
      );
    } else {
      primary = _PillPrimaryButton(
        key: const Key('booking-quote-submit-proof'),
        label: direct.proofStatus == ExternalProofStatus.rejected
            ? l10n.proofSheetResubmit
            : l10n.payExtSubmit,
        onPressed: widget.onSubmitProof,
      );
    }
    final bool declining = running == QuoteAction.decline;
    return (
      primary: primary,
      secondary: _DeclineButton(
        key: const Key('booking-quote-decline'),
        label: l10n.reqQuoteCancel,
        onPressed: declining || elsewhere == null ? widget.onCancel : null,
        isLoading: declining,
        loadingLabel: declining ? l10n.reqQuoteDeclining : null,
        disabledReason: declining ? null : elsewhere,
        analyticsAction: 'request_cancel_started',
      ),
    );
  }

  /// The action area while the client still has to choose how to pay (#1186).
  ///
  /// Continue records the choice; the route then re-reads the quote and its charge, and
  /// this screen draws the controls for the method the server now holds. Declining stays
  /// open, as it does everywhere before the price is settled (`WN-232`).
  ({Widget primary, Widget? secondary}) _channelActions(
    AppL10n l10n, {
    required QuoteAction? running,
    required String? elsewhere,
  }) {
    final bool saving = running == QuoteAction.chooseChannel;
    final bool reading = widget.isChargePending;
    final QuotePaymentChannel? channel = _channel;
    final String? blocked = saving
        ? null
        : elsewhere ??
              (reading
                  ? l10n.reqQuoteReadingAmount
                  : channel == null
                  ? l10n.reqQuoteChannelPickFirst
                  : null);
    final Widget primary = blocked != null
        ? _BlockedQuoteAction(label: l10n.reqQuoteAccept, reason: blocked)
        : _PillPrimaryButton(
            key: const Key('booking-quote-channel-continue'),
            label: l10n.reqQuoteAccept,
            onPressed: () => widget.onSelectPaymentChannel!(channel!),
            isLoading: saving,
            loadingLabel: saving ? l10n.reqQuoteChannelWorking : null,
          );
    final bool declining = running == QuoteAction.decline;
    return (
      primary: primary,
      secondary: _DeclineButton(
        key: const Key('booking-quote-decline'),
        label: l10n.reqQuoteCancel,
        onPressed: declining || elsewhere == null ? widget.onCancel : null,
        isLoading: declining,
        loadingLabel: declining ? l10n.reqQuoteDeclining : null,
        disabledReason: declining ? null : elsewhere,
        analyticsAction: 'request_cancel_started',
      ),
    );
  }
}

/// VD-29 redesign: the Review quote sheet's header — drag handle, "Review quote", X.
class _SheetHeader extends StatelessWidget {
  const _SheetHeader({required this.onClose});

  final VoidCallback onClose;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return Column(
      key: const Key('booking-quote-sheet-header'),
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        const SizedBox(height: AppSpacing.xs),
        Container(
          width: 40,
          height: 4,
          decoration: BoxDecoration(
            color: theme.colorScheme.outlineVariant,
            borderRadius: BorderRadius.circular(2),
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(AppLayout.pageGutter, 4, 8, 4),
          child: Row(
            children: <Widget>[
              Expanded(
                child: Semantics(
                  header: true,
                  child: Text(
                    l10n.requestDetailReviewQuote,
                    style: theme.textTheme.titleLarge?.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ),
              IconButton(
                key: const Key('booking-quote-sheet-close'),
                tooltip: MaterialLocalizations.of(context).closeButtonTooltip,
                icon: const Icon(Icons.close),
                onPressed: onClose,
              ),
            ],
          ),
        ),
      ],
    );
  }
}

/// Decline, as the mockup draws it: a red outline.
class _DeclineButton extends StatelessWidget {
  const _DeclineButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.isLoading = false,
    this.loadingLabel,
    this.disabledReason,
    this.analyticsAction,
  });

  final String label;
  final VoidCallback? onPressed;
  final bool isLoading;
  final String? loadingLabel;
  final String? disabledReason;
  final String? analyticsAction;

  @override
  Widget build(BuildContext context) {
    final Color red = Theme.of(context).colorScheme.error;
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        SizedBox(
          height: 52,
          child: OutlinedButton(
            onPressed: isLoading ? null : onPressed,
            style: OutlinedButton.styleFrom(
              foregroundColor: red,
              side: BorderSide(
                color: onPressed == null && !isLoading
                    ? red.withValues(alpha: 0.4)
                    : red,
              ),
              shape: const StadiumBorder(),
            ),
            child: isLoading
                ? Row(
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      SizedBox.square(
                        dimension: 18,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: red,
                        ),
                      ),
                      if (loadingLabel != null) ...<Widget>[
                        const SizedBox(width: AppSpacing.xs),
                        Flexible(child: Text(loadingLabel!)),
                      ],
                    ],
                  )
                : Text(label),
          ),
        ),
        if (disabledReason != null && onPressed == null && !isLoading)
          Padding(
            padding: const EdgeInsets.only(top: AppSpacing.xxs),
            child: Text(
              disabledReason!,
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ),
      ],
    );
  }
}

/// One payment method row of the redesigned quote.
class _MethodRow extends StatelessWidget {
  const _MethodRow({
    super.key,
    required this.icon,
    required this.title,
    required this.captions,
    required this.selected,
    required this.enabled,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final List<String> captions;
  final bool selected;
  final bool enabled;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final ColorScheme scheme = theme.colorScheme;
    final Color fg = enabled
        ? scheme.onSurface
        : scheme.onSurface.withValues(alpha: 0.38);
    final Color muted = enabled
        ? scheme.onSurfaceVariant
        : scheme.onSurface.withValues(alpha: 0.38);
    return Semantics(
      inMutuallyExclusiveGroup: true,
      checked: selected,
      enabled: enabled,
      button: true,
      label: <String>[title, ...captions].join('. '),
      excludeSemantics: true,
      child: Padding(
        padding: const EdgeInsets.only(top: AppSpacing.xs),
        child: Material(
          color: enabled ? scheme.surface : scheme.surfaceContainerHighest,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
            side: BorderSide(
              color: selected ? scheme.primary : scheme.outlineVariant,
              width: selected ? 1.5 : 1,
            ),
          ),
          child: InkWell(
            borderRadius: BorderRadius.circular(12),
            onTap: enabled ? onTap : null,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              child: Row(
                children: <Widget>[
                  Icon(icon, color: selected ? scheme.primary : muted),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: <Widget>[
                        Text(
                          title,
                          style: theme.textTheme.titleSmall?.copyWith(
                            color: fg,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        for (final String c in captions)
                          Text(
                            c,
                            style: theme.textTheme.bodySmall?.copyWith(
                              color: muted,
                            ),
                          ),
                      ],
                    ),
                  ),
                  Icon(
                    selected
                        ? Icons.radio_button_checked
                        : Icons.radio_button_unchecked,
                    color: selected ? scheme.primary : muted,
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// The ways to pay a quote the notary left open, one of which is picked (#1186).
///
/// Card and QR Ph are both PayMongo ("Card or QR Ph"), so they are selectable only when
/// the server lists paymongo in availablePaymentChannels, which it does only when the
/// ENP can issue a PayMongo checkout (booking-quote-client-channels.ts:22). For a
/// consultation without it they are drawn greyed, "Not available for this notary"; a
/// notarization never offers PayMongo, so they are not drawn. Other methods are drawn
/// only when listed, in the server's order.
/// VD-29: whether clients may pay by Card or QR Ph (PayMongo). Off for every notary
/// for now; the rows stay visible, greyed as "Not available for this notary".
const bool paymongoEnabledForClients = false;

class _PaymentChannelChoice extends StatelessWidget {
  const _PaymentChannelChoice({
    required this.offered,
    required this.selected,
    required this.enabled,
    required this.onSelected,
    this.consultation = false,
  });

  final List<QuotePaymentChannel> offered;
  final QuotePaymentChannel? selected;
  final bool enabled;
  final ValueChanged<QuotePaymentChannel> onSelected;
  final bool consultation;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    // VD-29: PayMongo (Card and QR Ph) is switched off for every notary for now.
    // Turn [paymongoEnabledForClients] back on to offer it where the server lists it.
    final bool paymongo =
        paymongoEnabledForClients &&
        offered.contains(QuotePaymentChannel.paymongo);
    final bool canTap = enabled;

    Widget paymongoRow(
      String key,
      IconData icon,
      String title,
      List<String> captions,
    ) => _MethodRow(
      key: Key(key),
      icon: icon,
      title: title,
      captions: <String>[
        ...captions,
        if (!paymongo) l10n.reqQuoteMethodUnavailable,
      ],
      selected: paymongo && selected == QuotePaymentChannel.paymongo,
      enabled: paymongo && canTap,
      onTap: () => onSelected(QuotePaymentChannel.paymongo),
    );

    final List<Widget> rows = <Widget>[];
    if (paymongo || consultation || !paymongoEnabledForClients) {
      rows.add(
        paymongoRow(
          'booking-quote-channel-card',
          Icons.credit_card,
          l10n.reqQuoteMethodCard,
          <String>[l10n.reqQuoteChannelPaymongoHint],
        ),
      );
      rows.add(
        paymongoRow(
          'booking-quote-channel-qrph',
          Icons.qr_code_2,
          l10n.reqQuoteMethodQrPh,
          const <String>[],
        ),
      );
    }
    for (final QuotePaymentChannel channel in offered) {
      if (channel == QuotePaymentChannel.paymongo) continue;
      rows.add(
        _MethodRow(
          key: Key('booking-quote-channel-' + channel.wire),
          icon: switch (channel) {
            QuotePaymentChannel.external => Icons.account_balance,
            QuotePaymentChannel.cash => Icons.payments_outlined,
            _ => Icons.language,
          },
          title: switch (channel) {
            QuotePaymentChannel.external => l10n.reqQuoteMethodDirect,
            QuotePaymentChannel.cash => l10n.reqQuoteChannelCash,
            _ => l10n.reqQuoteChannelAltpaynet,
          },
          captions: <String>[
            switch (channel) {
              QuotePaymentChannel.external => l10n.reqQuoteMethodDirectCaption,
              QuotePaymentChannel.cash => l10n.reqQuoteChannelCashHint,
              _ => l10n.reqQuoteChannelAltpaynetHint,
            },
          ],
          selected: channel == selected,
          enabled: canTap,
          onTap: () => onSelected(channel),
        ),
      );
    }

    return Column(
      key: const Key('booking-quote-channel-choice'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        Semantics(
          header: true,
          child: Text(
            l10n.reqQuoteMethodTitle,
            style: theme.textTheme.titleMedium,
          ),
        ),
        ...rows,
      ],
    );
  }
}

/// Keeps the shared disabled button and its reason on the white surface for which their
/// contrast token is defined. The pinned action floats over scrollable cards, so without
/// this surface a light-blue card can sit behind the reason at large text scales.
class _BlockedQuoteAction extends StatelessWidget {
  const _BlockedQuoteAction({required this.label, required this.reason});

  final String label;
  final String reason;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      color: Theme.of(context).colorScheme.surfaceContainerLowest,
      borderRadius: AppRadius.controlAll,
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

/// VD-29: the quote sheet's primary action, rounded like [_DeclineButton] (a stadium),
/// with no arrow. A label that does not fit on one line shrinks instead of wrapping.
class _PillPrimaryButton extends StatelessWidget {
  const _PillPrimaryButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.isLoading = false,
    this.loadingLabel,
    this.disabledReason,
  });

  final String label;
  final VoidCallback? onPressed;
  final bool isLoading;
  final String? loadingLabel;
  final String? disabledReason;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final String text = isLoading ? (loadingLabel ?? label) : label;
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        SizedBox(
          height: 52,
          // QSingleTap: repeated taps run the action once, as QButton did.
          child: QSingleTap(
            action: isLoading ? null : onPressed,
            builder: (BuildContext context, VoidCallback? activate) {
              // The label takes the button's own colours (white, or the disabled grey),
              // not labelLarge's blue, which failed contrast on the disabled fill.
              final ButtonStyle filled =
                  theme.filledButtonTheme.style ?? const ButtonStyle();
              final Color labelColor =
                  (activate == null
                      ? filled.foregroundColor?.resolve(<WidgetState>{
                          WidgetState.disabled,
                        })
                      : filled.foregroundColor?.resolve(<WidgetState>{})) ??
                  theme.colorScheme.onPrimary;
              return FilledButton(
                onPressed: activate,
                style: FilledButton.styleFrom(
                  shape: const StadiumBorder(),
                  padding: const EdgeInsets.symmetric(horizontal: 12),
                ),
                child: isLoading && loadingLabel == null
                    ? const SizedBox.square(
                        dimension: 18,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : FittedBox(
                        fit: BoxFit.scaleDown,
                        child: Text(
                          text,
                          maxLines: 1,
                          softWrap: false,
                          style: theme.textTheme.labelLarge?.copyWith(
                            fontWeight: FontWeight.w700,
                            color: labelColor,
                          ),
                        ),
                      ),
              );
            },
          ),
        ),
        if (disabledReason != null && onPressed == null && !isLoading)
          Padding(
            padding: const EdgeInsets.only(top: AppSpacing.xxs),
            child: Text(
              disabledReason!,
              textAlign: TextAlign.center,
              style: theme.textTheme.bodySmall,
            ),
          ),
      ],
    );
  }
}

/// VD-29: shown at the very top of the quote sheet once the notary confirmed the payment.
/// VD-29: after the proof is in and before the notary confirms it.
class _WaitingForConfirmationCard extends StatelessWidget {
  const _WaitingForConfirmationCard();

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Container(
      key: const Key('booking-quote-waiting-confirmation'),
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: theme.colorScheme.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: theme.colorScheme.outlineVariant),
      ),
      child: Row(
        children: <Widget>[
          Icon(Icons.schedule, color: theme.colorScheme.primary),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Text(
              context.l10n.reqQuoteWaitingForConfirmation,
              style: theme.textTheme.bodyLarge,
            ),
          ),
        ],
      ),
    );
  }
}

class _PaymentConfirmedCard extends StatelessWidget {
  const _PaymentConfirmedCard();

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    const Color green = Color(0xFF1E9E5A);
    return Container(
      key: const Key('booking-quote-payment-confirmed'),
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: green.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: green.withValues(alpha: 0.6)),
      ),
      child: Row(
        children: <Widget>[
          const Icon(Icons.check_circle, color: green),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Text(
              context.l10n.reqQuotePaymentConfirmed,
              style: theme.textTheme.titleMedium?.copyWith(
                color: green,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// VD-29: the guide under Payment confirmed, as a card with an icon.
class _WaitingForSessionCard extends StatelessWidget {
  const _WaitingForSessionCard();

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Container(
      key: const Key('booking-quote-waiting-session'),
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: theme.colorScheme.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: theme.colorScheme.outlineVariant),
      ),
      child: Row(
        children: <Widget>[
          Icon(Icons.hourglass_top, color: theme.colorScheme.primary),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Text(
              context.l10n.reqQuoteWaitingForSession,
              style: theme.textTheme.bodyLarge,
            ),
          ),
        ],
      ),
    );
  }
}
