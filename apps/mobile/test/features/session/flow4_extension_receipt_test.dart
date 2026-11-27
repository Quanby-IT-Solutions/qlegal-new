import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/payment/data/external_payment_client.dart';
import 'package:mobile/features/payment/domain/external_payment.dart';
import 'package:mobile/features/payment/presentation/screens/external_payment_route.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/session/data/meeting_extension_client.dart';
import 'package:mobile/features/session/presentation/screens/extension_receipt_route.dart';

/// FLOW-4 (PAL-191): the client's receipt for a ₱50 paid directly to the notary. The
/// account, the reference and the file are the quote's own direct-payment panel; the
/// receipt is uploaded the same way web does it, then sent to the extension's route.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  testWidgets(
    'FLOW4-P01 the receipt is uploaded, sent to the extension, and the screen closes',
    (WidgetTester tester) async {
      tester.view.physicalSize = const Size(375, 667);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);

      final _Uploads uploads = _Uploads();
      final _Extension extension = _Extension();
      bool? closed;
      final MeetingExtension owed = MeetingExtension(
        owed: true,
        amountPhp: 50,
        channel: ExtensionChannel.direct,
        direct: ExternalQuotePayment.fromJson(<String, Object?>{
          'details': <String, Object?>{
            'method': 'gcash',
            'accountName': 'Enp Testing',
            'accountNumber': '09170000000',
          },
          'proofStatus': 'awaiting_proof',
          'hasProof': false,
        }),
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            externalPaymentClientProvider.overrideWithValue(uploads),
            meetingExtensionClientProvider.overrideWithValue(extension),
            externalProofPickerProvider.overrideWithValue(_Picker()),
          ],
          child: MaterialApp(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            home: ExtensionReceiptRoute(
              appointmentId: 'a1',
              extension: owed,
              onDone: (bool sent) => closed = sent,
            ),
          ),
        ),
      );
      await tester.pump();

      expect(find.text('Enp Testing'), findsOneWidget);
      // Walk 10/29: the quote's line said "so they can confirm your booking".
      expect(find.text(l10n.vidExtReceiptIntro), findsOneWidget);
      expect(find.text(l10n.payExtIntro), findsNothing);
      await tester.enterText(find.byType(TextField).first, 'R-77');
      await tester.ensureVisible(find.text(l10n.payExtChooseFile));
      await tester.tap(find.text(l10n.payExtChooseFile));
      await tester.pump();
      await tester.tap(find.text(l10n.payExtSubmit));
      await tester.pump();
      await tester.pump();

      expect(uploads.uploaded, <String>['a1:receipt.pdf']);
      expect(extension.proofs, <String>['a1:file-9:R-77']);
      expect(closed, isTrue);
    },
  );
}

class _Picker implements DocumentPicker {
  @override
  Future<DocumentChoice> choose(DocumentSource source) async =>
      const ChosenDocument(
        path: '/tmp/receipt.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1000,
        displayName: 'receipt.pdf',
      );
}

class _Uploads implements ExternalPaymentClient {
  final List<String> uploaded = <String>[];

  @override
  Future<String> uploadProof(String appointmentId, ChosenDocument file) async {
    uploaded.add('$appointmentId:${file.displayName}');
    return 'file-9';
  }

  @override
  Future<QuotePayment> submitProof(
    String appointmentId, {
    required String proofFileObjectId,
    required String referenceNo,
  }) => throw UnimplementedError('the quote route is not the extension');

  @override
  Future<({DateTime? expiresAt, String? secretaryContact})> quoteTerms(
    String appointmentId,
  ) => throw UnimplementedError();
}

class _Extension implements MeetingExtensionClient {
  final List<String> proofs = <String>[];

  @override
  Future<MeetingExtension> submitProof(
    String appointmentId, {
    required String proofFileObjectId,
    required String referenceNo,
  }) async {
    proofs.add('$appointmentId:$proofFileObjectId:$referenceNo');
    return const MeetingExtension(
      owed: true,
      amountPhp: 50,
      channel: ExtensionChannel.direct,
    );
  }

  @override
  noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}
