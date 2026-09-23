import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// PAL-16 (`QA-PAY-1` "the screen states one price and the charge is another") — the
/// client's quote screen printed `quoteTotalPhp`, the ENP's own typed notarial fee, as
/// "Total to pay" and on the button "Pay ₱500.00 and accept". The server then charges the
/// meeting breakdown total, which is that fee plus a Qredits fee, processing and VAT — in
/// the controlled run on staging, ₱500 quoted and ₱750 charged, none of the extra ₱250
/// shown anywhere before the tap.
///
/// **Fixture shape, matching the controlled run exactly**: notarial 500 (what `reviewQuote`
/// reports and what the ENP's document line shows), server charge breakdown
/// `notarial 500 + qreditsFeePhp 150 (3 consumed) + processingFeePhp 20 + vatPhp 80 =
/// totalPhp 750`.
void main() {
  /// The staging appointment's real charge, as `GET
  /// /appointments/{id}/booking-quote/payment` returns it.
  Map<String, Object?> chargeJson({int totalFeePhp = 750}) => <String, Object?>{
    'appointmentId': 'appt-1',
    'paid': false,
    'totalFeePhp': totalFeePhp,
    'breakdown': <String, Object?>{
      'notarialFeePhp': 500,
      'qreditsFeePhp': 150,
      'qreditsConsumed': 3,
      'convenienceFeePhp': 0,
      'processingFeePhp': 20,
      'vatPhp': 80,
      'totalPhp': totalFeePhp,
      'processingFeeLabel': 'Card · 3%',
    },
  };

  QuotePayment charge({int totalFeePhp = 750}) =>
      HttpRequestClient.paymentForTest(
        chargeJson(totalFeePhp: totalFeePhp),
        fallbackId: 'appt-1',
      );

  /// What `reviewQuote` reports before any charge is merged in — the ENP's own figure,
  /// the defect's whole premise: this is ₱500, and it must never reach the button or
  /// "Total to pay" once a charge exists to fetch.
  BookingQuote baseQuote({String? quoteAppointmentId = 'appt-1'}) =>
      BookingQuote(
        appointmentId: 'r1',
        isPaymentRequired: true,
        totalFeePhp: 500,
        isPaid: false,
        documentLines: const <QuotedDocument>[
          QuotedDocument(label: 'Deed of Sale', feePhp: 500),
        ],
        quoteAppointmentId: quoteAppointmentId,
      );

  group('PAL16-T05 — reviewQuote reads where the real charge lives', () {
    test(
      'quoteAppointmentId comes off the same GET, no second round trip to find it',
      () async {
        final Dio dio = Dio()
          ..httpClientAdapter = _Router(<String, String>{
            'document-review-requests/r1':
                '{"quoteSentAt":"2026-09-21T16:09:00.000Z",'
                '"quoteTotalPhp":500,"status":"quote_sent",'
                '"quoteAppointmentId":"appt-1",'
                '"files":[{"documentType":"Deed of Sale","feePhp":500}]}',
          });
        final BookingQuote? quote = await HttpRequestClient(
          dio,
        ).reviewQuote('r1');

        expect(quote, isNotNull);
        expect(quote!.totalFeePhp, 500, reason: "the ENP's figure, unmerged");
        expect(quote.quoteAppointmentId, 'appt-1');
      },
    );

    test(
      'a free quote (no staging appointment) reports null, not a guess',
      () async {
        final Dio dio = Dio()
          ..httpClientAdapter = _Router(<String, String>{
            'document-review-requests/r1':
                '{"quoteSentAt":"2026-09-21T16:09:00.000Z",'
                '"quoteTotalPhp":null,"status":"quote_sent"}',
          });
        final BookingQuote? quote = await HttpRequestClient(
          dio,
        ).reviewQuote('r1');

        expect(quote!.quoteAppointmentId, isNull);
        expect(quote.totalFeePhp, 0);
      },
    );
  });

  group('PAL16-T06 — withCharge overlays the real number, not the ENP\'s', () {
    test('total, breakdown and isPaymentRequired all come from the charge', () {
      final BookingQuote merged = baseQuote().withCharge(charge());

      expect(
        merged.totalFeePhp,
        750,
        reason: 'the controlled run\'s actual charge',
      );
      expect(merged.isPaymentRequired, isTrue);
      expect(merged.breakdown!.qreditsFeePhp, 150);
      expect(merged.breakdown!.isConsistent, isTrue);
      // Untouched by the merge — the charge endpoint knows nothing about either.
      expect(merged.documentLines, hasLength(1));
      expect(merged.documentLines.single.feePhp, 500);
      expect(merged.appointmentId, 'r1');
    });

    test(
      'isItemisable reads the breakdown first when documentLines and a breakdown both exist',
      () {
        // This is the exact combination PAL-16 introduces and the old getter never saw:
        // an ENP's per-document line (500) that does not sum to the real total (750). The
        // OLD ordering (documentLines first) would call this "these lines don't add up"
        // and refuse to let the user accept a perfectly good, server-consistent quote.
        final BookingQuote merged = baseQuote().withCharge(charge());
        expect(merged.isItemisable, isTrue);
      },
    );

    test(
      'documentLines-only itemisation still works when there is no breakdown',
      () {
        // The ordinary ENP path, unaffected by the reorder: no breakdown at all, so the
        // lines are checked against the total exactly as before.
        const BookingQuote quote = BookingQuote(
          appointmentId: 'r1',
          isPaymentRequired: true,
          totalFeePhp: 1500,
          isPaid: false,
          documentLines: <QuotedDocument>[
            QuotedDocument(label: 'Affidavit', feePhp: 1000),
            QuotedDocument(label: 'Deed', feePhp: 500),
          ],
        );
        expect(quote.isItemisable, isTrue);

        const BookingQuote mismatched = BookingQuote(
          appointmentId: 'r1',
          isPaymentRequired: true,
          totalFeePhp: 2400,
          isPaid: false,
          documentLines: <QuotedDocument>[
            QuotedDocument(label: 'Affidavit', feePhp: 1000),
            QuotedDocument(label: 'Deed', feePhp: 500),
          ],
        );
        expect(mismatched.isItemisable, isFalse);
      },
    );
  });

  group('PAL16-T07 — the quote screen shows the charge, not the quote', () {
    Widget screen({
      BookingQuote? quote,
      bool isChargePending = false,
      String? chargeFailureMessage,
    }) => MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: Scaffold(
        body: BookingQuoteScreen(
          quote: quote,
          isChargePending: isChargePending,
          chargeFailureMessage: chargeFailureMessage,
          onAccept: (DateTime? _) {},
          onPay: (DateTime? _) {},
          onCancel: () {},
          onBack: () {},
        ),
      ),
    );

    testWidgets('resolved: the button reads 750, the breakdown card shows all rows, '
        'and Total to pay is 750', (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      final BookingQuote merged = baseQuote().withCharge(charge());

      await tester.pumpWidget(screen(quote: merged));
      await tester.pump();

      expect(
        find.text(l10n.reqQuotePayAction(PhFormats.currency(750))),
        findsOneWidget,
        reason: 'the button must name the charge, not the ENP figure',
      );
      expect(
        find.text(l10n.reqQuotePayAction(PhFormats.currency(500))),
        findsNothing,
        reason:
            'the defect this ticket closes: ₱500 must never be the button\'s amount',
      );
      // The breakdown card: notarial, platform (qredits), processing (with its label) and
      // VAT — the same rows PAL-16's first commit taught RequestFeeCard to draw.
      expect(find.text(l10n.reqReviewFeeNotarial), findsOneWidget);
      expect(find.text(l10n.reqReviewFeePlatform), findsOneWidget);
      expect(find.text('Card · 3%'), findsOneWidget);
      expect(find.text(l10n.reqReviewFeeVat), findsOneWidget);
      // "Total to pay" — RequestFeeCard's own total line — reads 750.
      expect(find.text(l10n.reqReviewTotal), findsOneWidget);
      expect(find.textContaining(PhFormats.currency(750)), findsWidgets);
      // The per-document line item legitimately still shows the ENP's own figure — that
      // is not the defect, and the ticket says these lines can stay. Only the TOTAL and
      // the button amount were wrong before the fix.
      expect(find.text('Deed of Sale'), findsOneWidget);
    });

    testWidgets(
      'pending: 500 is never shown as the total, and the button is disabled',
      (WidgetTester tester) async {
        final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
        await tester.pumpWidget(
          screen(quote: baseQuote(), isChargePending: true),
        );
        await tester.pump();

        expect(
          find.text(l10n.reqQuotePayAction(PhFormats.currency(500))),
          findsNothing,
          reason: 'the wrong total must not appear on the button while pending',
        );
        expect(
          find.text(l10n.reqReviewTotal),
          findsNothing,
          reason:
              '"Total to pay" is not shown at all until the real number is known',
        );
        expect(
          find.text(l10n.reqQuoteCheckingTotal),
          findsWidgets,
          reason: 'shown both in the price card and as the disabled reason',
        );
        final QButton primary = tester.widget<QButton>(
          find.byType(QButton).first,
        );
        expect(primary.onPressed, isNull);
      },
    );

    testWidgets(
      'failed: 500 is never shown as the total, and the refusal is stated',
      (WidgetTester tester) async {
        final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
        const String failure = 'No internet connection.';
        await tester.pumpWidget(
          screen(quote: baseQuote(), chargeFailureMessage: failure),
        );
        await tester.pump();

        expect(
          find.text(l10n.reqQuotePayAction(PhFormats.currency(500))),
          findsNothing,
          reason:
              'a failed fetch is not license to fall back to the ENP figure',
        );
        expect(find.text(l10n.reqReviewTotal), findsNothing);
        expect(find.text(failure), findsWidgets);
        final QButton primary = tester.widget<QButton>(
          find.byType(QButton).first,
        );
        expect(primary.onPressed, isNull);
      },
    );

    testWidgets(
      'a free quote (no quoteAppointmentId) is unaffected by any of this',
      (WidgetTester tester) async {
        // The old, unmerged behaviour for the case PAL-16 leaves alone: no staging
        // appointment, nothing to fetch, isPaymentRequired stays the ENP's own reading.
        final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
        const BookingQuote free = BookingQuote(
          appointmentId: 'r1',
          isPaymentRequired: false,
          totalFeePhp: 0,
          isPaid: false,
        );
        await tester.pumpWidget(screen(quote: free));
        await tester.pump();

        expect(find.text(l10n.reqQuoteAccept), findsOneWidget);
        final QButton primary = tester.widget<QButton>(
          find.byType(QButton).first,
        );
        expect(primary.onPressed, isNotNull);
      },
    );
  });

  group('PAL16-T08 — every scale, with the real charge showing', () {
    testWidgets('the resolved charge holds at 100/150/200%', (
      WidgetTester tester,
    ) async {
      final BookingQuote merged = baseQuote().withCharge(charge());
      await SnapshotHarness.verify(
        tester,
        name: 'pal-16/booking-quote-charged',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => BookingQuoteScreen(
          quote: merged,
          onAccept: (DateTime? _) {},
          onPay: (DateTime? _) {},
          onCancel: () {},
          onBack: () {},
        ),
      );
    });
  });

  group('PAL16-T09 — a missing charge is an error, never the ENP figure', () {
    test('a not-found on the charge fetch surfaces as a failure, so the screen shows its '
        'refusal instead of falling back to the unmerged quote', () async {
      // Retry off: Riverpod 3 retries a failed provider on a backoff, which in the app
      // keeps the screen on "checking the total" before the refusal lands. The test wants
      // the refusal itself, not the wait.
      final ProviderContainer container = ProviderContainer(
        retry: (_, _) => null,
        overrides: [
          requestClientProvider.overrideWithValue(_ChargeNotFoundClient()),
        ],
      );
      addTearDown(container.dispose);

      // Listened, not read: an auto-dispose provider read once is disposed as soon as
      // the read returns, and the test would then see the disposal, not the fetch.
      final ProviderSubscription<Future<QuotePayment?>> charge = container
          .listen(reviewQuoteChargeProvider('apt-gone').future, (_, _) {});
      await expectLater(
        charge.read(),
        throwsA(
          isA<QFailure>().having(
            (QFailure f) => f.kind,
            'kind',
            FailureKind.notFound,
          ),
        ),
      );
    });
  });
}

/// Answers per path fragment — the same small fake Dio adapter `wir14_test.dart` and
/// `req2_payment_test.dart` each define locally.
class _Router implements HttpClientAdapter {
  _Router(this.answers);
  final Map<String, String> answers;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    final String key = answers.keys.firstWhere(
      (String k) => options.path.contains(k),
      orElse: () => '',
    );
    return ResponseBody.fromString(
      key.isEmpty ? '{}' : answers[key]!,
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

class _ChargeNotFoundClient extends Fake implements RequestClient {
  @override
  Future<QuotePayment> quotePaymentStatus(String appointmentId) async =>
      throw const QFailure(
        kind: FailureKind.notFound,
        recovery: FailureRecovery.retry,
        supportCode: 'QL404',
      );
}
