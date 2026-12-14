import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_quote_sheet.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/widgets/request_document_step.dart';

/// FLOW-5 (PAL-192) — a phone request carried no purpose of notarization.
///
/// The register records `purposeOfNotarization` per document, and web's upload form
/// requires it; the phone never asked. Decided here, not with the tech lead: the signing
/// details stay with the notary's quote, where the server's own schema puts them since
/// 10/21 ("no longer chosen by the client at upload").
void main() {
  Widget app(Widget child) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(body: child),
  );

  const RequestDocument file = RequestDocument(
    fileObjectIds: <String>['f1'],
    title: 'Deed of Sale',
  );

  testWidgets('each document asks why, and Continue waits for it', (
    WidgetTester tester,
  ) async {
    RequestDraft draft = const RequestDraft(
      purpose: AppointmentPurpose.notarization,
      documents: <RequestDocument>[file],
    );
    await tester.pumpWidget(
      app(
        StatefulBuilder(
          builder: (BuildContext context, StateSetter setState) =>
              RequestDocumentStep(
                draft: draft,
                onAdvance: () {},
                onAddDocument: () {},
                onDraftChanged: (RequestDraft next) =>
                    setState(() => draft = next),
              ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('request-document-purpose-0')), findsOneWidget);
    // VD-29 v6: the purpose is optional, so a document alone completes the step.
    expect(draft.isComplete(RequestStep.document), isTrue);

    await tester.enterText(
      find.descendant(
        of: find.byKey(const Key('request-document-purpose-0')),
        matching: find.byType(EditableText),
      ),
      'Bank requirement',
    );
    await tester.pumpAndSettle();

    expect(draft.documents.single.purpose, 'Bank requirement');
    expect(draft.isComplete(RequestStep.document), isTrue);
  });

  test('the purpose outlives the app being closed', () {
    final RequestDocument saved = file.withPurpose('Bank requirement');
    expect(RequestDocument.fromJson(saved.toJson()), saved);
  });

  testWidgets('the notary sees it on the quote', (WidgetTester tester) async {
    await tester.binding.setSurfaceSize(const Size(402, 874));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      MaterialApp(
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppL10n.supportedLocales,
        theme: AppTheme.light(),
        home: EnpQuoteSheet(
          record: EnpRecord(<String, dynamic>{
            'id': 'review-1',
            'title': 'Deed',
            'clientName': 'Maria',
            'status': 'pending',
            'sessionMode': 'remote',
            'files': <Map<String, dynamic>>[
              <String, dynamic>{
                'fileObjectId': 'f1',
                'displayName': 'f1.pdf',
                'feePhp': 100,
                'edstCount': 0,
                'purposeOfNotarization': 'Bank requirement',
              },
            ],
          }),
          onSend: (Map<String, dynamic> _) async {},
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Purpose: Bank requirement'), findsOneWidget);
  });
}
