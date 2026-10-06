import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';

import '../../support/harness.dart';
import 'wir14_test.dart' show shellLike;

/// CON-7 (PAL-58) — the consultation money path, pinned in the shape it actually carries.
///
/// A consultation quote has no document lines, a platform breakdown, a length, possibly
/// offered times, and is remote only. Every branch below already existed and had only
/// been exercised with a notarisation.
///
/// **The payloads are built from the contracts, not recorded from staging**
/// (`DocumentReviewRequestSchema`, `MeetingPaymentStatusSchema`): no consultation quote
/// existed on staging to record. The live proof is CON-21's device pass.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  BookingQuote consultation({
    SessionMode? mode = SessionMode.remote,
    List<DateTime> slots = const <DateTime>[],
  }) => BookingQuote(
    appointmentId: 'r1',
    isPaymentRequired: true,
    totalFeePhp: 50,
    isPaid: false,
    sessionMode: mode,
    purpose: AppointmentPurpose.consultation,
    durationMinutes: 60,
    offeredSlots: slots,
  );

  group('CON7-T01: a consultation quote is itemisable and adds up', () {
    test('with the Qredits line the server bills today', () {
      const FeeBreakdown fee = FeeBreakdown(
        notarialFeePhp: 100,
        qreditsConsumed: 2,
        qreditsFeePhp: 100,
        convenienceFeePhp: 0,
        processingFeePhp: 15,
        vatPhp: 26,
        totalPhp: 241,
      );
      final BookingQuote quote = consultation().withCharge(
        const QuotePayment(
          appointmentId: 'a1',
          isPaid: false,
          totalFeePhp: 241,
          breakdown: fee,
        ),
      );
      expect(quote.documentLines, isEmpty);
      expect(quote.isItemisable, isTrue);
      expect(100 + 100 + 0 + 15 + 26, quote.totalFeePhp);
    });

    test('without it, once CON-BE-1 lands', () {
      const FeeBreakdown fee = FeeBreakdown(
        notarialFeePhp: 100,
        convenienceFeePhp: 0,
        processingFeePhp: 15,
        vatPhp: 14,
        totalPhp: 129,
      );
      final BookingQuote quote = consultation().withCharge(
        const QuotePayment(
          appointmentId: 'a1',
          isPaid: false,
          totalFeePhp: 129,
          breakdown: fee,
        ),
      );
      expect(quote.isItemisable, isTrue);
    });
  });

  test('CON7-T02: a consultation never allows cash, at any session mode', () {
    for (final SessionMode? mode in <SessionMode?>[
      ...SessionMode.values,
      null,
    ]) {
      expect(
        consultation(mode: mode).allowsCashPayment,
        isFalse,
        reason: 'mode $mode',
      );
    }
  });

  testWidgets(
    'CON7-T03: offered times block accepting until one is chosen, and say why',
    (WidgetTester tester) async {
      final List<DateTime?> accepted = <DateTime?>[];
      await pumpComponent(
        tester,
        BookingQuoteScreen(
          quote: consultation(slots: <DateTime>[DateTime.utc(2026, 10, 7, 6)])
              .withCharge(
                const QuotePayment(
                  appointmentId: 'a1',
                  isPaid: false,
                  totalFeePhp: 129,
                  breakdown: FeeBreakdown(
                    notarialFeePhp: 100,
                    convenienceFeePhp: 0,
                    processingFeePhp: 15,
                    vatPhp: 14,
                    totalPhp: 129,
                  ),
                ),
              ),
          onAccept: accepted.add,
          onPay: accepted.add,
          onCancel: () {},
          onBack: () {},
        ),
        chrome: PumpChrome.page,
        theme: AppTheme.light(),
      );
      expect(find.text('Choose one of the times above first.'), findsOneWidget);
      expect(accepted, isEmpty);
    },
  );

  test('CON7-T04: accept, pay, then status ends paid with a receipt', () async {
    final _Scripted server = _Scripted();
    final HttpRequestClient client = HttpRequestClient(shellLike(server));

    final QuotePayment started = await client.startQuotePayment('r1');
    expect(started.appointmentId, 'apt-1');
    expect(started.checkoutUrl, 'https://pay.example/checkout');

    final QuotePayment status = await client.quotePaymentStatus('apt-1');
    expect(status.isPaid, isTrue);
    expect(status.reference, 'pi_123');
    expect(status.hasReceipt, isTrue);

    await client.acceptReviewQuote('r1', wasPaidOnline: true);
    final Map<String, Object?> body =
        jsonDecode(jsonEncode(server.posts.last.data)) as Map<String, Object?>;
    expect(body['paymentMethod'], 'online');
    expect(body.containsKey('selectedSlot'), isFalse);
  });
}

/// Answers the quote-payment sequence the way the server would for a consultation.
class _Scripted implements HttpClientAdapter {
  final List<RequestOptions> posts = <RequestOptions>[];
  int _statusReads = 0;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    if (options.method == 'POST') posts.add(options);
    final String path = options.path;
    final Map<String, Object?> breakdown = <String, Object?>{
      'notarialFeePhp': 100,
      'qreditsConsumed': 2,
      'qreditsFeePhp': 100,
      'convenienceFeePhp': 0,
      'processingFeePhp': 15,
      'vatPhp': 26,
      'totalPhp': 241,
    };
    Map<String, Object?> reply;
    if (options.method == 'GET' && path.endsWith('/booking-quote/payment')) {
      // First read: unpaid (startQuotePayment checks before asking for a checkout).
      // Second read: paid, after the provider settled.
      final bool paid = _statusReads++ > 0;
      reply = <String, Object?>{
        'appointmentId': 'apt-1',
        'paid': paid,
        'totalFeePhp': 241,
        'breakdown': breakdown,
        if (paid) 'paymentIntentId': 'pi_123',
        if (paid) 'paymentProvider': 'altpaynet',
      };
    } else if (path.endsWith('/booking-quote/payment')) {
      reply = <String, Object?>{
        'appointmentId': 'apt-1',
        'paid': false,
        'totalFeePhp': 241,
        'checkoutUrl': 'https://pay.example/checkout',
        'breakdown': breakdown,
      };
    } else if (path.contains('accept')) {
      reply = <String, Object?>{'ok': true};
    } else {
      // The quote-appointment staging call.
      reply = <String, Object?>{'appointmentId': 'apt-1'};
    }
    return ResponseBody.fromString(
      jsonEncode(reply),
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}
