import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/presentation/widgets/booking_quote_content.dart';

import '../../support/harness.dart';

/// The receipt reference (PAL-72 device pass, 2026-10-07): a paid booking showed no
/// reference anywhere. The server now returns `referenceNumber` on the payment status.
void main() {
  group('Receipt reference', () {
    test('RCPT-T01: the payment status reference reaches the quote', () {
      final QuotePayment paid =
          HttpRequestClient.paymentForTest(<String, Object?>{
            'appointmentId': 'a1',
            'paid': true,
            'totalFeePhp': 150,
            'referenceNumber': ' SIM-8AA2B4D9 ',
          }, fallbackId: 'a1');
      expect(paid.paymentReference, 'SIM-8AA2B4D9');
      const BookingQuote quote = BookingQuote(
        appointmentId: 'r1',
        isPaymentRequired: true,
        totalFeePhp: 150,
        isPaid: true,
      );
      expect(quote.withCharge(paid).paymentReference, 'SIM-8AA2B4D9');
    });

    test('RCPT-T02: no reference before payment, or from an older server', () {
      expect(
        HttpRequestClient.paymentForTest(<String, Object?>{
          'appointmentId': 'a1',
          'paid': false,
          'referenceNumber': null,
        }, fallbackId: 'a1').paymentReference,
        isNull,
      );
      expect(
        HttpRequestClient.paymentForTest(<String, Object?>{
          'appointmentId': 'a1',
          'paid': true,
        }, fallbackId: 'a1').paymentReference,
        isNull,
      );
    });

    Future<void> pumpAccepted(WidgetTester tester, String? reference) =>
        pumpComponent(
          tester,
          BookingQuoteContent(
            quote: BookingQuote(
              appointmentId: 'r1',
              isPaymentRequired: true,
              totalFeePhp: 150,
              isPaid: true,
              purpose: AppointmentPurpose.consultation,
              durationMinutes: 90,
              paymentReference: reference,
            ),
            selectedSlot: null,
            isAccepted: true,
            isAwaitingPayment: false,
            onSlotSelected: (DateTime _) {},
          ),
          theme: AppTheme.light(),
        );

    testWidgets(
      'RCPT-T03: an accepted, paid quote shows its reference number',
      (WidgetTester tester) async {
        await pumpAccepted(tester, 'SIM-8AA2B4D9');
        expect(find.text('Reference number SIM-8AA2B4D9'), findsOneWidget);
      },
    );

    testWidgets('RCPT-T04: no reference line when there is none', (
      WidgetTester tester,
    ) async {
      await pumpAccepted(tester, null);
      expect(find.textContaining('Reference number'), findsNothing);
    });
  });
}
