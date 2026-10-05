import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Replies per path, and records what was asked.
class _Router implements HttpClientAdapter {
  _Router(this.answers);
  final Map<String, String> answers;
  final List<RequestOptions> sent = <RequestOptions>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    sent.add(options);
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

/// `WN-186` — paying for a quote, without leaving the app for the website.
void main() {
  HttpRequestClient clientWith(_Router r) =>
      HttpRequestClient(Dio()..httpClientAdapter = r);

  group('WN186-T01 — starting a payment', () {
    test('stages an appointment, then asks for a checkout', () async {
      final _Router r = _Router(<String, String>{
        'quote-appointment': '{"appointmentId":"apt_1"}',
        'booking-quote/payment':
            '{"appointmentId":"apt_1","paid":false,"totalFeePhp":500,'
            '"checkoutUrl":"https://pay.example/x"}',
      });
      final QuotePayment p = await clientWith(
        r,
      ).startQuotePayment('r1', selectedSlot: DateTime.utc(2026, 9, 2, 1));

      expect(
        r.sent.first.path,
        endsWith('/document-review-requests/r1/quote-appointment'),
      );
      expect(
        jsonDecode(jsonEncode(r.sent.first.data)),
        containsPair('selectedSlot', '2026-09-02T01:00:00.000Z'),
      );
      expect(
        r.sent.last.path,
        endsWith('/appointments/apt_1/booking-quote/payment'),
        reason:
            'the payment routes are keyed on the staging appointment, not the request',
      );
      expect(p.checkoutUrl, 'https://pay.example/x');
      expect(p.isReadyToPay, isTrue);
    });

    test('an e-invoiced quote is not ready to pay, and says why', () async {
      // With `ESNAPPED_ENABLED=true` the server issues an invoice and emails it when the
      // payment status is read, so there is no checkout to open. Reading that null as "the
      // provider issued nothing" made the handoff report a failure to open a page that was
      // never meant to exist.
      final _Router r = _Router(<String, String>{
        'quote-appointment': '{"appointmentId":"apt_1"}',
        'booking-quote/payment':
            '{"appointmentId":"apt_1","paid":false,"totalFeePhp":1500,'
            '"checkoutUrl":null,"paymentProvider":"esnapped",'
            '"einvoiceEnabled":true,'
            '"einvoice":{"referenceNo":"INV-7","issuing":false}}',
      });
      final QuotePayment p = await clientWith(r).startQuotePayment('r1');

      expect(p.isInvoiced, isTrue);
      expect(
        p.isReadyToPay,
        isFalse,
        reason:
            'there is no page to open, and offering one would be a second '
            'settlement path for money already on an invoice',
      );
      expect(p.einvoiceReferenceNo, 'INV-7');
    });

    test('an absent e-invoice flag leaves the checkout alone', () async {
      // `== true`, never a truthy read: the field is absent unless the platform has
      // e-invoicing on, and reading that as invoiced would hide the checkout from every
      // client who is meant to use one.
      final _Router r = _Router(<String, String>{
        'quote-appointment': '{"appointmentId":"apt_1"}',
        'booking-quote/payment':
            '{"appointmentId":"apt_1","paid":false,"totalFeePhp":1500,'
            '"checkoutUrl":"https://pay.example/x"}',
      });
      final QuotePayment p = await clientWith(r).startQuotePayment('r1');

      expect(p.isInvoiced, isFalse);
      expect(p.isReadyToPay, isTrue);
    });

    test('no appointment id is refused, never guessed at', () async {
      // A checkout opened on a guess would take money for an appointment nobody can find.
      await expectLater(
        clientWith(
          _Router(<String, String>{'quote-appointment': '{}'}),
        ).startQuotePayment('r1'),
        throwsA(isA<Object>()),
      );
    });
  });

  group('WN187-T01 — no checkout is asked for when the server stands in', () {
    test('a simulate-enabled server is never sent to the provider', () async {
      // The web client skips creating a checkout for exactly this case. Asking anyway calls
      // TLPE, which answers with no payment options and fails the whole attempt — which is
      // what a real payment attempt did (`WN-187`).
      final _Router r = _Router(<String, String>{
        'quote-appointment': '{"appointmentId":"apt_1"}',
        'booking-quote/payment':
            '{"appointmentId":"apt_1","paid":false,"totalFeePhp":500,'
            '"devSimulateEnabled":true}',
      });
      final QuotePayment p = await clientWith(r).startQuotePayment('r1');

      expect(p.canSimulate, isTrue);
      expect(
        r.sent.where(
          (RequestOptions o) =>
              o.method == 'POST' && o.path.contains('booking-quote/payment'),
        ),
        isEmpty,
        reason: 'creating a checkout is what reached TLPE and failed',
      );
    });

    test('a normal server still gets a checkout', () async {
      final _Router r = _Router(<String, String>{
        'quote-appointment': '{"appointmentId":"apt_1"}',
        'booking-quote/payment':
            '{"appointmentId":"apt_1","paid":false,"totalFeePhp":500,'
            '"checkoutUrl":"https://pay.example/x"}',
      });
      final QuotePayment p = await clientWith(r).startQuotePayment('r1');
      expect(p.canSimulate, isFalse);
      expect(p.checkoutUrl, 'https://pay.example/x');
      expect(
        r.sent.where(
          (RequestOptions o) =>
              o.method == 'POST' && o.path.contains('booking-quote/payment'),
        ),
        isNotEmpty,
      );
    });

    test('an already-paid quote is not sent to pay again', () async {
      final _Router r = _Router(<String, String>{
        'quote-appointment': '{"appointmentId":"apt_1"}',
        'booking-quote/payment':
            '{"appointmentId":"apt_1","paid":true,"totalFeePhp":500}',
      });
      final QuotePayment p = await clientWith(r).startQuotePayment('r1');
      expect(p.isPaid, isTrue);
      expect(
        r.sent.where(
          (RequestOptions o) =>
              o.method == 'POST' && o.path.contains('booking-quote/payment'),
        ),
        isEmpty,
        reason: 'sending a user to pay twice is the worst possible answer',
      );
    });

    test('the stand-in is only ever what the server reported', () {
      // Never inferred from the build: a release app cannot show it by mistake because the
      // flag comes from a server that is in development with the skip configured.
      const QuotePayment silent = QuotePayment(
        appointmentId: 'apt_1',
        isPaid: false,
        totalFeePhp: 500,
      );
      expect(silent.canSimulate, isFalse);
    });
  });

  group('WN186-T02 — an unreadable answer is not a paid one', () {
    test('missing paid reads as unpaid', () async {
      final QuotePayment p = await clientWith(
        _Router(<String, String>{'booking-quote/payment': '{}'}),
      ).quotePaymentStatus('apt_1');
      expect(
        p.isPaid,
        isFalse,
        reason:
            'treating an unreadable answer as settled would let the app accept a quote '
            'nobody has paid for',
      );
    });

    test('paid is only true when the server says so', () async {
      final QuotePayment p = await clientWith(
        _Router(<String, String>{
          'booking-quote/payment': '{"paid":true,"totalFeePhp":500}',
        }),
      ).quotePaymentStatus('apt_1');
      expect(p.isPaid, isTrue);
    });
  });

  group('WN186-T03 — accepting says which route was taken', () {
    test('an online payment is declared, and cash never is', () async {
      final _Router r = _Router(<String, String>{
        'accept-quote': '{"id":"r1"}',
      });
      await clientWith(r).acceptReviewQuote('r1', wasPaidOnline: true);
      final Map<String, Object?> body =
          jsonDecode(jsonEncode(r.sent.single.data)) as Map<String, Object?>;
      expect(body['paymentMethod'], 'online');
      // bookingQuoteCashAllowed permits cash only for an in-person session (`WN-185`).
      expect(body['paymentMethod'], isNot('cash'));
    });

    test('an unpaid acceptance declares nothing', () async {
      final _Router r = _Router(<String, String>{
        'accept-quote': '{"id":"r1"}',
      });
      await clientWith(r).acceptReviewQuote('r1');
      final Map<String, Object?> body =
          jsonDecode(jsonEncode(r.sent.single.data)) as Map<String, Object?>;
      expect(body.containsKey('paymentMethod'), isFalse);
    });
  });

  group('WN186-T04 — the screen offers paying, not a website', () {
    Widget wrap(Widget child) => MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: Scaffold(body: child),
    );

    BookingQuote priced() => const BookingQuote(
      appointmentId: 'r1',
      isPaymentRequired: true,
      totalFeePhp: 500,
      isPaid: false,
      documentLines: <QuotedDocument>[
        QuotedDocument(label: 'Affidavit of Loss', feePhp: 500),
      ],
    );

    testWidgets('a priced quote offers to pay, naming the amount', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        wrap(
          BookingQuoteScreen(
            quote: priced(),
            onAccept: (DateTime? _) {},
            onPay: (DateTime? _) {},
            onCancel: () {},
            onBack: () {},
          ),
        ),
      );
      await tester.pump();

      // A button that says only "Pay" asks for agreement to a number the user has to
      // remember from further up the screen.
      expect(find.text(l10n.reqQuotePayAction('₱500.00')), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('without payment available it still says why', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        wrap(
          BookingQuoteScreen(
            quote: priced(),
            onAccept: (DateTime? _) {},
            onCancel: () {},
            onBack: () {},
          ),
        ),
      );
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

    testWidgets('after opening the checkout it offers to check', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        wrap(
          BookingQuoteScreen(
            quote: priced(),
            isAwaitingPayment: true,
            onAccept: (DateTime? _) {},
            onPay: (DateTime? _) {},
            onCheckPayment: () {},
            onCancel: () {},
            onBack: () {},
          ),
        ),
      );
      await tester.pump();

      expect(find.text(l10n.reqQuotePayCheck), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  });
}
