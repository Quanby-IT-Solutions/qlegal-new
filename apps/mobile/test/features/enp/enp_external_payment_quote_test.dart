import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_quote_payment_channel.dart';
import 'package:mobile/features/enp/presentation/enp_quote_sheet.dart';

import '../../support/consultation_acknowledgment.dart';
import '../../support/enp_quote_confirmations.dart';
import 'enp_appointments_test.dart' show review;

/// The lawyer's side of "direct payment": the channel choice on the quote sheet.
void main() {
  const saved = <String, dynamic>{
    'method': 'bank_transfer',
    'accountName': 'Juan Dela Cruz',
    'accountNumber': '0012-3456-7890',
    'bankName': 'BDO',
    'instructions': 'Put your booking name in the reference',
  };

  Future<void> mount(
    WidgetTester tester, {
    int fee = 500,
    bool booking = false,
    String? bookingPaymentMethod,
    Map<String, dynamic>? savedDetails,
    List<Map<String, dynamic>>? sink,
    Future<void> Function(Map<String, dynamic> body)? onSend,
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
          loadSavedExternalPayment: savedDetails == null
              ? null
              : () async => savedDetails,
          record: EnpRecord(
            review({
              'status': 'pending',
              'bookingPaymentMethod': ?bookingPaymentMethod,
              'files': [
                {
                  'fileObjectId': 'file-1',
                  'displayName': 'Affidavit.pdf',
                  'documentType': 'Affidavit of Loss',
                  'feePhp': fee,
                  // An act that needs no eDST stamp, so the line can carry none (FLOW-8).
                  'notarizationType': 'oath_affirmation',
                  'edstCount': 0,
                },
              ],
            }),
          ),
          onSend: onSend ?? (body) async => sink?.add(body),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  Finder key(String k) => find.byKey(Key(k));

  Future<void> tapKey(WidgetTester tester, String k) async {
    await tester.ensureVisible(key(k));
    await tester.pumpAndSettle();
    await tester.tap(key(k));
    await tester.pumpAndSettle();
  }

  Future<void> type(WidgetTester tester, String k, String text) async {
    await tester.ensureVisible(key(k));
    await tester.pumpAndSettle();
    await tester.enterText(key(k), text);
    await tester.pumpAndSettle();
  }

  Future<void> chooseMethod(WidgetTester tester, String label) async {
    final dropdown = find.byType(DropdownButtonFormField<String>).last;
    await tester.ensureVisible(dropdown);
    await tester.pumpAndSettle();
    await tester.tap(dropdown);
    await tester.pumpAndSettle();
    await tester.tap(find.text(label).last);
    await tester.pumpAndSettle();
  }

  Future<void> send(WidgetTester tester) async {
    // A snackbar from the previous attempt sits over Send until it times out.
    await tester.pump(const Duration(seconds: 6));
    await tester.pumpAndSettle();
    await tickQuoteConfirmations(tester);
    await fillQuoteFeeRemarks(tester);
    await tickConsultationAcknowledgment(tester);
    await tapKey(tester, 'enp-quote-send');
  }

  Future<void> fillGcash(
    WidgetTester tester, {
    String number = '09171234567',
  }) async {
    await tapKey(tester, 'enp-quote-channel-external');
    await type(tester, 'enp-quote-pay-account-name', 'Juan Dela Cruz');
    await type(tester, 'enp-quote-pay-account-number', number);
  }

  group('MQA-10 F6: the e-Snapped refusal', () {
    // The server's send gate when the lawyer has no e-Snapped account
    // (`quote-einvoice.service.ts` `assertCanInvoiceQuote`).
    DioException esnappedRefusal() => DioException(
      requestOptions: RequestOptions(),
      response: Response(
        requestOptions: RequestOptions(),
        statusCode: 400,
        data: <String, dynamic>{
          'code': 'BAD_REQUEST',
          'message':
              'Add your e-Snapped credentials in your Profile before sending quotes.',
          'data': <String, dynamic>{'reason': 'esnapped_not_connected'},
        },
      ),
    );
    final Finder refusal = find.text(
      'Add your e-Snapped credentials in your Profile before sending quotes.',
    );

    testWidgets('goes once the lawyer chooses External', (tester) async {
      await mount(tester, onSend: (_) async => throw esnappedRefusal());
      await send(tester);
      await tester.pump(const Duration(seconds: 6));
      await tester.pumpAndSettle();
      expect(refusal, findsOneWidget);

      await tapKey(tester, 'enp-quote-channel-external');
      expect(refusal, findsNothing);
    });

    testWidgets('any other refusal stays when the channel changes', (
      tester,
    ) async {
      await mount(
        tester,
        onSend: (_) async => throw DioException(
          requestOptions: RequestOptions(),
          response: Response(
            requestOptions: RequestOptions(),
            statusCode: 403,
            data: <String, dynamic>{
              'message': 'You need 2 Qredits more before sending this quote.',
            },
          ),
        ),
      );
      await send(tester);
      await tester.pump(const Duration(seconds: 6));
      await tester.pumpAndSettle();
      await tapKey(tester, 'enp-quote-channel-external');
      expect(
        find.text('You need 2 Qredits more before sending this quote.'),
        findsOneWidget,
      );
    });
  });

  group('the channel choice', () {
    testWidgets('is hidden at a total of 0 and the quote says altpaynet', (
      tester,
    ) async {
      final sent = <Map<String, dynamic>>[];
      await mount(tester, fee: 0, sink: sent);
      expect(find.text('How will the client pay?'), findsNothing);
      await send(tester);
      expect(sent.single['paymentChannel'], 'altpaynet');
      expect(sent.single.containsKey('externalPayment'), isFalse);
    });

    testWidgets('is hidden on a booking the client pays in cash', (
      tester,
    ) async {
      final sent = <Map<String, dynamic>>[];
      await mount(
        tester,
        booking: true,
        bookingPaymentMethod: 'cash',
        sink: sent,
      );
      expect(find.text('How will the client pay?'), findsNothing);
      await send(tester);
      expect(sent.single['paymentChannel'], 'altpaynet');
    });

    testWidgets('shows on a booking paid online, defaulting to AltPayNet', (
      tester,
    ) async {
      final sent = <Map<String, dynamic>>[];
      await mount(
        tester,
        booking: true,
        bookingPaymentMethod: 'online',
        sink: sent,
      );
      expect(find.text('How will the client pay?'), findsOneWidget);
      expect(find.text('AltPayNet e-invoice'), findsOneWidget);
      expect(
        find.text('External (GCash, Maya, bank transfer)'),
        findsOneWidget,
      );
      expect(find.text('Account name'), findsNothing);
      await send(tester);
      expect(sent.single['paymentChannel'], 'altpaynet');
      expect(sent.single.containsKey('externalPayment'), isFalse);
    });

    testWidgets('sends altpaynet on a document review quote too', (
      tester,
    ) async {
      final sent = <Map<String, dynamic>>[];
      await mount(tester, sink: sent);
      await send(tester);
      expect(sent.single['paymentChannel'], 'altpaynet');
      expect(sent.single.containsKey('externalPayment'), isFalse);
    });
  });

  group('external details', () {
    testWidgets('External reveals the GCash fields; bank adds the bank name', (
      tester,
    ) async {
      await mount(tester);
      await tapKey(tester, 'enp-quote-channel-external');
      expect(find.text('Payment method'), findsOneWidget);
      expect(find.text('Account name'), findsOneWidget);
      expect(find.text('Mobile number'), findsOneWidget);
      expect(find.text('Bank name'), findsNothing);
      expect(
        find.text('Instructions for the client (optional)'),
        findsOneWidget,
      );
      expect(
        find.text('These details are saved for your next quote.'),
        findsOneWidget,
      );
      await chooseMethod(tester, 'Bank transfer');
      expect(find.text('Bank name'), findsOneWidget);
      expect(find.text('Account number'), findsOneWidget);
      expect(find.text('Mobile number'), findsNothing);
    });

    testWidgets('a GCash quote sends the details, spaces stripped', (
      tester,
    ) async {
      final sent = <Map<String, dynamic>>[];
      await mount(tester, sink: sent);
      await fillGcash(tester, number: '0917 123 4567');
      await send(tester);
      expect(sent.single['paymentChannel'], 'external');
      expect(sent.single['externalPayment'], {
        'method': 'gcash',
        'accountName': 'Juan Dela Cruz',
        'accountNumber': '09171234567',
      });
    });

    testWidgets('a booking quote carries the same fields', (tester) async {
      final sent = <Map<String, dynamic>>[];
      await mount(tester, booking: true, sink: sent);
      await fillGcash(tester);
      await send(tester);
      expect(sent.single['paymentChannel'], 'external');
      expect(sent.single['externalPayment']['method'], 'gcash');
    });

    testWidgets('GCash and Maya need 09 plus nine digits', (tester) async {
      final sent = <Map<String, dynamic>>[];
      await mount(tester, sink: sent);
      await fillGcash(tester, number: '0817 123 4567');
      await send(tester);
      expect(sent, isEmpty);
      expect(
        find.text('Mobile number must be in 09XXXXXXXXX format'),
        findsOneWidget,
      );
      expect(
        find.text('Check the payment details before sending'),
        findsOneWidget,
      );
      // Editing the field clears its error.
      await type(tester, 'enp-quote-pay-account-number', '0917');
      expect(
        find.text('Mobile number must be in 09XXXXXXXXX format'),
        findsNothing,
      );
    });

    testWidgets('a bank quote needs the bank name and 4 to 30 digits', (
      tester,
    ) async {
      final sent = <Map<String, dynamic>>[];
      await mount(tester, sink: sent);
      await tapKey(tester, 'enp-quote-channel-external');
      await chooseMethod(tester, 'Bank transfer');
      await type(tester, 'enp-quote-pay-account-name', 'Juan');
      await type(tester, 'enp-quote-pay-account-number', '12a');
      await send(tester);
      expect(sent, isEmpty);
      expect(
        find.text('Account number must be 4 to 30 digits (dashes allowed)'),
        findsOneWidget,
      );
      expect(
        find.text('Bank name is required for bank transfer'),
        findsOneWidget,
      );
      await type(tester, 'enp-quote-pay-bank', 'BDO');
      await type(tester, 'enp-quote-pay-account-number', '0012-3456-7890');
      await send(tester);
      expect(sent.single['externalPayment'], {
        'method': 'bank_transfer',
        'accountName': 'Juan',
        'accountNumber': '0012-3456-7890',
        'bankName': 'BDO',
      });
    });

    testWidgets('account name is required and capped at 120', (tester) async {
      final sent = <Map<String, dynamic>>[];
      await mount(tester, sink: sent);
      await tapKey(tester, 'enp-quote-channel-external');
      await type(tester, 'enp-quote-pay-account-number', '09171234567');
      await send(tester);
      expect(find.text('Account name is required'), findsOneWidget);
      await type(tester, 'enp-quote-pay-account-name', 'x' * 121);
      await send(tester);
      expect(
        find.text('Account name must be 120 characters or fewer'),
        findsOneWidget,
      );
      expect(sent, isEmpty);
    });

    testWidgets('bank name caps at 120 and instructions at 500', (
      tester,
    ) async {
      final sent = <Map<String, dynamic>>[];
      await mount(tester, sink: sent);
      await tapKey(tester, 'enp-quote-channel-external');
      await chooseMethod(tester, 'Bank transfer');
      await type(tester, 'enp-quote-pay-bank', 'b' * 121);
      await type(tester, 'enp-quote-pay-account-name', 'Juan');
      await type(tester, 'enp-quote-pay-account-number', '12345');
      await type(tester, 'enp-quote-pay-instructions', 'i' * 501);
      await send(tester);
      expect(
        find.text('Bank name must be 120 characters or fewer'),
        findsOneWidget,
      );
      expect(
        find.text('Instructions must be 500 characters or fewer'),
        findsOneWidget,
      );
      expect(sent, isEmpty);
    });
  });

  group('the saved details', () {
    testWidgets('prefill the fields and default to External', (tester) async {
      final sent = <Map<String, dynamic>>[];
      await mount(tester, savedDetails: saved, sink: sent);
      expect(
        tester
            .widget<RadioListTile<bool>>(key('enp-quote-channel-external'))
            .value,
        isTrue,
      );
      final external = find.byType(RadioGroup<bool>);
      expect(tester.widget<RadioGroup<bool>>(external).groupValue, isTrue);
      expect(find.text('Juan Dela Cruz'), findsOneWidget);
      expect(find.text('0012-3456-7890'), findsOneWidget);
      expect(find.text('BDO'), findsOneWidget);
      await send(tester);
      expect(sent.single['paymentChannel'], 'external');
      expect(sent.single['externalPayment'], saved);
    });

    testWidgets('nothing saved leaves AltPayNet selected', (tester) async {
      await mount(tester);
      expect(
        tester
            .widget<RadioGroup<bool>>(find.byType(RadioGroup<bool>))
            .groupValue,
        isFalse,
      );
    });

    test('a late profile answer never overwrites what the lawyer chose', () {
      final draft = QuotePaymentDraft()..setExternal(false);
      draft.seed(saved);
      expect(draft.external, isFalse);
      expect(draft.accountName.text, isEmpty);
      draft.dispose();
    });
  });
}
