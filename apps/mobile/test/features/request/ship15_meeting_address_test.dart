import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/presentation/widgets/booking_quote_content.dart';

import '../../support/harness.dart';
import 'wir14_test.dart' show shellLike;

/// SHIP-15 (PAL-169): the client is told where an in-person session happens.
///
/// The notary must now give a meeting address to send an in-person quote; the server
/// returns it on the review request as `quoteMeetingAddress`. These read the server's
/// answer the way the app does and check what the client is shown.
void main() {
  Future<BookingQuote> read(Map<String, Object?> extra) async {
    final BookingQuote? quote = await HttpRequestClient(
      shellLike(
        _Answer(<String, Object?>{
          'id': 'r1',
          'status': 'quote_sent',
          'quoteSentAt': '2026-10-09T03:00:00.000Z',
          'quoteTotalPhp': 450,
          'sessionMode': 'in_person',
          'files': <Object?>[],
          ...extra,
        }),
      ),
    ).reviewQuote('r1');
    return quote!;
  }

  Future<void> pumpQuote(WidgetTester tester, BookingQuote quote) =>
      pumpComponent(
        tester,
        BookingQuoteContent(
          quote: quote,
          selectedSlot: null,
          isAccepted: false,
          isAwaitingPayment: false,
          onSlotSelected: (DateTime _) {},
        ),
        theme: AppTheme.light(),
      );

  test(
    'SHIP15-T01: the address is read trimmed, and blank reads as none',
    () async {
      expect(
        (await read(<String, Object?>{
          'quoteMeetingAddress': '  123 Ayala Ave, Makati City ',
        })).meetingAddress,
        '123 Ayala Ave, Makati City',
      );
      expect((await read(<String, Object?>{})).meetingAddress, isNull);
      expect(
        (await read(<String, Object?>{
          'quoteMeetingAddress': '   ',
        })).meetingAddress,
        isNull,
      );
    },
  );

  testWidgets('SHIP15-T02: the quote shows the address under its own heading', (
    WidgetTester tester,
  ) async {
    await pumpQuote(
      tester,
      const BookingQuote(
        appointmentId: 'r1',
        isPaymentRequired: true,
        totalFeePhp: 450,
        isPaid: false,
        meetingAddress: '123 Ayala Ave, Makati City',
      ),
    );
    expect(find.text('Meeting address'), findsOneWidget);
    expect(find.text('123 Ayala Ave, Makati City'), findsOneWidget);
  });

  testWidgets('SHIP15-T03: a quote with no address shows no heading', (
    WidgetTester tester,
  ) async {
    await pumpQuote(
      tester,
      const BookingQuote(
        appointmentId: 'r1',
        isPaymentRequired: true,
        totalFeePhp: 450,
        isPaid: false,
      ),
    );
    expect(find.text('Meeting address'), findsNothing);
  });

  testWidgets('SHIP15-T04: the address survives the charge being read in', (
    WidgetTester tester,
  ) async {
    final BookingQuote quote =
        const BookingQuote(
          appointmentId: 'r1',
          isPaymentRequired: true,
          totalFeePhp: 450,
          isPaid: false,
          meetingAddress: '123 Ayala Ave, Makati City',
        ).withCharge(
          const QuotePayment(
            appointmentId: 'r1',
            totalFeePhp: 520,
            isPaid: false,
          ),
        );
    expect(quote.meetingAddress, '123 Ayala Ave, Makati City');
  });
}

class _Answer implements HttpClientAdapter {
  _Answer(this.body);
  final Map<String, Object?> body;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async => ResponseBody.fromString(
    jsonEncode(body),
    200,
    headers: <String, List<String>>{
      Headers.contentTypeHeader: <String>[Headers.jsonContentType],
    },
  );
}
