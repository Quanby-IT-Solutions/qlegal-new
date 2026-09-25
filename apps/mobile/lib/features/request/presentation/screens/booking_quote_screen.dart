import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/presentation/widgets/booking_quote_content.dart';
import 'package:mobile/shared/widgets/widgets.dart';

export 'package:mobile/features/request/presentation/widgets/request_sent_screen.dart';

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
    this.onAcceptCash,
    this.onCancelBooking,
    this.isChargePending = false,
    this.chargeFailureMessage,
  });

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
        // **QA-PAY-1 — never agree to a number we have not read.** Ahead of every other
        // reason: while the charge is pending or unreadable, the figure on screen is the
        // ENP's, and accepting it is how a PHP 500 quote became a PHP 750 bill.
        : widget.isChargePending
        ? l10n.shellLoadingBody
        : widget.chargeFailureMessage != null
        ? widget.chargeFailureMessage!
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
      child: SafeArea(
        bottom: false,
        child: Column(
          children: <Widget>[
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
                        icon: Icons.arrow_forward,
                        iconAlignment: IconAlignment.end,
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
                secondaryAction: QButton.secondary(
                  label: l10n.reqQuoteCancel,
                  fullWidth: true,
                  // Same rule, same shape as the primary above: disabled and silent is the SF-08
                  // assertion, and this control had it too (`WN-184`).
                  onPressed: declineBlocked != null ? null : widget.onCancel,
                  disabledReason: declineBlocked,
                  analyticsAction: 'request_cancel_started',
                ),
                children: <Widget>[
                  Text(
                    l10n.reqEyebrow.toUpperCase(),
                    style: theme.extension<QTypography>()!.eyebrow.copyWith(
                      color: theme.colorScheme.primary,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xxs),
                  Semantics(
                    header: true,
                    child: Text(
                      l10n.reqQuoteTitle,
                      style: theme.textTheme.displaySmall,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xxs),
                  Text(
                    l10n.reqQuoteIntro,
                    style: theme.textTheme.bodyLarge?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  BookingQuoteContent(
                    quote: value,
                    selectedSlot: _slot,
                    isAccepted: widget.isAccepted,
                    isAwaitingPayment: widget.isAwaitingPayment,
                    isBusy: widget.isBusy,
                    onSlotSelected: (DateTime slot) =>
                        setState(() => _slot = slot),
                    onCheckPayment: widget.onCheckPayment,
                  ),
                  // **Before the price is accepted, not after.** Accepting settles the booking;
                  // this is the last screen on which someone can still decline because they have
                  // no ID to hand.
                  if (value != null && !widget.isAccepted) ...<Widget>[
                    const SizedBox(height: AppSpacing.sm),
                    Semantics(
                      container: true,
                      label:
                          '${l10n.reqQuoteBeforeTitle}. ${l10n.reqQuoteBeforeBody}',
                      excludeSemantics: true,
                      child: QCard(
                        tone: QCardTone.tinted,
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            SizedBox.square(
                              dimension: MediaQuery.textScalerOf(
                                context,
                              ).scale(AppSizing.minTouchTarget),
                              child: DecoratedBox(
                                decoration: BoxDecoration(
                                  color: theme.colorScheme.surface,
                                  shape: BoxShape.circle,
                                ),
                                child: const Center(
                                  child: QIcon(
                                    QIcons.information,
                                    size: AppSizing.iconMd,
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(width: AppSpacing.sm),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                mainAxisSize: MainAxisSize.min,
                                children: <Widget>[
                                  Text(
                                    l10n.reqQuoteBeforeTitle,
                                    style: theme.textTheme.titleSmall?.copyWith(
                                      color: theme.colorScheme.secondary,
                                    ),
                                  ),
                                  Text(
                                    l10n.reqQuoteBeforeBody,
                                    style: theme.textTheme.bodyMedium?.copyWith(
                                      color: theme.colorScheme.onSurfaceVariant,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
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
