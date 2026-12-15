import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/data/http_document_source.dart'
    as list_source;
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/ops/domain/operational_state.dart';
import 'package:mobile/features/ops/presentation/screens/operational_gate.dart';
import 'package:mobile/features/payment/data/external_payment_client.dart';
import 'package:mobile/features/payment/domain/external_payment.dart';
import 'package:mobile/features/payment/presentation/screens/external_payment_route.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';

/// Quote paid directly to the notary: the quote screen shows the transaction details,
/// and "Submit proof of payment" opens a bottom sheet.
void main() {
  ExternalQuotePayment external({
    String proofStatus = 'awaiting_proof',
    String method = 'gcash',
    String? referenceNo,
    String? rejectionReason,
  }) => ExternalQuotePayment.fromJson(<String, Object?>{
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
  })!;

  const BookingQuote quote = BookingQuote(
    appointmentId: 'review-1',
    isPaymentRequired: true,
    totalFeePhp: 1000,
    isPaid: false,
    status: 'quote_sent',
    quoteAppointmentId: 'appt-1',
    sessionMode: SessionMode.remote,
  );

  const ChosenDocument receipt = ChosenDocument(
    path: '/home/receipt.png',
    mimeType: 'image/png',
    sizeBytes: 2048,
    displayName: 'receipt.png',
  );

  Future<_Fakes> pumpQuote(
    WidgetTester tester, {
    required ExternalQuotePayment direct,
    bool paymentsOn = true,
    DocumentChoice? choice,
    ExternalQuotePayment? afterSubmit,
    int total = 1120,
  }) async {
    await tester.binding.setSurfaceSize(const Size(402, 874));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final _Fakes fakes = _Fakes(
      status: QuotePayment(
        appointmentId: 'appt-1',
        isPaid: false,
        totalFeePhp: total,
        externalPayment: direct,
      ),
      choice: choice,
      afterSubmit: afterSubmit == null
          ? null
          : QuotePayment(
              appointmentId: 'appt-1',
              isPaid: false,
              totalFeePhp: total,
              externalPayment: afterSubmit,
            ),
    );
    fakes.payment.uploadGate.complete();
    fakes.payment.submitGate.complete();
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
          documentSourceProvider.overrideWithValue(fakes.documents),
          isFeatureEnabledProvider(
            FeatureFlag.payments,
          ).overrideWithValue(paymentsOn),
          reviewQuoteProvider(
            'review-1',
          ).overrideWith((Ref ref) async => quote),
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

  Future<AppL10n> en() => AppL10n.delegate.load(AppLocale.english);

  Future<void> openSheet(WidgetTester tester) async {
    await tester.ensureVisible(
      find.byKey(const Key('booking-quote-submit-proof')),
    );
    await tester.tap(find.byKey(const Key('booking-quote-submit-proof')));
    await tester.pumpAndSettle();
  }

  testWidgets('QPROOF-T01: a direct-payment quote shows the notary\'s '
      'transaction details and Submit proof of payment', (
    WidgetTester tester,
  ) async {
    await pumpQuote(tester, direct: external());
    final AppL10n l10n = await en();

    final Finder details = find.byKey(
      const Key('quote-direct-payment-details'),
    );
    expect(details, findsOneWidget);
    expect(
      find.descendant(of: details, matching: find.text(l10n.payExtMethodGcash)),
      findsOneWidget,
    );
    expect(
      find.descendant(
        of: details,
        matching: find.text(l10n.payExtRowAccountName),
      ),
      findsOneWidget,
    );
    expect(
      find.descendant(of: details, matching: find.text('Atty. Maria Reyes')),
      findsOneWidget,
    );
    expect(
      find.descendant(of: details, matching: find.text(l10n.payExtRowMobile)),
      findsOneWidget,
    );
    expect(
      find.descendant(of: details, matching: find.text('09171234567')),
      findsOneWidget,
    );
    expect(
      find.descendant(of: details, matching: find.text(l10n.payExtRowAmount)),
      findsOneWidget,
    );
    expect(
      find.descendant(of: details, matching: find.textContaining('1,120')),
      findsOneWidget,
    );
    expect(find.byKey(const Key('quote-direct-payment-copy')), findsOneWidget);
    expect(find.text('Put your booking name in the reference'), findsOneWidget);
    expect(find.text(l10n.payExtSubmit), findsOneWidget);
    expect(find.byKey(const Key('booking-quote-decline')), findsOneWidget);
  });

  testWidgets('QPROOF-T02: a bank transfer names the bank and the account '
      'number', (WidgetTester tester) async {
    await pumpQuote(tester, direct: external(method: 'bank_transfer'));
    final AppL10n l10n = await en();

    expect(find.text(l10n.payExtMethodBank), findsOneWidget);
    expect(find.text('BDO'), findsOneWidget);
    expect(find.text(l10n.payExtRowAccountNumber), findsOneWidget);
    expect(find.text('0012-3456-7890'), findsOneWidget);
  });

  testWidgets('QPROOF-T03: with the payments module switched off a '
      'direct-payment quote still offers proof of payment', (
    WidgetTester tester,
  ) async {
    await pumpQuote(tester, direct: external(), paymentsOn: false);
    final AppL10n l10n = await en();

    expect(find.textContaining(l10n.payExtPaused), findsNothing);
    expect(find.byKey(const Key('booking-quote-submit-proof')), findsOneWidget);
  });

  testWidgets('QPROOF-T04: Submit proof of payment opens the sheet, and '
      'Submit with nothing filled in says what is missing and sends nothing', (
    WidgetTester tester,
  ) async {
    final _Fakes fakes = await pumpQuote(tester, direct: external());
    final AppL10n l10n = await en();

    await openSheet(tester);
    expect(find.byKey(const Key('proof-of-payment-sheet')), findsOneWidget);
    expect(find.byKey(const Key('proof-sheet-reference')), findsOneWidget);

    await tester.tap(find.byKey(const Key('proof-sheet-submit')));
    await tester.pumpAndSettle();

    expect(find.text(l10n.payExtErrorReference), findsOneWidget);
    expect(find.text(l10n.payExtErrorFile), findsOneWidget);
    expect(fakes.payment.calls, isEmpty);
    expect(find.byKey(const Key('proof-of-payment-sheet')), findsOneWidget);
  });

  testWidgets('QPROOF-T05: a reference alone is not enough without a receipt', (
    WidgetTester tester,
  ) async {
    final _Fakes fakes = await pumpQuote(tester, direct: external());
    final AppL10n l10n = await en();

    await openSheet(tester);
    await tester.enterText(
      find.byKey(const Key('proof-sheet-reference')),
      'REF-77',
    );
    await tester.tap(find.byKey(const Key('proof-sheet-submit')));
    await tester.pumpAndSettle();

    expect(find.text(l10n.payExtErrorReference), findsNothing);
    expect(find.text(l10n.payExtErrorFile), findsOneWidget);
    expect(fakes.payment.calls, isEmpty);
  });

  testWidgets('QPROOF-T06: attach offers take a photo or choose a file, and a '
      'file of the wrong type is refused', (WidgetTester tester) async {
    await pumpQuote(
      tester,
      direct: external(),
      choice: const ChosenDocument(
        path: '/home/receipt.gif',
        mimeType: 'image/gif',
        sizeBytes: 2048,
        displayName: 'receipt.gif',
      ),
    );
    final AppL10n l10n = await en();

    await openSheet(tester);
    await tester.tap(find.byKey(const Key('proof-sheet-attach')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('upload-option-camera')), findsOneWidget);
    expect(find.byKey(const Key('upload-option-files')), findsOneWidget);

    await tester.tap(find.byKey(const Key('upload-option-files')));
    await tester.pumpAndSettle();
    expect(find.text(l10n.payExtErrorFileType), findsOneWidget);
    expect(find.byKey(const Key('proof-sheet-file-name')), findsNothing);
  });

  testWidgets('QPROOF-T07: a valid submit uploads, then sends, closes the '
      'sheet and shows the waiting state', (WidgetTester tester) async {
    final _Fakes fakes = await pumpQuote(
      tester,
      direct: external(),
      choice: receipt,
      afterSubmit: external(proofStatus: 'submitted', referenceNo: 'REF-77'),
    );
    final AppL10n l10n = await en();

    await openSheet(tester);
    await tester.enterText(
      find.byKey(const Key('proof-sheet-reference')),
      '  REF-77  ',
    );
    await tester.tap(find.byKey(const Key('proof-sheet-attach')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('upload-option-camera')));
    await tester.pumpAndSettle();
    expect(find.text(l10n.payExtPhotoChosen), findsOneWidget);

    // The server now reports the proof as submitted.
    fakes.request.status = fakes.payment.after;
    await tester.tap(find.byKey(const Key('proof-sheet-submit')));
    await tester.pumpAndSettle();

    expect(fakes.payment.calls, <String>[
      'upload:appt-1:receipt.png',
      'submit:appt-1:file-1:REF-77',
    ]);
    expect(find.byKey(const Key('proof-of-payment-sheet')), findsNothing);
    expect(
      find.byKey(const Key('quote-direct-payment-submitted')),
      findsOneWidget,
    );
    expect(find.text(l10n.proofSheetWaiting), findsOneWidget);
    expect(find.byKey(const Key('booking-quote-submit-proof')), findsNothing);
    // VD-29: no Check again once the proof is in; Join session waits, disabled.
    expect(find.byKey(const Key('booking-quote-proof-check')), findsNothing);
    expect(find.byKey(const Key('booking-quote-join-session')), findsOneWidget);
  });

  testWidgets('QPROOF-T08: a submitted proof shows the waiting state', (
    WidgetTester tester,
  ) async {
    await pumpQuote(
      tester,
      direct: external(proofStatus: 'submitted', referenceNo: 'REF-77'),
    );
    final AppL10n l10n = await en();

    expect(find.text(l10n.proofSheetWaiting), findsOneWidget);
    expect(find.text(l10n.payExtSubmittedBody('REF-77')), findsOneWidget);
    expect(find.byKey(const Key('booking-quote-submit-proof')), findsNothing);
    // VD-29: no Check again once the proof is in; Join session waits, disabled.
    expect(find.byKey(const Key('booking-quote-proof-check')), findsNothing);
    expect(find.byKey(const Key('booking-quote-join-session')), findsOneWidget);
  });

  testWidgets('QPROOF-T09: a rejected proof shows the reason and lets the '
      'client submit a new one', (WidgetTester tester) async {
    final _Fakes fakes = await pumpQuote(
      tester,
      direct: external(
        proofStatus: 'rejected',
        rejectionReason: 'The amount received was short',
      ),
      choice: receipt,
      afterSubmit: external(proofStatus: 'submitted', referenceNo: 'REF-88'),
    );
    final AppL10n l10n = await en();

    expect(
      find.byKey(const Key('quote-direct-payment-rejected')),
      findsOneWidget,
    );
    expect(find.text('The amount received was short'), findsOneWidget);
    expect(find.text(l10n.proofSheetResubmit), findsOneWidget);

    await openSheet(tester);
    expect(find.byKey(const Key('proof-sheet-rejected')), findsOneWidget);
    expect(
      find.descendant(
        of: find.byKey(const Key('proof-sheet-rejected')),
        matching: find.text('The amount received was short'),
      ),
      findsOneWidget,
    );

    await tester.enterText(
      find.byKey(const Key('proof-sheet-reference')),
      'REF-88',
    );
    await tester.tap(find.byKey(const Key('proof-sheet-attach')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('upload-option-files')));
    await tester.pumpAndSettle();
    fakes.request.status = fakes.payment.after;
    await tester.tap(find.byKey(const Key('proof-sheet-submit')));
    await tester.pumpAndSettle();

    expect(fakes.payment.calls, <String>[
      'upload:appt-1:receipt.png',
      'submit:appt-1:file-1:REF-88',
    ]);
    expect(find.text(l10n.proofSheetWaiting), findsOneWidget);
    expect(
      find.byKey(const Key('quote-direct-payment-rejected')),
      findsNothing,
    );
  });

  testWidgets('QPROOF-T10: the sheet fits with the keyboard open', (
    WidgetTester tester,
  ) async {
    await pumpQuote(tester, direct: external());
    await openSheet(tester);
    tester.view.viewInsets = const FakeViewPadding(bottom: 340 * 3);
    addTearDown(tester.view.resetViewInsets);
    await tester.pumpAndSettle();
    await tester.showKeyboard(find.byKey(const Key('proof-sheet-reference')));
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(find.byKey(const Key('proof-sheet-submit')), findsOneWidget);
  });

  testWidgets('VD-29: the Submit button is full width', (
    WidgetTester tester,
  ) async {
    await pumpQuote(tester, direct: external());
    await openSheet(tester);
    final Rect sheet = tester.getRect(
      find.byKey(const Key('proof-of-payment-sheet')),
    );
    final Rect submit = tester.getRect(
      find.byKey(const Key('proof-sheet-submit')),
    );
    // 20 px padding on each side of the sheet.
    expect(submit.left, closeTo(sheet.left + 20, 0.5));
    expect(submit.right, closeTo(sheet.right - 20, 0.5));
  });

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
  final _EmptySource documents = _EmptySource();
}

class _EmptySource implements list_source.DocumentSource {
  @override
  Future<DocumentList> fetch() async =>
      const DocumentList(documents: <DocumentSummary>[]);
}

class _FakeRequestClient extends UnavailableRequestClient {
  _FakeRequestClient(this.status);

  QuotePayment status;

  @override
  Future<QuotePayment> quotePaymentStatus(String appointmentId) async => status;
}

class _FakePaymentClient implements ExternalPaymentClient {
  _FakePaymentClient(this.after);

  final QuotePayment after;
  final List<String> calls = <String>[];
  final Completer<void> uploadGate = Completer<void>();
  final Completer<void> submitGate = Completer<void>();

  @override
  Future<({DateTime? expiresAt, String? secretaryContact})> quoteTerms(
    String appointmentId,
  ) async => (expiresAt: null, secretaryContact: null);

  @override
  Future<String> uploadProof(String appointmentId, ChosenDocument file) async {
    calls.add('upload:$appointmentId:${file.displayName}');
    await uploadGate.future;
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
    return after;
  }
}

class _FakePicker implements DocumentPicker {
  _FakePicker(this.choice);

  DocumentChoice? choice;

  @override
  Future<DocumentChoice> choose(DocumentSource source) async =>
      choice ?? const DocumentChoiceCancelled();
}
