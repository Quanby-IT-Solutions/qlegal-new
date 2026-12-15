import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// `WN-184` — accepting the price threw SF-08's assertion onto the screen, in red.
void main() {
  BookingQuote quote({
    List<DateTime> slots = const <DateTime>[],
  }) => BookingQuote(
    appointmentId: 'r1',
    // What `reviewQuote` reports for a priced quote: a fee means payment is required.
    isPaymentRequired: true,
    totalFeePhp: 500,
    isPaid: false,
    offeredSlots: slots,
    documentLines: const <QuotedDocument>[
      QuotedDocument(label: 'Affidavit of Loss', feePhp: 500),
    ],
  );

  /// A quote with nothing to pay — the only kind this build can accept (`WN-185`).
  BookingQuote freeQuote() => const BookingQuote(
    appointmentId: 'r1',
    isPaymentRequired: false,
    totalFeePhp: 0,
    isPaid: false,
  );

  Widget wrap(Widget child) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(body: child),
  );

  Widget screen({
    BookingQuote? value,
    bool isBusy = false,
    QuoteAction? busyAction,
    bool isAccepted = false,
    bool isAwaitingPayment = false,
    bool isChargePending = false,
    List<DateTime> slots = const <DateTime>[],
    void Function(DateTime?)? onPay,
    VoidCallback? onCheckPayment,
    void Function(DateTime?)? onAcceptCash,
    VoidCallback? onCancelBooking,
  }) => wrap(
    BookingQuoteScreen(
      quote: value ?? quote(slots: slots),
      isBusy: isBusy,
      busyAction: busyAction,
      isAccepted: isAccepted,
      isAwaitingPayment: isAwaitingPayment,
      isChargePending: isChargePending,
      onPay: onPay,
      onCheckPayment: onCheckPayment,
      onAcceptCash: onAcceptCash,
      onCancelBooking: onCancelBooking,
      onAccept: (DateTime? _) {},
      onCancel: () {},
      onBack: () {},
    ),
  );

  /// **Every state the button can be disabled in must render.** The bug was not the missing
  /// sentence — it was that `onPressed` and `disabledReason` were two expressions that had
  /// to agree, and twice they did not. These pump each state rather than reading the source,
  /// because the failure was an assertion at build time.
  group('WN184-T01 — the accept control renders in every state', () {
    final Map<String, Widget Function()> states = <String, Widget Function()>{
      'quote not yet sent': () => screen(value: null),
      'a normal quote': () => screen(),
      'while submitting': () => screen(isBusy: true),
      'once accepted': () => screen(isAccepted: true),
      'when a time must be chosen': () =>
          screen(slots: <DateTime>[DateTime.utc(2026, 9, 2, 1)]),
      // `WN-243`'s states, pumped for the same reason as the five above.
      'while paying': () =>
          screen(busyAction: QuoteAction.pay, onPay: (DateTime? _) {}),
      'while declining': () => screen(busyAction: QuoteAction.decline),
      'while the charge is read': () =>
          screen(isChargePending: true, onPay: (DateTime? _) {}),
      'back from the checkout': () => screen(
        isAwaitingPayment: true,
        onPay: (DateTime? _) {},
        onCheckPayment: () {},
      ),
      'accepted, with a booking to cancel': () =>
          screen(isAccepted: true, onCancelBooking: () {}),
      'accepted, cancelling the booking': () => screen(
        isAccepted: true,
        busyAction: QuoteAction.cancelBooking,
        onCancelBooking: () {},
      ),
      // Three controls at once — the densest the pinned region ever gets.
      'in person, with cash offered': () => screen(
        value: BookingQuote(
          appointmentId: 'r1',
          isPaymentRequired: true,
          totalFeePhp: 500,
          isPaid: false,
          sessionMode: SessionMode.inPerson,
          documentLines: const <QuotedDocument>[
            QuotedDocument(label: 'Affidavit of Loss', feePhp: 500),
          ],
        ),
        onPay: (DateTime? _) {},
        onAcceptCash: (DateTime? _) {},
      ),
    };

    states.forEach((String name, Widget Function() build) {
      testWidgets(name, (WidgetTester tester) async {
        await tester.pumpWidget(build());
        await tester.pump();
        expect(
          tester.takeException(),
          isNull,
          reason:
              '$name — a disabled control with no reason trips SF-08 and puts a red screen '
              'in front of the user',
        );
      });
    });
  });

  group('WN185-T01 — a priced quote is not offered as acceptable', () {
    testWidgets('a fee means payment, and payment is not built here', (
      WidgetTester tester,
    ) async {
      // `acceptQuote` refuses an unpaid priced quote, and refuses cash outright on a remote
      // session — `bookingQuoteCashAllowed` allows it only in person. Offering Accept sent
      // the user into a validation error; WN-089's rule is not to draw the control at all.
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(screen());
      await tester.pump();

      final Finder actionFinder = find.byKey(const Key('booking-quote-action'));
      final QButton button = tester.widget<QButton>(actionFinder);
      expect(button.variant, QButtonVariant.secondary);
      expect(button.onPressed, isNull);
      expect(button.disabledReason, l10n.reqQuotePaymentNotInApp);
      final Finder explanation = find.descendant(
        of: actionFinder,
        matching: find.text(l10n.reqQuotePaymentNotInApp),
      );
      expect(explanation, findsOneWidget);
      expect(
        tester.getSemantics(explanation).label,
        l10n.reqQuotePaymentNotInApp,
      );
    });

    testWidgets('a quote with nothing to pay can still be accepted', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(screen(value: freeQuote()));
      await tester.pump();

      // VD-29: Accept is the rounded pill now, a FilledButton under the same key.
      final FilledButton button = tester.widget<FilledButton>(
        find.descendant(
          of: find.byKey(const Key('booking-quote-action')),
          matching: find.byType(FilledButton),
        ),
      );
      expect(find.text(l10n.reqQuoteAccept), findsWidgets);
      expect(
        button.onPressed,
        isNotNull,
        reason:
            'a zero-fee quote is the case the server accepts directly, and the one the web '
            'client calls handleAcceptZeroFee',
      );
    });
  });

  /// `WN-243` — a settled price is an act that is over, not a control that is off.
  ///
  /// This replaces `WN184-T02` and the first half of `WN232-T01`, which asserted the
  /// weaker rule: that the two dead controls explained themselves. They did, and the
  /// explanation was all the pinned action area had to say — "you've already accepted this
  /// price" under a button labelled "Pay ₱500", in the one region of the screen the user is
  /// guaranteed to be able to reach. Absence is the stronger guarantee: a control that is
  /// not drawn cannot be tapped, so the refusal `WN-232` came from is unreachable by
  /// construction rather than by a disabled flag that has to be kept in step.
  group('WN243-T01 — the settled price offers what can happen next', () {
    testWidgets('neither paying nor declining is drawn once accepted', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        screen(isAccepted: true, onPay: (DateTime? _) {}),
      );
      await tester.pump();

      expect(
        find.byKey(const Key('booking-quote-action')),
        findsNothing,
        reason: 'the pay/accept control is the act that has already happened',
      );
      expect(
        find.byKey(const Key('booking-quote-decline')),
        findsNothing,
        reason: 'the server refuses a decline here (WN-232)',
      );
      expect(find.text(l10n.reqQuoteCancel), findsNothing);
      expect(
        find.text(l10n.reqQuotePayAction(PhFormats.currency(500))),
        findsNothing,
      );
    });

    testWidgets('it offers the way on, and the way out of the booking', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(screen(isAccepted: true, onCancelBooking: () {}));
      await tester.pump();

      final QButton done = tester.widget<QButton>(
        find.byKey(const Key('booking-quote-done')),
      );
      expect(done.variant, QButtonVariant.primary);
      expect(done.onPressed, isNotNull);
      expect(done.label, l10n.commonContinue);

      final QButton cancel = tester.widget<QButton>(
        find.byKey(const Key('booking-quote-cancel-booking')),
      );
      expect(
        cancel.onPressed,
        isNotNull,
        reason:
            'NPR-2 passed this callback in and the screen never drew it, so cancelling a '
            'booking was unreachable from the screen that made it',
      );
      expect(cancel.label, l10n.reqQuoteCancelBooking);
    });

    testWidgets('with no booking to cancel it offers only the way on', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen(isAccepted: true));
      await tester.pump();

      expect(find.byKey(const Key('booking-quote-done')), findsOneWidget);
      expect(
        find.byKey(const Key('booking-quote-cancel-booking')),
        findsNothing,
      );
    });
  });

  /// `WN-232`'s surviving half: the way out stays open until the price is settled.
  group('WN232-T01 — declining ends when accepting does', () {
    testWidgets('decline stays available on a quote not yet accepted', (
      WidgetTester tester,
    ) async {
      // The guard is about acceptance, not about the screen. A user still deciding must
      // keep the way out.
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(screen());
      await tester.pump();

      // VD-29 redesign: Decline is a red outlined button.
      final Finder declineFinder = find.byKey(
        const Key('booking-quote-decline'),
      );
      final OutlinedButton decline = tester.widget<OutlinedButton>(
        find.descendant(
          of: declineFinder,
          matching: find.byType(OutlinedButton),
        ),
      );
      expect(find.text(l10n.reqQuoteCancel), findsWidgets);
      expect(decline.onPressed, isNotNull);
    });
  });

  /// `WN-243` — the tap that is working says so, on the control that was tapped.
  group('WN243-T02 — a running act shows its own progress', () {
    testWidgets('paying spins on the primary and names the step', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        screen(busyAction: QuoteAction.pay, onPay: (DateTime? _) {}),
      );
      await tester.pump();

      final Finder action = find.byKey(const Key('booking-quote-action'));
      // VD-29 pill: while loading it names the step as its label.
      expect(
        tester
            .widget<FilledButton>(
              find.descendant(of: action, matching: find.byType(FilledButton)),
            )
            .onPressed,
        isNull,
      );
      expect(
        find.descendant(
          of: action,
          matching: find.text(l10n.reqQuotePayOpening),
        ),
        findsOneWidget,
      );
      expect(
        find.text(l10n.shellLoadingBody),
        findsNothing,
        reason:
            'the screen-is-loading sentence is not what a tapped control has to say (SF-30)',
      );

      final Finder declineFinder = find.byKey(
        const Key('booking-quote-decline'),
      );
      final OutlinedButton decline = tester.widget<OutlinedButton>(
        find.descendant(
          of: declineFinder,
          matching: find.byType(OutlinedButton),
        ),
      );
      expect(decline.onPressed, isNull);
      expect(
        find.descendant(
          of: declineFinder,
          matching: find.text(l10n.reqQuotePayOpening),
        ),
        findsOneWidget,
        reason:
            'the neighbour says what it is waiting for, not "loading" (SF-08)',
      );
    });

    testWidgets('declining spins on the decline, not on the primary', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        screen(busyAction: QuoteAction.decline, onPay: (DateTime? _) {}),
      );
      await tester.pump();

      final Finder declineFinder = find.byKey(
        const Key('booking-quote-decline'),
      );
      expect(
        find.descendant(
          of: declineFinder,
          matching: find.byType(CircularProgressIndicator),
        ),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: declineFinder,
          matching: find.text(l10n.reqQuoteDeclining),
        ),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: declineFinder,
          matching: find.text(l10n.reqQuotePayOpening),
        ),
        findsNothing,
        reason:
            'the working sentence is its loading label; a second copy as a disabled reason '
            'would print the same words twice',
      );

      final Finder action = find.byKey(const Key('booking-quote-action'));
      expect(tester.widget<QButton>(action).onPressed, isNull);
      expect(
        tester.widget<QButton>(action).disabledReason,
        l10n.reqQuoteDeclining,
      );
    });

    testWidgets('cancelling the booking spins on its own control', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        screen(
          isAccepted: true,
          busyAction: QuoteAction.cancelBooking,
          onCancelBooking: () {},
        ),
      );
      await tester.pump();

      final QButton cancel = tester.widget<QButton>(
        find.byKey(const Key('booking-quote-cancel-booking')),
      );
      expect(cancel.isLoading, isTrue);
      expect(cancel.loadingLabel, l10n.reqQuoteCancelBookingWorking);

      final QButton done = tester.widget<QButton>(
        find.byKey(const Key('booking-quote-done')),
      );
      expect(done.onPressed, isNull);
      expect(done.disabledReason, l10n.reqQuoteCancelBookingWorking);
    });

    testWidgets('a caller that says only "busy" keeps the old behaviour', (
      WidgetTester tester,
    ) async {
      // The screen still takes `isBusy` for callers that cannot name the act, and must not
      // invent one: everything is disabled under the one honest sentence.
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(screen(isBusy: true, onPay: (DateTime? _) {}));
      await tester.pump();

      final QButton action = tester.widget<QButton>(
        find.byKey(const Key('booking-quote-action')),
      );
      expect(action.isLoading, isFalse);
      expect(action.disabledReason, l10n.shellLoadingBody);
    });
  });

  /// `WN-243` — the forward chain is one act, and the charge read is part of it.
  group('WN243-T03 — the primary follows the act that is left to do', () {
    testWidgets('after the checkout it is the check, not another payment', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        screen(
          isAwaitingPayment: true,
          onPay: (DateTime? _) {},
          onCheckPayment: () {},
        ),
      );
      await tester.pump();

      final Finder action = find.byKey(const Key('booking-quote-action'));
      expect(
        find.descendant(of: action, matching: find.text(l10n.reqQuotePayCheck)),
        findsOneWidget,
      );
      expect(
        tester
            .widget<FilledButton>(
              find.descendant(of: action, matching: find.byType(FilledButton)),
            )
            .onPressed,
        isNotNull,
      );
      expect(
        find.text(l10n.reqQuotePayCheck),
        findsOneWidget,
        reason:
            'one control for one act — the card below carries the explanation only',
      );
    });

    testWidgets('while the real charge is being read it works rather than dies', (
      WidgetTester tester,
    ) async {
      // QA-PAY-1 — the figure on screen is the ENP's until the charge resolves, so the
      // control must not be usable. A working control is not a usable one: `isLoading`
      // blocks the handler, and it says what it is doing instead of going grey.
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        screen(isChargePending: true, onPay: (DateTime? _) {}),
      );
      await tester.pump();

      // VD-29 pill: while loading it names the step as its label.
      expect(find.text(l10n.reqQuoteReadingAmount), findsOneWidget);
      expect(
        find.text(l10n.shellLoadingBody),
        findsNothing,
        reason: 'reading the amount is a specific thing to be doing',
      );
    });
  });

  /// `WN-243` — the cash alternative the screen took a callback for and never drew.
  group('WN243-T04 — cash is offered where the server allows it', () {
    testWidgets('an in-person quote draws the cash control', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        screen(
          value: BookingQuote(
            appointmentId: 'r1',
            isPaymentRequired: true,
            totalFeePhp: 500,
            isPaid: false,
            sessionMode: SessionMode.inPerson,
            documentLines: const <QuotedDocument>[
              QuotedDocument(label: 'Affidavit of Loss', feePhp: 500),
            ],
          ),
          onPay: (DateTime? _) {},
          onAcceptCash: (DateTime? _) {},
        ),
      );
      await tester.pump();

      final QButton cash = tester.widget<QButton>(
        find.byKey(const Key('booking-quote-cash')),
      );
      expect(cash.onPressed, isNotNull);
      expect(cash.label, l10n.reqQuoteAcceptCash);
      expect(
        find.byKey(const Key('booking-quote-decline')),
        findsOneWidget,
        reason: 'the way out is not displaced by the cash alternative',
      );
    });

    testWidgets('a remote quote draws none, even with the callback passed', (
      WidgetTester tester,
    ) async {
      // `bookingQuoteCashAllowed` is in-person only; the server refuses the rest outright.
      await tester.pumpWidget(
        screen(onPay: (DateTime? _) {}, onAcceptCash: (DateTime? _) {}),
      );
      await tester.pump();

      expect(find.byKey(const Key('booking-quote-cash')), findsNothing);
    });

    testWidgets(
      'a PHP 0 in-person quote offers no payment method and says nothing '
      'is due',
      (WidgetTester tester) async {
        final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
        await tester.pumpWidget(
          screen(
            value: const BookingQuote(
              appointmentId: 'r0',
              isPaymentRequired: false,
              totalFeePhp: 0,
              isPaid: false,
              sessionMode: SessionMode.inPerson,
            ),
            onAcceptCash: (DateTime? _) {},
          ),
        );
        await tester.pump();

        expect(find.byKey(const Key('booking-quote-cash')), findsNothing);
        expect(find.text(l10n.reqQuoteAcceptCash), findsNothing);
        expect(find.text(l10n.reqQuoteNothingDue), findsOneWidget);
      },
    );

    testWidgets('the quote and its acceptance state the session time', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      final DateTime at = DateTime.utc(2026, 10, 20, 2);
      final BookingQuote timed = BookingQuote(
        appointmentId: 'r2',
        isPaymentRequired: false,
        totalFeePhp: 0,
        isPaid: false,
        sessionMode: SessionMode.inPerson,
        scheduledAt: at,
      );
      await tester.pumpWidget(screen(value: timed));
      await tester.pump();
      expect(
        find.text(l10n.reqQuoteWhenLine(PhFormats.dateTime(at))),
        findsOneWidget,
      );

      await tester.pumpWidget(screen(value: timed, isAccepted: true));
      await tester.pump();
      expect(
        find.text(l10n.reqQuoteAcceptedInPersonAt(PhFormats.dateTime(at))),
        findsOneWidget,
      );
      expect(find.text(l10n.reqQuoteAcceptedInPerson), findsNothing);
    });
  });
}
