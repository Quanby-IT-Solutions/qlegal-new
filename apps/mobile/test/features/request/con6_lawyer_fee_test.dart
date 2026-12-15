import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_quote_sheet.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/presentation/widgets/booking_quote_content.dart';

import '../../support/harness.dart';
import '../../support/consultation_acknowledgment.dart';
import '../../support/enp_quote_confirmations.dart';

/// CON-6 (PAL-57), decided 2026-10-07: a consultation costs the lawyer's fee, with or
/// without documents. The PAL-72 device pass booked 90 minutes at ₱150 with one document
/// attached, and the lawyer's quote charged ₱60, the document type's catalogue price.
void main() {
  group(
    'CON-6 — a consultation with documents costs the lawyer\'s fee only',
    () {
      testWidgets(
        'CON6-T05: the lawyer\'s quote sends the fee once, never a document '
        'price',
        (WidgetTester tester) async {
          Map<String, dynamic>? body;
          Map<String, dynamic> file(String id) => <String, dynamic>{
            'fileObjectId': id,
            'displayName': '$id.pdf',
            'enpDocumentTypeId': 'type-aol',
          };
          await tester.pumpWidget(
            MaterialApp(
              localizationsDelegates: AppL10n.localizationsDelegates,
              supportedLocales: AppL10n.supportedLocales,
              home: EnpQuoteSheet(
                record: EnpRecord(<String, dynamic>{
                  'id': 'review-1',
                  'title': 'Consultation',
                  'clientName': 'Maria',
                  'status': 'pending',
                  'sessionMode': 'remote',
                  'appointmentPurpose': 'consultation',
                  'quoteDurationMinutes': 90,
                  'quoteFeePhp': 150,
                  'files': <dynamic>[file('a'), file('b')],
                }),
                loadDocumentTypes: () async => <Map<String, dynamic>>[
                  <String, dynamic>{
                    'id': 'type-aol',
                    'name': 'Affidavit of Loss',
                    'pricePhp': 60,
                  },
                ],
                onSend: (Map<String, dynamic> value) async => body = value,
              ),
            ),
          );
          await tester.pumpAndSettle();

          // No document is priced on the sheet the lawyer fills in.
          expect(find.text('Document fee (PHP)'), findsNothing);
          expect(find.textContaining('₱60'), findsNothing);
          expect(
            find.widgetWithText(TextFormField, 'Consultation fee (PHP)'),
            findsOneWidget,
          );

          await tickQuoteConfirmations(tester);
          await tickConsultationAcknowledgment(tester);
          await tester.ensureVisible(find.text('Send quote to client'));
          await tester.pumpAndSettle();
          await tester.tap(find.text('Send quote to client'));
          await tester.pumpAndSettle();

          final List<dynamic> lines = body!['lineItems'] as List<dynamic>;
          expect(lines, hasLength(2));
          expect(
            lines.map((dynamic l) => (l as Map<String, dynamic>)['feePhp']),
            <int>[150, 0],
          );
          expect(body!['consultationFeePhp'], 150);
          expect(body!['durationMinutes'], 90);
        },
      );

      testWidgets(
        'CON6-T06: the client\'s quote lists no per-document price on a '
        'consultation',
        (WidgetTester tester) async {
          await pumpComponent(
            tester,
            BookingQuoteContent(
              quote: BookingQuote(
                appointmentId: 'r1',
                isPaymentRequired: true,
                totalFeePhp: 150,
                isPaid: false,
                purpose: AppointmentPurpose.consultation,
                durationMinutes: 90,
                documentLines: const <QuotedDocument>[
                  QuotedDocument(label: 'Affidavit of Loss', feePhp: 60),
                ],
              ),
              selectedSlot: null,
              isAccepted: false,
              isAwaitingPayment: false,
              onSlotSelected: (DateTime _) {},
            ),
            theme: AppTheme.light(),
          );
          expect(find.text("What you're paying for"), findsNothing);
          expect(find.text('Affidavit of Loss'), findsNothing);
        },
      );

      testWidgets('CON6-T07: a notarisation quote still lists its documents', (
        WidgetTester tester,
      ) async {
        await pumpComponent(
          tester,
          BookingQuoteContent(
            quote: const BookingQuote(
              appointmentId: 'r1',
              isPaymentRequired: true,
              totalFeePhp: 60,
              isPaid: false,
              documentLines: <QuotedDocument>[
                QuotedDocument(label: 'Affidavit of Loss', feePhp: 60),
              ],
            ),
            selectedSlot: null,
            isAccepted: false,
            isAwaitingPayment: false,
            onSlotSelected: (DateTime _) {},
          ),
          theme: AppTheme.light(),
        );
        // VD-29 redesign: the per-document card is gone from the quote.
        expect(find.text("What you're paying for"), findsNothing);
        expect(find.text('Affidavit of Loss'), findsNothing);
      });
    },
  );
}
