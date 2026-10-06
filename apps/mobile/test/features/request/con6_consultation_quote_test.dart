import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/ph_formats.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/presentation/widgets/booking_quote_content.dart';
import 'package:mobile/features/request/presentation/widgets/request_fee_card.dart';

import '../../support/harness.dart';
import 'wir14_test.dart' show shellLike;

/// CON-6 (PAL-57) — the quote screen knows it is quoting a consultation.
///
/// The review request is the only payload that states what was bought
/// (`appointmentPurpose`, `quoteDurationMinutes`, `quoteScheduledAt`), so [reviewQuote]
/// reads it there and [BookingQuote.withCharge] keeps it when the real charge is laid
/// over. The screen then says how long and when, and words the money as the lawyer's.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  Map<String, Object?> reviewBody({
    String? purpose,
    int? minutes,
    String? scheduledAt,
    List<String> slots = const <String>[],
  }) => <String, Object?>{
    'id': 'r1',
    'status': 'quoted',
    'quoteSentAt': '2026-10-06T01:00:00.000Z',
    'quoteTotalPhp': 50,
    'quoteProposedSlots': slots,
    'sessionMode': 'remote',
    'files': <Object?>[],
    'appointmentPurpose': ?purpose,
    'quoteDurationMinutes': ?minutes,
    'quoteScheduledAt': ?scheduledAt,
  };

  Future<BookingQuote?> read(Map<String, Object?> body) =>
      HttpRequestClient(shellLike(_Replies(body))).reviewQuote('r1');

  group('CON6-T01: the review request is parsed for purpose and length', () {
    test('a consultation quote carries its purpose and length', () async {
      final BookingQuote quote = (await read(
        reviewBody(purpose: 'consultation', minutes: 90),
      ))!;
      expect(quote.purpose, AppointmentPurpose.consultation);
      expect(quote.durationMinutes, 90);
      expect(quote.scheduledAt, isNull);
    });

    test('a payload without them reads as a notarisation', () async {
      final BookingQuote quote = (await read(reviewBody()))!;
      expect(quote.purpose, AppointmentPurpose.notarization);
      expect(quote.durationMinutes, isNull);
    });

    test('a fixed time is read', () async {
      final BookingQuote quote = (await read(
        reviewBody(
          purpose: 'consultation',
          minutes: 60,
          scheduledAt: '2026-10-07T06:00:00.000Z',
        ),
      ))!;
      expect(quote.scheduledAt, DateTime.utc(2026, 10, 7, 6));
    });
  });

  test('CON6-T02: withCharge keeps purpose, length and time', () {
    final BookingQuote quote = BookingQuote(
      appointmentId: 'r1',
      isPaymentRequired: true,
      totalFeePhp: 50,
      isPaid: false,
      purpose: AppointmentPurpose.consultation,
      durationMinutes: 60,
      scheduledAt: DateTime.utc(2026, 10, 7, 6),
    );
    final BookingQuote charged = quote.withCharge(
      const QuotePayment(appointmentId: 'a1', isPaid: false, totalFeePhp: 129),
    );
    expect(charged.totalFeePhp, 129);
    expect(charged.purpose, AppointmentPurpose.consultation);
    expect(charged.durationMinutes, 60);
    expect(charged.scheduledAt, DateTime.utc(2026, 10, 7, 6));
  });

  group('CON6-T03: the screen says how long and when', () {
    Future<void> pumpQuote(WidgetTester tester, BookingQuote quote) =>
        pumpComponent(
          tester,
          BookingQuoteContent(
            quote: quote,
            selectedSlot: null,
            isAccepted: false,
            isAwaitingPayment: false,
            isBusy: false,
            onSlotSelected: (DateTime _) {},
            onCheckPayment: null,
          ),
          chrome: PumpChrome.component,
          theme: AppTheme.light(),
        );

    BookingQuote consultation({
      DateTime? at,
      List<DateTime> slots = const <DateTime>[],
    }) => BookingQuote(
      appointmentId: 'r1',
      isPaymentRequired: true,
      totalFeePhp: 50,
      isPaid: false,
      sessionMode: SessionMode.remote,
      purpose: AppointmentPurpose.consultation,
      durationMinutes: 60,
      scheduledAt: at,
      offeredSlots: slots,
    );

    testWidgets('no time offered: an instant booking, said plainly', (
      WidgetTester tester,
    ) async {
      await pumpQuote(tester, consultation());
      expect(find.text('Your consultation'), findsOneWidget);
      expect(find.text('Length: 1 hour'), findsOneWidget);
      expect(
        find.text(
          'No set time. Your lawyer can start the consultation as soon as '
          'you have paid.',
        ),
        findsOneWidget,
      );
      expect(find.text("What you're paying for"), findsNothing);
    });

    testWidgets('a fixed time is stated', (WidgetTester tester) async {
      final DateTime at = DateTime.utc(2026, 10, 7, 6);
      await pumpQuote(tester, consultation(at: at));
      expect(find.text('Booked for ${PhFormats.dateTime(at)}'), findsOneWidget);
    });

    testWidgets(
      'offered times send the client to the picker, in lawyer words',
      (WidgetTester tester) async {
        await pumpQuote(
          tester,
          consultation(slots: <DateTime>[DateTime.utc(2026, 10, 7, 6)]),
        );
        expect(
          find.text('Choose one of the times your lawyer offered, below.'),
          findsOneWidget,
        );
        expect(
          find.text(
            'Your lawyer is free at these times. Pick the one that suits you.',
          ),
          findsOneWidget,
        );
      },
    );

    testWidgets('a notarisation quote draws no consultation block', (
      WidgetTester tester,
    ) async {
      await pumpQuote(
        tester,
        const BookingQuote(
          appointmentId: 'r1',
          isPaymentRequired: true,
          totalFeePhp: 100,
          isPaid: false,
          documentLines: <QuotedDocument>[
            QuotedDocument(label: 'Affidavit', feePhp: 100),
          ],
        ),
      );
      expect(find.text('Your consultation'), findsNothing);
      expect(find.text("What you're paying for"), findsOneWidget);
    });
  });

  group('CON6-T04: the fee card words the first line by purpose', () {
    const FeeBreakdown fee = FeeBreakdown(
      notarialFeePhp: 50,
      convenienceFeePhp: 0,
      processingFeePhp: 15,
      vatPhp: 8,
      totalPhp: 73,
    );

    testWidgets('consultation: lawyer\'s fee, no notarial wording', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        const RequestFeeCard(
          fee: fee,
          purpose: AppointmentPurpose.consultation,
        ),
        chrome: PumpChrome.component,
        theme: AppTheme.light(),
      );
      expect(find.text("Lawyer's fee"), findsOneWidget);
      expect(find.text('Fees'), findsOneWidget);
      expect(find.text('Notarial fee'), findsNothing);
      expect(find.text('Notarial fees'), findsNothing);
    });

    testWidgets('notarisation: unchanged', (WidgetTester tester) async {
      await pumpComponent(
        tester,
        const RequestFeeCard(fee: fee),
        chrome: PumpChrome.component,
        theme: AppTheme.light(),
      );
      expect(find.text('Notarial fee'), findsOneWidget);
      expect(find.text('Notarial fees'), findsOneWidget);
    });
  });
}

/// Answers every GET with the review request it was given.
class _Replies implements HttpClientAdapter {
  _Replies(this.body);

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
