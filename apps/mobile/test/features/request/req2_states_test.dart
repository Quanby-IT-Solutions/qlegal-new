import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/ph_formats.dart';
import 'package:mobile/features/request/data/booking_invite.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/presentation/screens/booking_invite_screen.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// QA-REQ-2 — every state the two booking screens can show.
///
/// The ticket has three acceptance criteria and the screens have fourteen states, which is
/// the gap this file closes. `req2_quote_test.dart` already proves the *rules* (a slot is
/// required, lines must add up, the routes are the published ones) but it proves them by
/// reading source text and asserting on model getters, so nothing in it renders a pixel.
///
/// The states below are enumerated from the two build methods rather than from the criteria:
/// `booking_quote_screen.dart`'s `blocked` and `declineBlocked` ladders are six reasons
/// between them, and `BookingInviteOutcome` is three plus a resolving flag.
void main() {
  // A quote that can actually be accepted: the lines account for the whole price, which is
  // what `isItemisable` asks for on an ENP quote (`WN-181`).
  BookingQuote quote({
    int total = 1500,
    bool isPaymentRequired = false,
    bool isPaid = false,
    List<QuotedDocument> lines = const <QuotedDocument>[
      QuotedDocument(label: 'Affidavit of Loss', feePhp: 1000),
      QuotedDocument(label: 'Deed of Sale', feePhp: 500),
    ],
    List<DateTime> slots = const <DateTime>[],
    String? notes,
  }) => BookingQuote(
    appointmentId: 'r1',
    isPaymentRequired: isPaymentRequired,
    totalFeePhp: total,
    isPaid: isPaid,
    documentLines: lines,
    offeredSlots: slots,
    notes: notes,
  );

  Widget quoteScreen({
    BookingQuote? value,
    bool isBusy = false,
    bool isAccepted = false,
    bool isAwaitingPayment = false,
    bool canPay = false,
  }) => BookingQuoteScreen(
    quote: value,
    isBusy: isBusy,
    isAccepted: isAccepted,
    isAwaitingPayment: isAwaitingPayment,
    onAccept: (DateTime? _) {},
    onPay: canPay ? (DateTime? _) {} : null,
    onCheckPayment: () {},
    onCancel: () {},
    onBack: () {},
  );

  Widget inviteScreen(
    ResolvedBookingInvite invite, {
    bool isResolving = false,
  }) => BookingInviteScreen(
    invite: invite,
    isResolving: isResolving,
    onContinue: (ResolvedBookingInvite _) {},
    onFindNotary: () {},
    onRetry: () {},
  );

  group('QA-REQ-2 AC1 — the quote, and both ways out of it', () {
    testWidgets('waiting: the notary has not priced it yet', (
      WidgetTester tester,
    ) async {
      // `quote == null` is not an error state — it is the gap between asking and being
      // answered, and the screen says so instead of showing an empty price.
      await SnapshotHarness.verify(
        tester,
        name: 'req-2/quote-waiting',
        chrome: PumpChrome.bare,
        builder: (BuildContext context) => quoteScreen(),
      );
    });

    testWidgets('priced, itemised, and acceptable', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'req-2/quote-acceptable',
        chrome: PumpChrome.bare,
        builder: (BuildContext context) => quoteScreen(value: quote()),
      );
    });

    testWidgets('a note from the notary is shown with the price', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'req-2/quote-with-notes',
        chrome: PumpChrome.bare,
        builder: (BuildContext context) => quoteScreen(
          value: quote(
            notes: 'Please bring one government ID and the original title.',
          ),
        ),
      );
    });

    testWidgets('payment required, and payment is available: Accept becomes Pay', (
      WidgetTester tester,
    ) async {
      // The label and the action switch on one condition, so this is the criterion's
      // "proceeds toward payment" rendered literally.
      await SnapshotHarness.verify(
        tester,
        name: 'req-2/quote-pay-action',
        chrome: PumpChrome.bare,
        builder: (BuildContext context) =>
            quoteScreen(value: quote(isPaymentRequired: true), canPay: true),
      );
    });

    testWidgets('payment required, and payment cannot run: the control says why', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'req-2/quote-pay-unavailable',
        chrome: PumpChrome.bare,
        builder: (BuildContext context) =>
            quoteScreen(value: quote(isPaymentRequired: true)),
      );
    });

    testWidgets('a price whose parts do not add up cannot be accepted', (
      WidgetTester tester,
    ) async {
      // FR-REQ-06. The lines sum to 1,500 against a total of 2,400.
      await SnapshotHarness.verify(
        tester,
        name: 'req-2/quote-not-itemisable',
        chrome: PumpChrome.bare,
        builder: (BuildContext context) => quoteScreen(value: quote(total: 2400)),
      );
    });

    testWidgets('times offered, none chosen: Accept is blocked and says so', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'req-2/quote-slot-required',
        chrome: PumpChrome.bare,
        builder: (BuildContext context) => quoteScreen(
          value: quote(
            slots: <DateTime>[
              DateTime(2026, 9, 22, 10),
              DateTime(2026, 9, 23, 14, 30),
            ],
          ),
        ),
      );
    });

    testWidgets('a time chosen: the tick appears and Accept opens', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'req-2/quote-slot-chosen',
        chrome: PumpChrome.bare,
        builder: (BuildContext context) => quoteScreen(
          value: quote(
            slots: <DateTime>[
              DateTime(2026, 9, 22, 10),
              DateTime(2026, 9, 23, 14, 30),
            ],
          ),
        ),
        // Runs after every check, against the untouched layout, so choosing a slot changes
        // the picture without weakening what was asserted.
        beforeCapture: (WidgetTester tester) async {
          final Finder slot = find.text(
            PhFormats.dateTime(DateTime(2026, 9, 22, 10)),
          );
          // **Scrolled to before it is tapped.** At 150% and 200% the tile sits below the
          // fold — the tap resolved to y=910 against a 667-high viewport, missed silently,
          // and left two captures showing an unchosen slot under a filename saying chosen.
          await tester.ensureVisible(slot);
          await tester.pumpAndSettle();
          await tester.tap(slot);
          await tester.pumpAndSettle();
        },
      );
    });

    testWidgets('already accepted: both ways out are closed', (
      WidgetTester tester,
    ) async {
      // `WN-232` — Decline stayed live after acceptance, so the only thing a tap could
      // produce was a server error about a decision already made.
      await SnapshotHarness.verify(
        tester,
        name: 'req-2/quote-accepted',
        chrome: PumpChrome.bare,
        builder: (BuildContext context) =>
            quoteScreen(value: quote(isPaid: true), isAccepted: true),
      );
    });

    testWidgets('busy: neither control is live while a call is in flight', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'req-2/quote-busy',
        chrome: PumpChrome.bare,
        builder: (BuildContext context) =>
            quoteScreen(value: quote(), isBusy: true),
      );
    });

    testWidgets('returned from checkout: the app asks the server, never assumes', (
      WidgetTester tester,
    ) async {
      // `WN-186` — returning from the browser is evidence of leaving it, not of paying.
      await SnapshotHarness.verify(
        tester,
        name: 'req-2/quote-awaiting-payment',
        chrome: PumpChrome.bare,
        builder: (BuildContext context) => quoteScreen(
          value: quote(isPaymentRequired: true),
          canPay: true,
          isAwaitingPayment: true,
        ),
      );
    });
  });

  group('QA-REQ-2 AC2 and AC3 — the booking link lands', () {
    testWidgets('resolving', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'req-2/invite-resolving',
        builder: (BuildContext context) => inviteScreen(
          const ResolvedBookingInvite(
            outcome: BookingInviteOutcome.couldNotCheck,
          ),
          isResolving: true,
        ),
      );
    });

    testWidgets('ready: the notary the link names, and where they are', (
      WidgetTester tester,
    ) async {
      // AC2 — an open gate, so this renders with no session at all.
      await SnapshotHarness.verify(
        tester,
        name: 'req-2/invite-ready',
        builder: (BuildContext context) => inviteScreen(
          const ResolvedBookingInvite(
            outcome: BookingInviteOutcome.ready,
            enpId: 'enp-1',
            firstName: 'Maria',
            lastName: 'Santos',
            city: 'Makati',
            province: 'Metro Manila',
          ),
        ),
      );
    });

    testWidgets('dead or expired: a clear end, and no retry', (
      WidgetTester tester,
    ) async {
      // AC3. The server collapses "no such token" and "expired" into one NOT_FOUND
      // (`WN-070`), so the copy states both possibilities rather than guessing one.
      await SnapshotHarness.verify(
        tester,
        name: 'req-2/invite-expired',
        builder: (BuildContext context) => inviteScreen(
          const ResolvedBookingInvite(
            outcome: BookingInviteOutcome.notFoundOrExpired,
          ),
        ),
      );
    });

    testWidgets('could not check: our problem, so this one retries', (
      WidgetTester tester,
    ) async {
      // The distinction that matters on AC3: a verdict on the link ends the road, an
      // unreachable server does not, and telling a user their good link is dead is the
      // worse of the two failures.
      await SnapshotHarness.verify(
        tester,
        name: 'req-2/invite-could-not-check',
        builder: (BuildContext context) => inviteScreen(
          const ResolvedBookingInvite(
            outcome: BookingInviteOutcome.couldNotCheck,
          ),
        ),
      );
    });
  });
}
