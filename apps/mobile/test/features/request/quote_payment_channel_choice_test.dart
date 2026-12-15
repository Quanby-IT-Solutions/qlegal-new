import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';

/// #1186 — a notary may send a quote without choosing how it is paid. The payment status
/// then lists `availablePaymentChannels`, and the client records one with
/// `POST /appointments/{id}/booking-quote/payment-channel` before paying or accepting.
void main() {
  group('the channels the server lists', () {
    test('known ones, in order, without repeats', () {
      expect(
        QuotePaymentChannel.listFrom(<Object?>[
          'cash',
          'gift_card',
          'paymongo',
          'cash',
          7,
        ]),
        <QuotePaymentChannel>[
          QuotePaymentChannel.cash,
          QuotePaymentChannel.paymongo,
        ],
      );
      expect(QuotePaymentChannel.listFrom(null), isEmpty);
    });

    test('read off the payment status', () {
      final QuotePayment payment = HttpRequestClient.parsePayment(
        <String, Object?>{
          'appointmentId': 'a1',
          'paid': false,
          'totalFeePhp': 500,
          'availablePaymentChannels': <Object?>['external', 'cash'],
        },
        fallbackId: 'a1',
      );
      expect(payment.needsPaymentChannelChoice, isTrue);
      expect(payment.availablePaymentChannels, <QuotePaymentChannel>[
        QuotePaymentChannel.external,
        QuotePaymentChannel.cash,
      ]);

      final BookingQuote merged = const BookingQuote(
        appointmentId: 'r1',
        isPaymentRequired: true,
        totalFeePhp: 500,
        isPaid: false,
        quoteAppointmentId: 'a1',
      ).withCharge(payment);
      expect(merged.needsPaymentChannelChoice, isTrue);
    });

    test('a locked channel lists none', () {
      final QuotePayment payment = HttpRequestClient.parsePayment(
        <String, Object?>{'appointmentId': 'a1', 'paid': false},
        fallbackId: 'a1',
      );
      expect(payment.needsPaymentChannelChoice, isFalse);
    });
  });

  test('cash on a remote notarisation once cash is the chosen channel', () {
    const BookingQuote open = BookingQuote(
      appointmentId: 'r1',
      isPaymentRequired: true,
      totalFeePhp: 500,
      isPaid: false,
      sessionMode: SessionMode.remote,
    );
    const BookingQuote cash = BookingQuote(
      appointmentId: 'r1',
      isPaymentRequired: true,
      totalFeePhp: 500,
      isPaid: false,
      sessionMode: SessionMode.remote,
      paymentChannel: 'cash',
    );
    expect(open.allowsCashPayment, isFalse);
    expect(cash.allowsCashPayment, isTrue);
  });

  test('the choice is posted to the staging appointment', () async {
    final _Recorder recorder = _Recorder();
    await HttpRequestClient(
      Dio()..httpClientAdapter = recorder,
    ).selectQuotePaymentChannel('a1', QuotePaymentChannel.external);

    final RequestOptions sent = recorder.sent.single;
    expect(sent.method, 'POST');
    expect(
      sent.path,
      endsWith('/appointments/a1/booking-quote/payment-channel'),
    );
    expect(jsonDecode(jsonEncode(sent.data)), <String, Object?>{
      'paymentChannel': 'external',
    });
  });

  group('the quote screen', () {
    Future<void> pump(
      WidgetTester tester, {
      required void Function(QuotePaymentChannel) onSelect,
      List<QuotePaymentChannel> offered = const <QuotePaymentChannel>[
        QuotePaymentChannel.paymongo,
        QuotePaymentChannel.cash,
      ],
    }) async {
      await tester.binding.setSurfaceSize(const Size(402, 874));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: Scaffold(
            body: BookingQuoteScreen(
              quote: BookingQuote(
                appointmentId: 'r1',
                isPaymentRequired: true,
                totalFeePhp: 500,
                isPaid: false,
                quoteAppointmentId: 'a1',
                availablePaymentChannels: offered,
              ),
              onAccept: (DateTime? _) {},
              onPay: (DateTime? _) {},
              onCancel: () {},
              onBack: () {},
              onSelectPaymentChannel: onSelect,
            ),
          ),
        ),
      );
      await tester.pump();
    }

    testWidgets('asks how to pay instead of offering Pay', (
      WidgetTester tester,
    ) async {
      await pump(tester, onSelect: (QuotePaymentChannel _) {});
      expect(
        find.byKey(const Key('booking-quote-channel-choice')),
        findsOneWidget,
      );
      expect(
        // VD-29 redesign: PayMongo is drawn as its Card and QR Ph rows.
        find.byKey(const Key('booking-quote-channel-card')),
        findsOneWidget,
      );
      expect(
        find.byKey(const Key('booking-quote-channel-cash')),
        findsOneWidget,
      );
      expect(
        find.byKey(const Key('booking-quote-channel-external')),
        findsNothing,
      );
      expect(
        find.byKey(const Key('booking-quote-channel-continue')),
        findsOneWidget,
      );
      expect(find.byKey(const Key('booking-quote-cash')), findsNothing);
      expect(find.byKey(const Key('booking-quote-decline')), findsOneWidget);
    });

    testWidgets('sends the picked channel, the first one by default', (
      WidgetTester tester,
    ) async {
      final List<QuotePaymentChannel> chosen = <QuotePaymentChannel>[];
      await pump(tester, onSelect: chosen.add);

      await tester.tap(find.byKey(const Key('booking-quote-channel-continue')));
      await tester.pump();
      // VD-29: PayMongo (Card, QR Ph) is off for every notary, so the default is the
      // first channel still offered.
      expect(chosen, <QuotePaymentChannel>[QuotePaymentChannel.cash]);

      await tester.ensureVisible(
        find.byKey(const Key('booking-quote-channel-cash')),
      );
      await tester.tap(find.byKey(const Key('booking-quote-channel-cash')));
      await tester.pump();
      await tester.tap(find.byKey(const Key('booking-quote-channel-continue')));
      await tester.pump();
      expect(chosen.last, QuotePaymentChannel.cash);
    });
  });
}

class _Recorder implements HttpClientAdapter {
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
    return ResponseBody.fromString(
      '{}',
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}
