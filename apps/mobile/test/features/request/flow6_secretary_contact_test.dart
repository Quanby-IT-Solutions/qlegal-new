import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_quote_sheet.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';

/// FLOW-6 (PAL-193) — the quote's secretary contact, set by the notary, shown to the client.
///
/// Since 10/22 a quote takes an optional `secretaryName` / `secretaryPhone`, returned as
/// `quoteSecretaryName` / `quoteSecretaryPhone`; web tells the client to contact them after
/// paying when the fee is above ₱0 (`quote-client-notice.tsx`). The phone did neither.
void main() {
  group('the contact, as web words it', () {
    test('name and phone', () {
      expect(
        secretaryContactOf(' Ana Cruz ', '0917 123 4567'),
        'Ana Cruz / 0917 123 4567',
      );
    });
    test('either alone', () {
      expect(secretaryContactOf(null, '0917 123 4567'), '0917 123 4567');
      expect(secretaryContactOf('Ana Cruz', ''), 'Ana Cruz');
    });
    test('neither', () {
      expect(secretaryContactOf('  ', null), isNull);
    });
  });

  group('the client', () {
    Future<void> pump(
      WidgetTester tester, {
      required int fee,
      String? contact,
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
                isPaymentRequired: fee > 0,
                totalFeePhp: fee,
                isPaid: false,
                secretaryContact: contact,
              ),
              onAccept: (DateTime? _) {},
              onCancel: () {},
              onBack: () {},
            ),
          ),
        ),
      );
      await tester.pump();
    }

    const Key line = Key('quote-secretary-contact');

    testWidgets('sees who to contact on a priced quote', (
      WidgetTester tester,
    ) async {
      await pump(tester, fee: 100, contact: 'Ana Cruz / 0917 123 4567');
      expect(find.byKey(line), findsOneWidget);
      expect(find.textContaining('Ana Cruz / 0917 123 4567'), findsOneWidget);
    });

    testWidgets('sees nothing when the notary gave no contact', (
      WidgetTester tester,
    ) async {
      await pump(tester, fee: 100);
      expect(find.byKey(line), findsNothing);
    });

    testWidgets('sees nothing on a ₱0 quote', (WidgetTester tester) async {
      await pump(tester, fee: 0, contact: 'Ana Cruz');
      expect(find.byKey(line), findsNothing);
    });
  });

  group('the notary', () {
    Future<List<Map<String, dynamic>>> mount(
      WidgetTester tester, {
      required int fee,
    }) async {
      await tester.binding.setSurfaceSize(const Size(402, 874));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      final List<Map<String, dynamic>> sent = <Map<String, dynamic>>[];
      await tester.pumpWidget(
        MaterialApp(
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppL10n.supportedLocales,
          theme: AppTheme.light(),
          home: EnpQuoteSheet(
            bookingQuote: true,
            record: EnpRecord(<String, dynamic>{
              'id': 'appt-1',
              'title': 'Affidavit',
              'clientName': 'Maria',
              'status': 'pending',
              'sessionMode': 'remote',
              'files': <Map<String, dynamic>>[
                <String, dynamic>{
                  'fileObjectId': 'f1',
                  'displayName': 'f1.pdf',
                  'documentType': 'Affidavit of Loss',
                  'feePhp': fee,
                  'edstCount': 0,
                },
              ],
            }),
            onSend: (Map<String, dynamic> body) async => sent.add(body),
          ),
        ),
      );
      await tester.pumpAndSettle();
      return sent;
    }

    testWidgets('can add a secretary to a priced quote', (
      WidgetTester tester,
    ) async {
      await mount(tester, fee: 100);
      expect(find.byKey(const Key('enp-quote-secretary-name')), findsOneWidget);
      expect(
        find.byKey(const Key('enp-quote-secretary-phone')),
        findsOneWidget,
      );
    });

    testWidgets('is not asked on a ₱0 quote', (WidgetTester tester) async {
      await mount(tester, fee: 0);
      expect(find.byKey(const Key('enp-quote-secretary-name')), findsNothing);
    });
  });
}
