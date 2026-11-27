import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/payment/data/external_payment_client.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';
import 'package:mobile/features/request/presentation/widgets/quote_expiry_card.dart';

import 'wir14_test.dart' show shellLike;

/// FLOW-3 (PAL-190) — an unpaid quote expires after 30 minutes; the phone said nothing.
///
/// `expireUnpaidQuotes` on `staging` cancels an appointment still in `quote_sent` 30
/// minutes after `quoteSentAt`. Seen on stg-qlegal 10/26: a proof sent at the deadline met
/// a screen that did not change. Miguel's call: a card with the time left and a bar.
void main() {
  group('when a review quote expires', () {
    Future<BookingQuote> read(Map<String, Object?> extra) async {
      final BookingQuote? quote = await HttpRequestClient(
        shellLike(
          _Answer(<String, Object?>{
            'id': 'r1',
            'status': 'quote_sent',
            'quoteSentAt': '2026-10-27T04:36:41.462Z',
            'quoteTotalPhp': 100,
            'sessionMode': 'remote',
            'files': <Object?>[],
            ...extra,
          }),
        ),
      ).reviewQuote('r1');
      return quote!;
    }

    test('a priced quote expires thirty minutes after it was sent', () async {
      final BookingQuote quote = await read(<String, Object?>{
        'quoteAppointmentId': 'a1',
      });
      expect(quote.expiresAt, DateTime.parse('2026-10-27T05:06:41.462Z'));
    });

    test('a quote with no appointment does not expire', () async {
      expect((await read(<String, Object?>{})).expiresAt, isNull);
    });

    test('the deadline the server sends wins (dev: 24 hours)', () async {
      final BookingQuote quote = await read(<String, Object?>{
        'quoteAppointmentId': 'a1',
        'quoteExpiresAt': '2026-10-28T04:36:41.462Z',
      });
      expect(quote.expiresAt, DateTime.parse('2026-10-28T04:36:41.462Z'));
    });

    test('a null deadline from the server means none', () async {
      final BookingQuote quote = await read(<String, Object?>{
        'quoteAppointmentId': 'a1',
        'quoteExpiresAt': null,
      });
      expect(quote.expiresAt, isNull);
    });
  });

  group('the pay-directly screen reads the appointment', () {
    Future<DateTime?> read(Map<String, Object?> body) =>
        HttpExternalPaymentClient(
          shellLike(_Answer(body)),
        ).quoteTerms('a1').then((t) => t.expiresAt);

    test('quoteExpiresAt where the server sends it', () async {
      expect(
        await read(<String, Object?>{
          'status': 'quote_sent',
          'quoteSentAt': '2026-10-27T05:44:51.034Z',
          'quoteExpiresAt': '2026-10-27T06:00:00.000Z',
        }),
        DateTime.parse('2026-10-27T06:00:00.000Z'),
      );
    });

    test('quoteSentAt plus the window where it does not (staging)', () async {
      expect(
        await read(<String, Object?>{
          'status': 'quote_sent',
          'quoteSentAt': '2026-10-27T05:44:51.034Z',
        }),
        DateTime.parse('2026-10-27T06:14:51.034Z'),
      );
    });

    test('nothing once the quote no longer waits for payment', () async {
      expect(
        await read(<String, Object?>{
          'status': 'confirmed',
          'quoteSentAt': '2026-10-27T05:44:51.034Z',
        }),
        isNull,
      );
    });
  });

  group('the card', () {
    late DateTime now;
    final DateTime expiresAt = DateTime.utc(2026, 10, 27, 5, 6, 41);

    Future<List<int>> pumpCard(WidgetTester tester) async {
      final List<int> told = <int>[];
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: Scaffold(
            body: QuoteExpiryCard(
              expiresAt: expiresAt,
              clock: () => now,
              onExpired: () => told.add(1),
            ),
          ),
        ),
      );
      await tester.pump();
      return told;
    }

    testWidgets('shows the time left as m:ss', (WidgetTester tester) async {
      now = expiresAt.subtract(const Duration(minutes: 24, seconds: 31));
      await pumpCard(tester);
      expect(find.text('24:31'), findsOneWidget);
      expect(find.text('Time left to pay'), findsOneWidget);
    });

    testWidgets('shows h:mm:ss and speaks hours from an hour up', (
      WidgetTester tester,
    ) async {
      now = expiresAt.subtract(
        const Duration(hours: 23, minutes: 59, seconds: 59),
      );
      await pumpCard(tester);
      expect(find.text('23:59:59'), findsOneWidget);
      expect(
        tester.getSemantics(find.byKey(const Key('quote-expiry-card'))).label,
        contains('About 23 hours left to pay this quote.'),
      );
    });

    testWidgets('says it expired, and tells the screen once', (
      WidgetTester tester,
    ) async {
      now = expiresAt.subtract(const Duration(seconds: 1));
      final List<int> told = await pumpCard(tester);
      expect(find.text('0:01'), findsOneWidget);

      now = expiresAt.add(const Duration(seconds: 1));
      await tester.pump(const Duration(seconds: 1));
      await tester.pump(const Duration(seconds: 1));
      expect(find.text('This quote has expired'), findsOneWidget);
      expect(told, <int>[1]);
    });
  });

  group('the quote screen', () {
    Future<void> pumpScreen(
      WidgetTester tester, {
      required bool accepted,
      DateTime? expiresAt,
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
                totalFeePhp: 100,
                isPaid: false,
                quoteAppointmentId: 'a1',
                expiresAt: expiresAt,
              ),
              isAccepted: accepted,
              onAccept: (DateTime? _) {},
              onCancel: () {},
              onBack: () {},
            ),
          ),
        ),
      );
      await tester.pump();
    }

    testWidgets('an unpaid priced quote shows the card', (
      WidgetTester tester,
    ) async {
      await pumpScreen(
        tester,
        accepted: false,
        expiresAt: DateTime.now().add(const Duration(minutes: 20)),
      );
      expect(find.byKey(const Key('quote-expiry-card')), findsOneWidget);
    });

    testWidgets('an accepted quote does not', (WidgetTester tester) async {
      await pumpScreen(
        tester,
        accepted: true,
        expiresAt: DateTime.now().add(const Duration(minutes: 20)),
      );
      expect(find.byKey(const Key('quote-expiry-card')), findsNothing);
    });

    testWidgets('a quote that cannot expire does not', (
      WidgetTester tester,
    ) async {
      await pumpScreen(tester, accepted: false);
      expect(find.byKey(const Key('quote-expiry-card')), findsNothing);
    });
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
