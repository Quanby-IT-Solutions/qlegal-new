import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_quote_sheet.dart';
import 'enp_appointments_test.dart' show review;
import '../../support/consultation_acknowledgment.dart';
import '../../support/enp_quote_confirmations.dart';

void main() {
  Future<void> mount(
    WidgetTester tester, {
    required Future<void> Function(Map<String, dynamic>) onSend,
    bool booking = false,
    bool consultation = false,
    Future<List<Map<String, dynamic>>> Function()? loadTypes,
  }) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      MaterialApp(
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppL10n.supportedLocales,
        theme: AppTheme.light(),
        home: EnpQuoteSheet(
          bookingQuote: booking,
          loadDocumentTypes: loadTypes,
          record: EnpRecord(
            review({
              'status': 'pending',
              if (consultation) 'appointmentPurpose': 'consultation',
              'files': [
                {
                  'fileObjectId': 'file-1',
                  'displayName': 'Affidavit.pdf',
                  'documentType': 'Affidavit of Loss',
                  'feePhp': 0,
                  'edstCount': 2,
                  // FLOW-8: stamps carry what was paid and the ATC code.
                  'edstAmountPhp': 60,
                  'edstAtcCode': 'DS114',
                },
              ],
            }),
          ),
          onSend: onSend,
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  Future<void> send(WidgetTester tester) async {
    await tickQuoteConfirmations(tester);
    await fillQuoteFeeRemarks(tester);
    await tickConsultationAcknowledgment(tester);
    final button = find.widgetWithText(FilledButton, 'Send quote to client');
    await tester.scrollUntilVisible(
      button.hitTestable(),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(button);
    await tester.pumpAndSettle();
  }

  testWidgets('document type is selected from the web instrument choices', (
    tester,
  ) async {
    await mount(tester, onSend: (_) async {});
    expect(find.widgetWithText(TextFormField, 'Document type'), findsNothing);
    expect(find.text('Affidavit of Loss'), findsWidgets);
  });
  testWidgets('zero fee keeps attached stamps and sends a valid quote', (
    tester,
  ) async {
    Map<String, dynamic>? sent;
    await mount(
      tester,
      booking: true,
      onSend: (body) async {
        sent = body;
      },
    );
    await send(tester);
    expect(sent, isNotNull);
    expect(sent!['lineItems'][0]['feePhp'], 0);
    expect(sent!['lineItems'][0]['edstCount'], 2);
    expect(sent!['lineItems'][0]['edstAmountPhp'], 60);
    expect(sent!['lineItems'][0]['edstAtcCode'], 'DS114');
  });
  testWidgets('backend rejection remains visible and form can be retried', (
    tester,
  ) async {
    var calls = 0;
    await mount(
      tester,
      booking: true,
      onSend: (_) async {
        calls++;
        throw DioException(
          requestOptions: RequestOptions(),
          response: Response(
            requestOptions: RequestOptions(),
            statusCode: 403,
            data: {
              'message': 'You need 2 Qredits more before sending this quote.',
            },
          ),
        );
      },
    );
    await send(tester);
    expect(calls, 1);
    expect(
      find.text('You need 2 Qredits more before sending this quote.'),
      findsWidgets,
    );
    expect(find.text('Send quote'), findsOneWidget);
    await tester.pump(const Duration(seconds: 5));
    await send(tester);
    expect(calls, 2);
  });
  testWidgets(
    'catalog selection prefills fee and sends the catalog ID for a review',
    (tester) async {
      Map<String, dynamic>? sent;
      await mount(
        tester,
        loadTypes: () async => [
          {'id': 'type-1', 'name': 'Affidavit', 'pricePhp': 500},
        ],
        onSend: (body) async {
          sent = body;
        },
      );
      await tester.tap(find.text('Select document type'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField).last, 'Affidavit');
      await tester.pumpAndSettle();
      await tester.tap(find.text('Affidavit · ₱500'));
      await tester.pumpAndSettle();
      expect(find.text('560'), findsOneWidget);
      await send(tester);
      expect(sent, isNotNull);
      final line = sent!['lineItems'][0] as Map;
      expect(line['enpDocumentTypeId'], 'type-1');
      expect(line.containsKey('documentType'), isFalse);
      expect(line['feePhp'], 560);
      expect(line['sessionSignerRoles'], ['enp', 'principal']);
      expect(
        line['sessionSignerSlots'][0]['scheduledAt'],
        line['sessionSignerSlots'][1]['scheduledAt'],
      );
      expect(sent!['quoteProposedSlots'], isEmpty);
    },
  );

  testWidgets('consultation document quotes exclude signing and stamps', (
    tester,
  ) async {
    Map<String, dynamic>? sent;
    await mount(
      tester,
      consultation: true,
      onSend: (body) async {
        sent = body;
      },
    );
    // CON-6 (2026-10-07): a consultation with documents is still priced by the lawyer's
    // fee, so the fee field shows and must be filled; it used to be hidden here, which
    // let a ₱0 consultation go out.
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Consultation fee (PHP)'),
      '50',
    );
    await send(tester);
    expect(sent, isNotNull);
    expect(sent!['lineItems'][0]['feePhp'], 50);
    expect(sent!['consultationFeePhp'], 50);
    expect(sent!['lineItems'][0]['edstCount'], 0);
    expect(
      (sent!['lineItems'][0] as Map).containsKey('sessionSignerSlots'),
      isFalse,
    );
    expect(sent!['durationMinutes'], 30);
  });

  testWidgets('catalog failure blocks sending until retry succeeds', (
    tester,
  ) async {
    var attempts = 0;
    var calls = 0;
    await mount(
      tester,
      loadTypes: () async {
        attempts++;
        if (attempts == 1) throw Exception('offline');
        return [];
      },
      onSend: (_) async {
        calls++;
      },
    );
    await tester.tap(find.text('Retry document types'));
    await tester.pumpAndSettle();
    expect(attempts, 2);
    await send(tester);
    expect(calls, 1);
  });

  test(
    'catalog requests use the same review and booking endpoints as the web',
    () async {
      final dio = Dio();
      final requests = <RequestOptions>[];
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (request, handler) {
            requests.add(request);
            handler.resolve(
              Response(
                requestOptions: request,
                data: [
                  {
                    'id': 'type-1',
                    'name': 'Affidavit',
                    'pricePhpSnapshot': 700,
                  },
                ],
              ),
            );
          },
        ),
      );
      final api = EnpAppointmentsClient(dio);
      final record = EnpRecord(review({'enpId': 'enp-1'}));
      await api.quoteDocumentTypes(record);
      expect(requests.last.path, endsWith('/enp-document-types'));
      expect(requests.last.queryParameters, {'enpId': 'enp-1'});
      final rows = await api.quoteDocumentTypes(record, bookingQuote: true);
      expect(
        requests.last.path,
        endsWith('/appointments/review-1/booked-document-types'),
      );
      expect(rows.single['pricePhp'], 700);
    },
  );
  testWidgets(
    'missing catalog selection is validated even after scrolling to Send',
    (tester) async {
      var sent = false;
      await mount(
        tester,
        loadTypes: () async => [
          {'id': 'type-1', 'name': 'Affidavit', 'pricePhp': 500},
        ],
        onSend: (_) async {
          sent = true;
        },
      );
      await send(tester);
      expect(sent, isFalse);
      expect(find.text('Select a document type'), findsOneWidget);
    },
  );
}
