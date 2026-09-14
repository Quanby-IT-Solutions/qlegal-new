import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/data/request_client.dart';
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
    bool isAccepted = false,
    List<DateTime> slots = const <DateTime>[],
  }) => wrap(
    BookingQuoteScreen(
      quote: value ?? quote(slots: slots),
      isBusy: isBusy,
      isAccepted: isAccepted,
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

      final QButton button = tester.widget<QButton>(
        find.widgetWithText(QButton, l10n.reqQuoteAccept),
      );
      expect(
        button.onPressed,
        isNotNull,
        reason:
            'a zero-fee quote is the case the server accepts directly, and the one the web '
            'client calls handleAcceptZeroFee',
      );
    });
  });

  group('WN184-T02 — accepted is a reason, not a silence', () {
    testWidgets('the button says why it is unavailable after accepting', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(screen(isAccepted: true));
      await tester.pump();

      final Finder actionFinder = find.byKey(const Key('booking-quote-action'));
      final QButton button = tester.widget<QButton>(actionFinder);
      expect(button.variant, QButtonVariant.secondary);
      expect(button.onPressed, isNull);
      expect(button.disabledReason, l10n.reqQuoteAcceptedAlready);
      final Finder explanation = find.descendant(
        of: actionFinder,
        matching: find.text(l10n.reqQuoteAcceptedAlready),
      );
      expect(explanation, findsOneWidget);
      expect(
        tester.getSemantics(explanation).label,
        l10n.reqQuoteAcceptedAlready,
      );
    });
  });

  /// WN-232 — the same rule for the way out of the price.
  ///
  /// Reported from a device: after paying and accepting, "Decline this price" was still
  /// live. The server refuses a decline once the quote has been accepted, so the only
  /// thing the tap could produce was an error about a decision the user had already made.
  group('WN232-T01 — declining ends when accepting does', () {
    testWidgets('decline is unavailable once accepted, and says why', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(screen(isAccepted: true));
      await tester.pump();

      final QButton decline = tester.widget<QButton>(
        find.widgetWithText(QButton, l10n.reqQuoteCancel),
      );
      expect(decline.onPressed, isNull);
      expect(decline.disabledReason, l10n.reqQuoteAcceptedAlready);
    });

    testWidgets('decline stays available on a quote not yet accepted', (
      WidgetTester tester,
    ) async {
      // The guard is about acceptance, not about the screen. A user still deciding must
      // keep the way out.
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(screen());
      await tester.pump();

      final QButton decline = tester.widget<QButton>(
        find.widgetWithText(QButton, l10n.reqQuoteCancel),
      );
      expect(decline.onPressed, isNotNull);
      expect(decline.disabledReason, isNull);
    });
  });
}
