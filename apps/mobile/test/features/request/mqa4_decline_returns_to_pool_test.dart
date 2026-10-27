import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/request/data/request_client.dart';

import 'wir14_test.dart' show shellLike;

/// MQA-4 — declining a quote said the request would close; the server reopened it.
///
/// Walked on the Android emulator, 2026-10-27: "Decline this quote?" read "Your notary will
/// be told and this request will close", and after declining, the request sat in Requests
/// as "Waiting for notary" with server status `open`. `declineQuote` on `staging` releases a
/// request the client started to the open pool for other notaries and closes only one a
/// notary started (`initiatedBy: "enp"`); web words its message the same way.
void main() {
  Future<BookingQuote> read(Map<String, Object?> extra) async {
    final BookingQuote? quote = await HttpRequestClient(
      shellLike(
        _Answer(<String, Object?>{
          'id': 'r1',
          'status': 'quote_sent',
          'quoteSentAt': '2026-10-27T04:36:00.000Z',
          'quoteTotalPhp': 100,
          'sessionMode': 'remote',
          'files': <Object?>[],
          ...extra,
        }),
      ),
    ).reviewQuote('r1');
    return quote!;
  }

  test('a request the client started goes back to the open pool', () async {
    expect(
      (await read(<String, Object?>{
        'initiatedBy': 'client',
      })).declineReturnsToPool,
      isTrue,
    );
  });

  test('a request a notary started closes', () async {
    expect(
      (await read(<String, Object?>{
        'initiatedBy': 'enp',
      })).declineReturnsToPool,
      isFalse,
    );
  });

  test('an answer that does not say keeps the closing sentence', () async {
    expect((await read(<String, Object?>{})).declineReturnsToPool, isFalse);
  });

  test('the charge keeps it', () async {
    final BookingQuote quote = await read(<String, Object?>{
      'initiatedBy': 'client',
    });
    expect(
      quote
          .withCharge(
            const QuotePayment(
              appointmentId: 'a1',
              totalFeePhp: 200,
              isPaid: false,
            ),
          )
          .declineReturnsToPool,
      isTrue,
    );
  });

  test('the two sentences say different things', () async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    expect(l10n.reqQuoteDeclineConsequenceToPool, contains('another notary'));
    expect(l10n.reqQuoteDeclineConsequenceToPool, isNot(contains('close')));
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
