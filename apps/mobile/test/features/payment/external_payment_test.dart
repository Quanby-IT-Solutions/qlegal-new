import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/data/http_document_source.dart'
    as list_source;
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/ops/domain/operational_state.dart';
import 'package:mobile/features/ops/presentation/screens/operational_gate.dart';
import 'package:mobile/features/payment/data/external_payment_client.dart';
import 'package:mobile/features/payment/domain/external_payment.dart';
import 'package:mobile/features/payment/presentation/screens/external_payment_route.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';

/// Taps a control that may sit below the fold of the scrolling form.
Future<void> tapVisible(WidgetTester tester, Key key) async {
  await tester.ensureVisible(find.byKey(key));
  await tester.pump();
  await tester.tap(find.byKey(key));
}

/// Direct payment, the client's side: the notary asked to be paid by GCash, Maya or bank
/// transfer, and the client uploads proof for the notary to confirm.
void main() {
  Map<String, Object?> summary({
    String proofStatus = 'awaiting_proof',
    String method = 'gcash',
    String? referenceNo,
    String? rejectionReason,
  }) => <String, Object?>{
    'details': <String, Object?>{
      'method': method,
      'accountName': 'Atty. Maria Reyes',
      'accountNumber': method == 'bank_transfer'
          ? '0012-3456-7890'
          : '09171234567',
      if (method == 'bank_transfer') 'bankName': 'BDO',
      'instructions': 'Put your booking name in the reference',
    },
    'proofStatus': proofStatus,
    'referenceNo': referenceNo,
    'proofSubmittedAt': null,
    'rejectionReason': rejectionReason,
    'hasProof': referenceNo != null,
  };

  QuotePayment payment({
    ExternalQuotePayment? external,
    bool paid = false,
    int total = 1120,
  }) => QuotePayment(
    appointmentId: 'appt-1',
    isPaid: paid,
    totalFeePhp: total,
    externalPayment: external,
    breakdown: FeeBreakdown(
      notarialFeePhp: total,
      convenienceFeePhp: 0,
      processingFeePhp: 0,
      vatPhp: 0,
      totalPhp: total,
    ),
  );

  ExternalQuotePayment external({
    String proofStatus = 'awaiting_proof',
    String method = 'gcash',
    String? referenceNo,
    String? rejectionReason,
  }) => ExternalQuotePayment.fromJson(
    summary(
      proofStatus: proofStatus,
      method: method,
      referenceNo: referenceNo,
      rejectionReason: rejectionReason,
    ),
  )!;

  group('status parsing', () {
    test('PAYEXT-T01: the summary and the external provider are read', () {
      final QuotePayment parsed =
          HttpRequestClient.parsePayment(<String, Object?>{
            'appointmentId': 'appt-1',
            'paid': false,
            'totalFeePhp': 1120,
            'amountDuePhp': 1120,
            'paymentProvider': 'external',
            'externalPayment': summary(
              proofStatus: 'rejected',
              method: 'bank_transfer',
              referenceNo: 'REF-1',
              rejectionReason: 'Amount does not match',
            ),
          }, fallbackId: 'x');

      expect(parsed.isExternal, isTrue);
      final ExternalQuotePayment ext = parsed.externalPayment!;
      expect(ext.method, ExternalPaymentMethod.bankTransfer);
      expect(ext.bankName, 'BDO');
      expect(ext.accountNumber, '0012-3456-7890');
      expect(ext.proofStatus, ExternalProofStatus.rejected);
      expect(ext.referenceNo, 'REF-1');
      expect(ext.rejectionReason, 'Amount does not match');
      expect(ext.canSubmitProof, isTrue);
      expect(parsed.amountDuePhp, 1120);
    });

    test('PAYEXT-T02: absent fields are tolerated, and e-invoice quotes stay '
        'non-external', () {
      final QuotePayment plain = HttpRequestClient.parsePayment(
        <String, Object?>{'paid': false, 'totalFeePhp': 500},
        fallbackId: 'appt-1',
      );
      expect(plain.isExternal, isFalse);
      expect(plain.externalPayment, isNull);

      // The provider alone is enough to route the client away from a checkout.
      final QuotePayment hinted = HttpRequestClient.parsePayment(
        <String, Object?>{'paymentProvider': 'external'},
        fallbackId: 'appt-1',
      );
      expect(hinted.isExternal, isTrue);
      expect(hinted.isReadyToPay, isFalse);

      // A summary with nothing but a proof status still parses; a missing status reads as
      // "awaiting proof" so the form is on offer.
      final QuotePayment sparse = HttpRequestClient.parsePayment(
        <String, Object?>{'externalPayment': <String, Object?>{}},
        fallbackId: 'appt-1',
      );
      expect(
        sparse.externalPayment!.proofStatus,
        ExternalProofStatus.awaitingProof,
      );
      expect(sparse.externalPayment!.method, isNull);
    });
  });

  group('transport', () {
    test('PAYEXT-T03: the receipt uploads first, then the proof is attached '
        'with the returned id', () async {
      final Directory dir = Directory.systemTemp.createTempSync('payext');
      addTearDown(() => dir.deleteSync(recursive: true));
      final File receipt = File('${dir.path}/receipt.png')
        ..writeAsBytesSync(<int>[1, 2, 3]);

      final _Adapter adapter = _Adapter(<String>[
        '{"fileObjectId":"file-9"}',
        jsonEncode(<String, Object?>{
          'paid': false,
          'totalFeePhp': 1120,
          'externalPayment': summary(
            proofStatus: 'submitted',
            referenceNo: 'REF 1',
          ),
        }),
      ]);
      final HttpExternalPaymentClient client = HttpExternalPaymentClient(
        Dio()..httpClientAdapter = adapter,
      );

      final String id = await client.uploadProof(
        'appt-1',
        ChosenDocument(
          path: receipt.path,
          mimeType: 'image/png',
          sizeBytes: 3,
          displayName: 'receipt.png',
        ),
      );
      final QuotePayment after = await client.submitProof(
        'appt-1',
        proofFileObjectId: id,
        referenceNo: 'REF 1',
      );

      expect(adapter.sent, hasLength(2));
      final RequestOptions upload = adapter.sent[0];
      expect(upload.method, 'POST');
      expect(upload.path, endsWith('/files/quote-payment-proof-upload'));
      final FormData form = upload.data as FormData;
      expect(
        <String, String>{for (final e in form.fields) e.key: e.value},
        <String, String>{'appointment_id': 'appt-1'},
      );
      expect(form.files.single.key, 'file');
      expect(form.files.single.value.filename, 'receipt.png');

      final RequestOptions proof = adapter.sent[1];
      expect(proof.method, 'POST');
      expect(
        proof.path,
        endsWith('/appointments/appt-1/booking-quote/external-payment/proof'),
      );
      expect(proof.data, <String, Object?>{
        'proofFileObjectId': 'file-9',
        'referenceNo': 'REF 1',
      });
      expect(after.externalPayment!.proofStatus, ExternalProofStatus.submitted);
    });
  });

  group('the pay screen', () {
    Future<_Fakes> pump(
      WidgetTester tester, {
      required QuotePayment status,
      DocumentChoice? choice,
      DocumentChoice? libraryChoice,
      QuotePayment? afterSubmit,
    }) async {
      await tester.binding.setSurfaceSize(const Size(402, 874));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      final _Fakes fakes = _Fakes(
        status: status,
        choice: choice,
        afterSubmit: afterSubmit,
      );
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            requestClientProvider.overrideWithValue(fakes.request),
            externalPaymentClientProvider.overrideWithValue(fakes.payment),
            externalProofPickerProvider.overrideWithValue(fakes.picker),
            externalProofLibraryPickerProvider.overrideWithValue(
              () async => libraryChoice ?? const DocumentChoiceCancelled(),
            ),
            documentSourceProvider.overrideWithValue(fakes.documents),
          ],
          child: MaterialApp(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            home: ExternalPaymentRoute(appointmentId: 'appt-1', onBack: () {}),
          ),
        ),
      );
      await tester.pumpAndSettle();
      return fakes;
    }

    const ChosenDocument good = ChosenDocument(
      path: '/tmp/receipt.png',
      mimeType: 'image/png',
      sizeBytes: 2048,
      displayName: 'receipt.png',
    );

    testWidgets('PAYEXT-T04: the direct-payment panel shows the notary\'s '
        'details instead of any checkout, and the number can be copied', (
      WidgetTester tester,
    ) async {
      final List<String> copied = <String>[];
      tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
        SystemChannels.platform,
        (MethodCall call) async {
          if (call.method == 'Clipboard.setData') {
            copied.add(
              (call.arguments as Map<Object?, Object?>)['text']! as String,
            );
          }
          return null;
        },
      );
      addTearDown(
        () => tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
          SystemChannels.platform,
          null,
        ),
      );
      final _Fakes fakes = await pump(
        tester,
        status: payment(external: external()),
      );
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

      expect(find.text(l10n.payExtIntro), findsOneWidget);
      expect(find.text('GCash'), findsOneWidget);
      expect(find.text('Atty. Maria Reyes'), findsOneWidget);
      expect(find.text(l10n.payExtRowMobile), findsOneWidget);
      expect(find.text('09171234567'), findsOneWidget);
      expect(find.text(l10n.payExtRowAmount), findsOneWidget);
      expect(find.text(PhFormats.currency(1120)), findsOneWidget);
      expect(
        find.text('Put your booking name in the reference'),
        findsOneWidget,
      );
      expect(
        find.byKey(const Key('external-payment-reference')),
        findsOneWidget,
      );
      // No checkout was asked for: reading the status is the only call.
      expect(fakes.request.started, isEmpty);

      final Finder copy = find.byKey(const Key('external-payment-copy'));
      expect(find.byTooltip(l10n.payExtCopyMobile), findsOneWidget);
      expect(tester.getSize(copy).shortestSide, greaterThanOrEqualTo(48));
      await tester.tap(copy);
      await tester.pump();
      expect(copied, <String>['09171234567']);
      expect(find.text(l10n.payExtCopied), findsOneWidget);
    });

    testWidgets('PAYEXT-T05: a bank transfer names the bank and an account '
        'number', (WidgetTester tester) async {
      await pump(
        tester,
        status: payment(external: external(method: 'bank_transfer')),
      );
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

      expect(find.text(l10n.payExtRowBank), findsOneWidget);
      expect(find.text('BDO'), findsOneWidget);
      expect(find.text(l10n.payExtRowAccountNumber), findsOneWidget);
      expect(find.text(l10n.payExtRowMobile), findsNothing);
      expect(find.byTooltip(l10n.payExtCopyAccount), findsOneWidget);
    });

    testWidgets('PAYEXT-T06: submitting with nothing attached says what is '
        'missing and sends nothing', (WidgetTester tester) async {
      final _Fakes fakes = await pump(
        tester,
        status: payment(external: external()),
      );
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

      await tester.tap(find.byKey(const Key('external-payment-submit')));
      await tester.pumpAndSettle();

      expect(find.text(l10n.payExtErrorReference), findsOneWidget);
      expect(find.text(l10n.payExtErrorFile), findsOneWidget);
      expect(fakes.payment.calls, isEmpty);
    });

    testWidgets('PAYEXT-T07: the reference is capped at 100 characters', (
      WidgetTester tester,
    ) async {
      await pump(tester, status: payment(external: external()));

      await tester.enterText(
        find.byKey(const Key('external-payment-reference')),
        'x' * 150,
      );
      await tester.pump();

      final EditableText field = tester.widget(find.byType(EditableText));
      expect(field.controller.text.length, 100);
    });

    testWidgets('PAYEXT-T08: a file over 10MB or of the wrong type is refused '
        'before any upload', (WidgetTester tester) async {
      final _Fakes fakes = await pump(
        tester,
        status: payment(external: external()),
        choice: const ChosenDocument(
          path: '/tmp/big.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 10 * 1024 * 1024 + 1,
          displayName: 'big.pdf',
        ),
      );
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

      await tapVisible(tester, const Key('external-payment-choose-file'));
      await tester.pumpAndSettle();
      expect(find.text(l10n.payExtErrorFileTooLarge), findsOneWidget);

      fakes.picker.choice = const ChosenDocument(
        path: '/tmp/notes.docx',
        mimeType: 'application/msword',
        sizeBytes: 10,
        displayName: 'notes.docx',
      );
      await tapVisible(tester, const Key('external-payment-choose-file'));
      await tester.pumpAndSettle();
      expect(find.text(l10n.payExtErrorFileType), findsOneWidget);
      expect(fakes.payment.calls, isEmpty);
    });

    testWidgets('PAYEXT-T09: submit uploads, then sends, in that order with '
        'the right values, and the panel moves to submitted', (
      WidgetTester tester,
    ) async {
      final _Fakes fakes = await pump(
        tester,
        status: payment(external: external()),
        choice: good,
        afterSubmit: payment(
          external: external(proofStatus: 'submitted', referenceNo: 'REF-77'),
        ),
      );
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

      await tester.enterText(
        find.byKey(const Key('external-payment-reference')),
        '  REF-77  ',
      );
      await tapVisible(tester, const Key('external-payment-choose-file'));
      await tester.pumpAndSettle();
      expect(find.text(l10n.payExtFileChosen('receipt.png')), findsOneWidget);

      await tester.tap(find.byKey(const Key('external-payment-submit')));
      await tester.pump();
      // The upload is in flight: the button names it and cannot be tapped again.
      expect(find.text(l10n.payExtUploading), findsOneWidget);
      fakes.payment.uploadGate.complete();
      await tester.pump();
      expect(find.text(l10n.payExtSending), findsWidgets);
      fakes.payment.submitGate.complete();
      await tester.pumpAndSettle();

      expect(fakes.payment.calls, <String>[
        'upload:appt-1:receipt.png',
        'submit:appt-1:file-1:REF-77',
      ]);
      expect(find.text(l10n.payExtSent), findsOneWidget);
      expect(find.text(l10n.payExtSubmittedTitle), findsOneWidget);
      expect(find.text(l10n.payExtSubmittedBody('REF-77')), findsOneWidget);
      expect(find.byKey(const Key('external-payment-submit')), findsNothing);
    });

    testWidgets('MQA13-AB a sent proof asks the Requests list again', (
      WidgetTester tester,
    ) async {
      final _Fakes fakes = await pump(
        tester,
        status: payment(external: external()),
        choice: good,
        afterSubmit: payment(
          external: external(proofStatus: 'submitted', referenceNo: 'REF-1'),
        ),
      );
      await tester.enterText(
        find.byKey(const Key('external-payment-reference')),
        'REF-1',
      );
      await tapVisible(tester, const Key('external-payment-choose-file'));
      await tester.pumpAndSettle();
      expect(fakes.documents.fetches, 0);

      await tester.tap(find.byKey(const Key('external-payment-submit')));
      fakes.payment.uploadGate.complete();
      fakes.payment.submitGate.complete();
      await tester.pumpAndSettle();

      expect(fakes.payment.calls.last, startsWith('submit:'));
      expect(fakes.documents.fetches, 1);
    });

    testWidgets('PAYEXT-T18: a receipt screenshot can come straight from the '
        'photo library', (WidgetTester tester) async {
      await pump(
        tester,
        status: payment(external: external()),
        libraryChoice: const ChosenDocument(
          path: '/tmp/gcash.jpg',
          mimeType: 'image/jpeg',
          sizeBytes: 4096,
          displayName: 'gcash.jpg',
        ),
      );
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      expect(find.text(l10n.payExtChoosePhoto), findsOneWidget);
      await tapVisible(tester, const Key('external-payment-choose-photo'));
      await tester.pumpAndSettle();
      // A library pick reads as a photo whatever its name: the picker's names mean
      // nothing to the person (walk 2026-10-15).
      expect(find.text(l10n.payExtPhotoChosen), findsOneWidget);
    });

    testWidgets('an Android photo-picker name (a media number) reads as Photo '
        'attached', (WidgetTester tester) async {
      // Walk 2026-10-15: the Android picker returned "35.jpg", which neither the
      // image_picker prefix nor the raw-id check caught.
      await pump(
        tester,
        status: payment(external: external()),
        libraryChoice: const ChosenDocument(
          path: '/tmp/35.jpg',
          mimeType: 'image/jpeg',
          sizeBytes: 4096,
          displayName: '35.jpg',
        ),
      );
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tapVisible(tester, const Key('external-payment-choose-photo'));
      await tester.pumpAndSettle();
      expect(find.text(l10n.payExtPhotoChosen), findsOneWidget);
      expect(find.textContaining('35.jpg'), findsNothing);
    });

    testWidgets('a picker temp file name reads as Photo attached', (
      WidgetTester tester,
    ) async {
      await pump(
        tester,
        status: payment(external: external()),
        libraryChoice: const ChosenDocument(
          path: '/tmp/x.png',
          mimeType: 'image/png',
          sizeBytes: 4096,
          displayName: 'image_picker_2C78E300-1111-2222-3333-444455556666.png',
        ),
      );
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tapVisible(tester, const Key('external-payment-choose-photo'));
      await tester.pumpAndSettle();
      expect(find.text(l10n.payExtPhotoChosen), findsOneWidget);
      expect(find.textContaining('image_picker'), findsNothing);
    });

    testWidgets('PAYEXT-T10: a rejected proof shows the reason and the form '
        'again', (WidgetTester tester) async {
      await pump(
        tester,
        status: payment(
          external: external(
            proofStatus: 'rejected',
            referenceNo: 'REF-1',
            rejectionReason: 'Amount does not match',
          ),
        ),
      );
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

      expect(find.text(l10n.payExtRejectedTitle), findsOneWidget);
      expect(find.text('Amount does not match'), findsOneWidget);
      expect(find.byKey(const Key('external-payment-submit')), findsOneWidget);
    });

    testWidgets('PAYEXT-T11: a rejection with no reason says the fallback '
        'line', (WidgetTester tester) async {
      await pump(
        tester,
        status: payment(external: external(proofStatus: 'rejected')),
      );
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

      expect(find.text(l10n.payExtRejectedFallback), findsOneWidget);
    });

    testWidgets('PAYEXT-T12: a submitted proof waits for the notary with no '
        'form, and Check again re-reads the status', (
      WidgetTester tester,
    ) async {
      final _Fakes fakes = await pump(
        tester,
        status: payment(
          external: external(proofStatus: 'submitted', referenceNo: 'REF-9'),
        ),
      );
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

      expect(find.text(l10n.payExtSubmittedTitle), findsOneWidget);
      expect(find.text(l10n.payExtSubmittedBody('REF-9')), findsOneWidget);
      expect(find.byKey(const Key('external-payment-reference')), findsNothing);
      expect(find.byKey(const Key('external-payment-back')), findsOneWidget);

      fakes.request.status = payment(external: external(), paid: true);
      await tester.tap(find.byKey(const Key('external-payment-check-again')));
      await tester.pumpAndSettle();

      expect(fakes.request.statusReads, 2);
      expect(find.text(l10n.payExtPaidTitle), findsOneWidget);
    });

    testWidgets('PAYEXT-T13: a confirmed payment says it is complete with its '
        'reference', (WidgetTester tester) async {
      await pump(
        tester,
        status: payment(
          paid: true,
          external: external(proofStatus: 'submitted', referenceNo: 'REF-5'),
        ),
      );
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

      expect(find.text(l10n.payExtPaidTitle), findsOneWidget);
      expect(find.text(l10n.payExtPaidBody('REF-5')), findsOneWidget);
      expect(find.byKey(const Key('external-payment-reference')), findsNothing);
      expect(
        find.byKey(const Key('external-payment-check-again')),
        findsNothing,
      );
    });

    testWidgets('PAYEXT-T14: a server refusal reaches the user as the app\'s '
        'own words, never the server\'s sentence', (WidgetTester tester) async {
      final _Fakes fakes = await pump(
        tester,
        status: payment(external: external()),
        choice: good,
      );
      fakes.payment.fail = DioException(
        requestOptions: RequestOptions(path: '/x'),
        response: Response<Object?>(
          requestOptions: RequestOptions(path: '/x'),
          statusCode: 400,
          data: <String, Object?>{
            'message': 'Your proof of payment is already waiting for the ENP',
          },
        ),
        type: DioExceptionType.badResponse,
      );

      await tester.enterText(
        find.byKey(const Key('external-payment-reference')),
        'REF-1',
      );
      await tapVisible(tester, const Key('external-payment-choose-file'));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('external-payment-submit')));
      await tester.pump();
      fakes.payment.uploadGate.complete();
      await tester.pumpAndSettle();

      expect(find.byType(SnackBar), findsOneWidget);
      expect(find.textContaining('ENP'), findsNothing);
      // The form is usable again.
      expect(find.byKey(const Key('external-payment-submit')), findsOneWidget);
    });

    testWidgets('PAYEXT-T15: at 200% text no heading or label is split '
        'mid-word and nothing overflows', (WidgetTester tester) async {
      await tester.binding.setSurfaceSize(const Size(360, 740));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      final _Fakes fakes = _Fakes(
        status: payment(
          external: external(
            proofStatus: 'rejected',
            rejectionReason: 'Amount does not match',
          ),
        ),
      );
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            requestClientProvider.overrideWithValue(fakes.request),
            externalPaymentClientProvider.overrideWithValue(fakes.payment),
            externalProofPickerProvider.overrideWithValue(fakes.picker),
          ],
          child: MaterialApp(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            builder: (BuildContext context, Widget? child) => MediaQuery(
              data: MediaQuery.of(
                context,
              ).copyWith(textScaler: const TextScaler.linear(2)),
              child: child!,
            ),
            home: ExternalPaymentRoute(appointmentId: 'appt-1', onBack: () {}),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(tester.takeException(), isNull);
    });
  });

  group('the quote screen', () {
    BookingQuote quote() => const BookingQuote(
      appointmentId: 'review-1',
      isPaymentRequired: true,
      totalFeePhp: 1000,
      isPaid: false,
      status: 'quote_sent',
      quoteAppointmentId: 'appt-1',
      sessionMode: SessionMode.remote,
    );

    Future<_Fakes> pumpQuote(
      WidgetTester tester, {
      required bool paymentsOn,
      QuotePayment? charge,
    }) async {
      await tester.binding.setSurfaceSize(const Size(402, 874));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      final _Fakes fakes = _Fakes(
        status: charge ?? payment(external: external()),
      );
      final GoRouter router = GoRouter(
        routes: <RouteBase>[
          GoRoute(
            path: '/',
            builder: (BuildContext _, GoRouterState _) =>
                BookingQuoteRoute(appointmentId: 'review-1', onBack: () {}),
          ),
          GoRoute(
            path: AppRoutes.requestExternalPayment,
            builder: (BuildContext _, GoRouterState state) =>
                ExternalPaymentRoute(
                  appointmentId: state.pathParameters['id']!,
                  onBack: () {},
                ),
          ),
        ],
      );
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            requestClientProvider.overrideWithValue(fakes.request),
            externalPaymentClientProvider.overrideWithValue(fakes.payment),
            externalProofPickerProvider.overrideWithValue(fakes.picker),
            isFeatureEnabledProvider(
              FeatureFlag.payments,
            ).overrideWithValue(paymentsOn),
            reviewQuoteProvider(
              'review-1',
            ).overrideWith((Ref ref) async => quote()),
            reviewQuoteChargeProvider(
              'appt-1',
            ).overrideWith((Ref ref) async => fakes.request.status),
            bookedAppointmentStatusProvider(
              'appt-1',
            ).overrideWith((Ref ref) async => null),
          ],
          child: MaterialApp.router(
            routerConfig: router,
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
          ),
        ),
      );
      await tester.pumpAndSettle();
      return fakes;
    }

    // Updated for the quote proof sheet: a direct-payment quote now shows the
    // notary's details on the quote itself, and its primary action opens the
    // "Submit proof of payment" sheet instead of the separate pay screen.
    testWidgets('PAYEXT-T16: an external quote shows the payment details, and '
        'Submit proof of payment opens the proof sheet without starting a '
        'checkout', (WidgetTester tester) async {
      final _Fakes fakes = await pumpQuote(tester, paymentsOn: true);
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

      expect(find.text(l10n.reqQuotePaymentNotInApp), findsNothing);
      expect(
        find.byKey(const Key('quote-direct-payment-details')),
        findsOneWidget,
      );
      expect(
        find.byKey(const Key('booking-quote-submit-proof')),
        findsOneWidget,
      );

      await tester.tap(find.byKey(const Key('booking-quote-submit-proof')));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('proof-of-payment-sheet')), findsOneWidget);
      expect(find.byKey(const Key('proof-sheet-reference')), findsOneWidget);
      expect(fakes.request.started, isEmpty);
    });

    // Updated for the quote proof sheet: the payments module switch pauses the
    // platform's online checkout only. A direct payment never goes through it, and
    // web's document review quote sheet shows the proof form regardless, so the
    // client can still submit proof.
    testWidgets(
      'PAYEXT-T17: with payments switched off an external quote still '
      'offers proof of payment, and never says paying is not in this version',
      (WidgetTester tester) async {
        await pumpQuote(tester, paymentsOn: false);
        final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

        expect(find.text(l10n.reqQuotePaymentNotInApp), findsNothing);
        expect(find.textContaining(l10n.payExtPaused), findsNothing);
        expect(
          find.byKey(const Key('booking-quote-submit-proof')),
          findsOneWidget,
        );
      },
    );
  });
}

class _Adapter implements HttpClientAdapter {
  _Adapter(this._bodies);

  final List<String> _bodies;
  final List<RequestOptions> sent = <RequestOptions>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    sent.add(options);
    return ResponseBody.fromString(
      _bodies[sent.length - 1],
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

class _Fakes {
  _Fakes({
    required QuotePayment status,
    DocumentChoice? choice,
    QuotePayment? afterSubmit,
  }) : request = _FakeRequestClient(status),
       payment = _FakePaymentClient(afterSubmit ?? status),
       picker = _FakePicker(choice);

  final _FakeRequestClient request;
  final _FakePaymentClient payment;
  final _FakePicker picker;
  final _CountingSource documents = _CountingSource();
}

/// The Requests list's source, counting how often it is asked (MQA-13 AB).
class _CountingSource implements list_source.DocumentSource {
  int fetches = 0;

  @override
  Future<DocumentList> fetch() async {
    fetches++;
    return const DocumentList(documents: <DocumentSummary>[]);
  }
}

class _FakeRequestClient extends UnavailableRequestClient {
  _FakeRequestClient(this.status);

  QuotePayment status;
  int statusReads = 0;
  final List<String> started = <String>[];

  @override
  Future<QuotePayment> quotePaymentStatus(String appointmentId) async {
    statusReads++;
    return status;
  }

  @override
  Future<QuotePayment> startQuotePayment(
    String requestId, {
    DateTime? selectedSlot,
    bool confirmHybridSetup = false,
  }) async {
    started.add(requestId);
    return status;
  }
}

class _FakePaymentClient implements ExternalPaymentClient {
  DateTime? expiresAt;
  String? secretaryContact;

  @override
  Future<({DateTime? expiresAt, String? secretaryContact})> quoteTerms(
    String appointmentId,
  ) async => (expiresAt: expiresAt, secretaryContact: secretaryContact);

  _FakePaymentClient(this._after);

  final QuotePayment _after;
  final List<String> calls = <String>[];
  final Completer<void> uploadGate = Completer<void>();
  final Completer<void> submitGate = Completer<void>();
  Object? fail;

  @override
  Future<String> uploadProof(String appointmentId, ChosenDocument file) async {
    calls.add('upload:$appointmentId:${file.displayName}');
    await uploadGate.future;
    if (fail != null) throw fail!;
    return 'file-1';
  }

  @override
  Future<QuotePayment> submitProof(
    String appointmentId, {
    required String proofFileObjectId,
    required String referenceNo,
  }) async {
    calls.add('submit:$appointmentId:$proofFileObjectId:$referenceNo');
    await submitGate.future;
    return _after;
  }
}

class _FakePicker implements DocumentPicker {
  _FakePicker(this.choice);

  DocumentChoice? choice;

  @override
  Future<DocumentChoice> choose(DocumentSource source) async =>
      choice ?? const DocumentChoiceCancelled();
}
