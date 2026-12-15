import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/payment/domain/external_payment.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';

/// VD-29: the 3% processing fee applies only to AltPayNet online payment. The server
/// charges a direct, PayMongo or cash quote without it, but prices the status of a quote
/// with no method or no payment intent yet with the card MDR.
const FeeBreakdown cardPriced = FeeBreakdown(
  notarialFeePhp: 1500,
  qreditsFeePhp: 50,
  convenienceFeePhp: 0,
  processingFeePhp: 47, // round(1550 * 3%)
  vatPhp: 192, // round(1597 * 12%)
  totalPhp: 1789,
);

QuotePayment status({
  List<String> available = const <String>[],
  bool external = false,
  int processing = 47,
}) => HttpRequestClient.parsePayment(<String, Object?>{
  'appointmentId': 'a1',
  'paid': false,
  'totalFeePhp': processing == 0 ? 1736 : 1789,
  'amountDuePhp': processing == 0 ? 1736 : 1789,
  if (external)
    'externalPayment': <String, Object?>{
      'method': 'gcash',
      'accountName': 'Atty. Maria Santos',
      'accountNumber': '09171234567',
    },
  if (available.isNotEmpty) 'availablePaymentChannels': available,
  'breakdown': <String, Object?>{
    'notarialFeePhp': 1500,
    'qreditsFeePhp': 50,
    'convenienceFeePhp': 0,
    'processingFeePhp': processing,
    'vatPhp': processing == 0 ? 186 : 192,
    'totalPhp': processing == 0 ? 1736 : 1789,
  },
}, fallbackId: 'a1');

BookingQuote review({String? channel}) => BookingQuote(
  appointmentId: 'r1',
  isPaymentRequired: true,
  totalFeePhp: 1500,
  isPaid: false,
  quoteAppointmentId: 'a1',
  paymentChannel: channel,
);

Future<void> pumpQuote(
  WidgetTester tester,
  BookingQuote quote, {
  ExternalQuotePayment? direct,
  int? directAmount,
}) async {
  await tester.binding.setSurfaceSize(const Size(402, 1400));
  addTearDown(() => tester.binding.setSurfaceSize(null));
  await tester.pumpWidget(
    MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: Scaffold(
        body: BookingQuoteScreen(
          quote: quote,
          onAccept: (DateTime? _) {},
          onPay: (DateTime? _) {},
          onCancel: () {},
          onBack: () {},
          onSelectPaymentChannel: (QuotePaymentChannel _) {},
          directPayment: direct,
          onSubmitProof: direct == null ? null : () {},
          directAmountDuePhp: directAmount,
        ),
      ),
    ),
  );
  await tester.pump();
}

List<String> feeTexts(WidgetTester tester) => tester
    .widgetList<Text>(
      find.descendant(
        of: find.byKey(const Key('booking-quote-fee')),
        matching: find.byType(Text),
      ),
    )
    .map((Text t) => t.data ?? '')
    .toList();

void main() {
  test('withoutProcessingFee takes out the fee and the VAT on it', () {
    final FeeBreakdown f = cardPriced.withoutProcessingFee();
    expect(f.processingFeePhp, 0);
    expect(f.vatPhp, 186);
    expect(f.totalPhp, 1736);
    expect(f.isConsistent, isTrue);
  });

  group('a locked channel', () {
    test('external: no processing fee in the total or the direct amount', () {
      final QuotePayment s = status(external: true);
      final BookingQuote q = review(channel: 'external').withCharge(s);
      expect(q.breakdown!.processingFeePhp, 0);
      expect(q.totalFeePhp, 1736);
      expect(review(channel: 'external').directAmountDueFor(s), 1736);
    });

    test('paymongo: no processing fee', () {
      final BookingQuote q = review(channel: 'paymongo').withCharge(status());
      expect(q.breakdown!.processingFeePhp, 0);
      expect(q.totalFeePhp, 1736);
    });

    test('cash: no processing fee', () {
      final BookingQuote q = review(channel: 'cash').withCharge(status());
      expect(q.totalFeePhp, 1736);
    });

    test('altpaynet: keeps the processing fee', () {
      final BookingQuote q = review(channel: 'altpaynet').withCharge(status());
      expect(q.breakdown!.processingFeePhp, 47);
      expect(q.totalFeePhp, 1789);
    });

    test('a server that already left the fee out is unchanged', () {
      final BookingQuote q = review(
        channel: 'external',
      ).withCharge(status(external: true, processing: 0));
      expect(q.totalFeePhp, 1736);
      expect(q.breakdown!.vatPhp, 186);
    });
  });

  group('choosing how to pay', () {
    testWidgets('card (PayMongo) preselected: no 3% fee', (
      WidgetTester tester,
    ) async {
      final BookingQuote q = review().withCharge(
        status(available: <String>['paymongo', 'external']),
      );
      await pumpQuote(tester, q);
      expect(
        find.byKey(const Key('booking-quote-channel-choice')),
        findsOneWidget,
      );
      final List<String> texts = feeTexts(tester);
      expect(texts, isNot(contains('Payment processing')));
      expect(texts, contains(PhFormats.currency(1736)));
      expect(texts, isNot(contains(PhFormats.currency(1789))));
    });

    testWidgets('direct payment picked: no 3% fee; AltPayNet picked: 3% fee', (
      WidgetTester tester,
    ) async {
      final BookingQuote q = review().withCharge(
        status(available: <String>['altpaynet', 'external']),
      );
      await pumpQuote(tester, q);
      // First offered is AltPayNet: the fee stays.
      expect(feeTexts(tester), contains(PhFormats.currency(1789)));

      await tester.tap(find.byKey(const Key('booking-quote-channel-external')));
      await tester.pumpAndSettle();
      final List<String> texts = feeTexts(tester);
      expect(texts, isNot(contains('Payment processing')));
      expect(texts, contains(PhFormats.currency(1736)));

      await tester.tap(
        find.byKey(const Key('booking-quote-channel-altpaynet')),
      );
      await tester.pumpAndSettle();
      expect(feeTexts(tester), contains(PhFormats.currency(1789)));
    });
  });
}
