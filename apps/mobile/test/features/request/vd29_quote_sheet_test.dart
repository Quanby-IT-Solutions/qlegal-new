import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/payment/domain/external_payment.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';

/// VD-29: the Review quote bottom sheet redesign.
QuotePayment status({List<String> available = const <String>[], bool external = false}) =>
    HttpRequestClient.parsePayment(<String, Object?>{
      'appointmentId': 'a1',
      'paid': false,
      'totalFeePhp': 1789,
      'amountDuePhp': 1789,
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
        'processingFeePhp': 47,
        'vatPhp': 192,
        'totalPhp': 1789,
      },
    }, fallbackId: 'a1');

BookingQuote review({
  String? channel,
  AppointmentPurpose purpose = AppointmentPurpose.notarization,
}) => BookingQuote(
  appointmentId: 'r1',
  isPaymentRequired: true,
  totalFeePhp: 1500,
  isPaid: false,
  quoteAppointmentId: 'a1',
  paymentChannel: channel,
  purpose: purpose,
  documentLines: const <QuotedDocument>[
    QuotedDocument(label: 'Affidavit of Loss', feePhp: 1500),
  ],
);

int declined = 0;
int accepted = 0;
int paid = 0;
int proof = 0;
int closed = 0;
QuotePaymentChannel? chosen;

Future<void> pumpSheet(
  WidgetTester tester,
  BookingQuote quote, {
  ExternalQuotePayment? direct,
}) async {
  declined = accepted = paid = proof = closed = 0;
  chosen = null;
  await tester.binding.setSurfaceSize(const Size(402, 1800));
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
          inSheet: true,
          onAccept: (DateTime? _) => accepted++,
          onPay: (DateTime? _) => paid++,
          onCancel: () => declined++,
          onBack: () => closed++,
          onSelectPaymentChannel: (QuotePaymentChannel c) => chosen = c,
          directPayment: direct,
          onSubmitProof: direct == null ? null : () => proof++,
        ),
      ),
    ),
  );
  await tester.pump();
}

String totalText(WidgetTester tester) =>
    tester.widget<Text>(find.byKey(const Key('request-fee-summary-total'))).data!;

bool rowEnabled(WidgetTester tester, String key) {
  final Semantics s = tester.widget<Semantics>(
    find.descendant(of: find.byKey(Key(key)), matching: find.byType(Semantics)).first,
  );
  return s.properties.enabled ?? true;
}

void main() {
  testWidgets('sheet header: handle, Review quote, X; no eyebrow or page title', (
    WidgetTester tester,
  ) async {
    await pumpSheet(tester, review(channel: 'altpaynet').withCharge(status()));
    expect(find.text('Review quote'), findsWidgets);
    await tester.tap(find.byKey(const Key('booking-quote-sheet-close')));
    await tester.pump();
    expect(closed, 1);
    expect(find.text('Review notary quote'), findsNothing);
    expect(find.text('New notarization request'), findsNothing);
  });

  testWidgets('outlined fee summary with rows, divider and bold Total', (
    WidgetTester tester,
  ) async {
    await pumpSheet(tester, review(channel: 'altpaynet').withCharge(status()));
    final Finder card = find.byKey(const Key('request-fee-summary'));
    expect(card, findsOneWidget);
    final BoxDecoration d =
        tester.widget<Container>(card).decoration! as BoxDecoration;
    expect(d.border, isNotNull);
    expect(find.descendant(of: card, matching: find.text('Notarial fee')), findsOneWidget);
    expect(find.descendant(of: card, matching: find.byType(Divider)), findsOneWidget);
    expect(find.descendant(of: card, matching: find.text('Total')), findsOneWidget);
    final Text total = tester.widget<Text>(
      find.byKey(const Key('request-fee-summary-total')),
    );
    expect(total.style?.fontWeight, FontWeight.w700);
    expect(find.text('Total to pay'), findsNothing);
  });

  testWidgets('removed elements are gone', (WidgetTester tester) async {
    await pumpSheet(tester, review().withCharge(
      status(available: <String>['paymongo', 'external']),
    ));
    expect(
      find.text('The notary has reviewed your request and provided the available quote.'),
      findsNothing,
    );
    expect(find.text("What you're paying for"), findsNothing);
    expect(find.text('Affidavit of Loss'), findsNothing);
    expect(
      find.text('Your notary left the payment method to you. Choose one, then continue.'),
      findsNothing,
    );
    expect(find.text('Before your session'), findsNothing);
  });

  testWidgets('consultation without PayMongo: Card and QR Ph greyed, not selectable', (
    WidgetTester tester,
  ) async {
    await pumpSheet(
      tester,
      review(purpose: AppointmentPurpose.consultation)
          .withCharge(status(available: <String>['external'])),
    );
    expect(find.text('Payment method'), findsOneWidget);
    expect(find.byKey(const Key('booking-quote-channel-card')), findsOneWidget);
    expect(find.byKey(const Key('booking-quote-channel-qrph')), findsOneWidget);
    expect(find.byKey(const Key('booking-quote-channel-external')), findsOneWidget);
    expect(find.text('Card'), findsOneWidget);
    expect(find.text('QR Ph'), findsOneWidget);
    expect(find.text('Direct payment'), findsOneWidget);
    expect(find.text('Not available for this notary'), findsNWidgets(2));
    expect(rowEnabled(tester, 'booking-quote-channel-card'), isFalse);
    expect(rowEnabled(tester, 'booking-quote-channel-qrph'), isFalse);
    await tester.tap(find.byKey(const Key('booking-quote-channel-card')), warnIfMissed: false);
    await tester.pump();
    expect(
      tester.widget<Semantics>(find.descendant(
        of: find.byKey(const Key('booking-quote-channel-card')),
        matching: find.byType(Semantics),
      ).first).properties.checked,
      isNot(true),
    );
  });

  testWidgets(
    'PayMongo offered by the server: Card and QR Ph still greyed (VD-29 flag off); '
    'only offered methods',
    (
    WidgetTester tester,
  ) async {
    await pumpSheet(
      tester,
      review(purpose: AppointmentPurpose.consultation).withCharge(
        status(available: <String>['paymongo', 'external']),
      ),
    );
    // VD-29: PayMongo is switched off for every notary for now.
    expect(paymongoEnabledForClients, isFalse);
    expect(rowEnabled(tester, 'booking-quote-channel-card'), isFalse);
    expect(rowEnabled(tester, 'booking-quote-channel-qrph'), isFalse);
    expect(find.text('Not available for this notary'), findsNWidgets(2));
    expect(find.byKey(const Key('booking-quote-channel-altpaynet')), findsNothing);
    expect(find.byKey(const Key('booking-quote-channel-cash')), findsNothing);
    expect(find.text("Pay your notary directly, then upload proof"), findsOneWidget);
  });

  testWidgets('the 3% fee is in the Total only for AltPayNet online payment', (
    WidgetTester tester,
  ) async {
    await pumpSheet(
      tester,
      review().withCharge(status(available: <String>['altpaynet', 'external'])),
    );
    await tester.tap(find.byKey(const Key('booking-quote-channel-altpaynet')));
    await tester.pumpAndSettle();
    final String withFee = totalText(tester);
    await tester.tap(find.byKey(const Key('booking-quote-channel-external')));
    await tester.pumpAndSettle();
    final String without = totalText(tester);
    expect(withFee, isNot(without));
  });

  testWidgets('Accept quote records the picked method; Decline declines', (
    WidgetTester tester,
  ) async {
    await pumpSheet(
      tester,
      review().withCharge(status(available: <String>['paymongo', 'external'])),
    );
    expect(find.byKey(const Key('booking-quote-actions-row')), findsOneWidget);
    expect(find.text('Decline'), findsOneWidget);
    await tester.tap(find.byKey(const Key('booking-quote-channel-external')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('booking-quote-channel-continue')));
    await tester.pump();
    expect(chosen, QuotePaymentChannel.external);
    await tester.tap(find.byKey(const Key('booking-quote-decline')));
    await tester.pumpAndSettle();
    expect(declined, 1);
  });

  testWidgets('a locked quote: Accept quote pays', (WidgetTester tester) async {
    await pumpSheet(tester, review(channel: 'altpaynet').withCharge(status()));
    final Finder row = find.byKey(const Key('booking-quote-actions-row'));
    expect(row, findsOneWidget);
    await tester.tap(find.descendant(of: row, matching: find.textContaining('Pay')));
    await tester.pump();
    expect(paid, 1);
  });

  testWidgets('direct payment keeps the proof flow', (WidgetTester tester) async {
    final BookingQuote q = review(channel: 'external').withCharge(status(external: true));
    await pumpSheet(tester, q, direct: status(external: true).externalPayment);
    final Finder submit = find.textContaining('Submit proof');
    expect(submit, findsWidgets);
    await tester.tap(submit.first);
    await tester.pump();
    expect(proof, 1);
  });
}

