import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';

/// QA-REQ-2 F1 and F2 — the quote screen stated a price it never printed, and refused one
/// with a sentence about a step that does not exist.
///
/// Both were found by rendering the states rather than by reading the code: the rules were
/// already covered (`req2_quote_test.dart`) and every rule was correct. What was wrong was
/// what the screen said while obeying them.
void main() {
  /// A quote on the ordinary ENP path: per-document lines, and **no** `FeeBreakdown`.
  ///
  /// That is not an omission in the fixture — `WN-181` says an ENP prices instruments, not
  /// the platform's notarial/convenience/processing/VAT shape, so building a `FeeBreakdown`
  /// from it would print "VAT ₱0" beside a price nobody decomposed. It is also why F1
  /// existed: `RequestFeeCard` is the only other total-bearing widget here and it takes a
  /// breakdown, so on this path nothing printed the total at all.
  BookingQuote enpQuote({
    int total = 1500,
    bool isPaymentRequired = false,
    List<QuotedDocument> lines = const <QuotedDocument>[
      QuotedDocument(label: 'Affidavit of Loss', feePhp: 1000),
      QuotedDocument(label: 'Deed of Sale', feePhp: 500),
    ],
  }) => BookingQuote(
    appointmentId: 'r1',
    isPaymentRequired: isPaymentRequired,
    totalFeePhp: total,
    isPaid: false,
    documentLines: lines,
  );

  Widget screen(BookingQuote value, {bool canPay = false}) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(
      body: BookingQuoteScreen(
        quote: value,
        onAccept: (DateTime? _) {},
        onPay: canPay ? (DateTime? _) {} : null,
        onCancel: () {},
        onBack: () {},
      ),
    ),
  );

  group('F1 — the total is on the screen', () {
    testWidgets('QT-01 an unpriced-for-payment ENP quote prints its total', (
      WidgetTester tester,
    ) async {
      // The state F1 was reported on: accept without paying, so the Pay label — the one
      // place the figure used to appear — is not rendered either.
      await tester.pumpWidget(screen(enpQuote()));
      await tester.pump();

      expect(find.text(PhFormats.currency(1500)), findsOneWidget);
    });

    testWidgets('QT-02 the figure is the total, not a line that happens to match', (
      WidgetTester tester,
    ) async {
      // A single line equal to the total would pass QT-01 by accident. Two lines that sum
      // to a third number cannot: 1,000 + 500 with a total of 1,500 means the screen shows
      // three distinct figures, and the total is the one that is not a line.
      await tester.pumpWidget(screen(enpQuote()));
      await tester.pump();

      expect(find.text(PhFormats.currency(1000)), findsOneWidget);
      expect(find.text(PhFormats.currency(500)), findsOneWidget);
      expect(find.text(PhFormats.currency(1500)), findsOneWidget);
    });

    testWidgets('QT-03 a quote with no lines at all still states its price', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        screen(enpQuote(lines: const <QuotedDocument>[])),
      );
      await tester.pump();

      expect(find.text(PhFormats.currency(1500)), findsOneWidget);
    });

    testWidgets('QT-04 the total is labelled, not a bare number', (
      WidgetTester tester,
    ) async {
      // **The same word REQ-1 uses.** A second vocabulary for "total" is how two screens
      // start disagreeing about the same figure.
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(screen(enpQuote()));
      await tester.pump();

      expect(find.text(l10n.reqReviewTotal), findsOneWidget);
      // **But not REQ-1's inclusive line.** "Everything is included. There is nothing to
      // add at the end" is a claim about composition, and `WN-181` is precisely about not
      // making that claim for a quote the ENP priced per instrument.
      expect(find.text(l10n.reqReviewTotalInclusive), findsNothing);
    });

    testWidgets('QT-05 a priced quote does not print the total twice', (
      WidgetTester tester,
    ) async {
      // With payment wired the primary action already names the amount, so the card and
      // the button would both carry it. That is the one place a duplicate is correct —
      // the button is an agreement, the card is the statement — so this pins the count at
      // two rather than at one, and would fail if a third appeared.
      await tester.pumpWidget(
        screen(enpQuote(isPaymentRequired: true), canPay: true),
      );
      await tester.pump();

      expect(find.textContaining(PhFormats.currency(1500)), findsNWidgets(2));
    });
  });

  group('F2 — the refusal describes this quote, not a later screen', () {
    testWidgets('QT-06 lines that do not sum are refused in their own words', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      // 1,000 + 500 against a total of 2,400 — `isItemisable` is false, so Accept is
      // blocked and the reason is rendered under it.
      await tester.pumpWidget(screen(enpQuote(total: 2400)));
      await tester.pump();

      expect(find.text(l10n.reqQuoteNotItemisable), findsOneWidget);
    });

    testWidgets('QT-07 the borrowed REQ-1 promise is gone from this screen', (
      WidgetTester tester,
    ) async {
      // The defect itself. `reqReviewFeeUnavailable` reads "We'll show the full price
      // before you pay", which is true on the review step where no quote has arrived yet.
      // Here the quote HAS arrived and is malformed: nothing recalculates, and the only
      // other exit is Decline. A sentence describing a next step that does not exist is
      // worse than no sentence, because the user waits for it.
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(screen(enpQuote(total: 2400)));
      await tester.pump();

      expect(find.text(l10n.reqReviewFeeUnavailable), findsNothing);
    });

    testWidgets('QT-08 a refused quote still shows the total it was refused for', (
      WidgetTester tester,
    ) async {
      // F1 and F2 compound: the user was told the parts do not add up without being shown
      // the figure they fail to match. Both halves are needed for the sentence to be
      // actionable at all.
      await tester.pumpWidget(screen(enpQuote(total: 2400)));
      await tester.pump();

      expect(find.text(PhFormats.currency(2400)), findsOneWidget);
    });
  });
}
