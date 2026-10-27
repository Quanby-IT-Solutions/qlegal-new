import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_quote_sheet.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/widgets/request_document_step.dart';

/// FLOW-2 (PAL-189) — a jurat cannot be pre-signed; the quote sheet offered it anyway.
///
/// Since 10/24 the server refuses "Jurat documents must be uploaded unsigned and signed
/// during the notarization session." (`appointments.schema.ts`). Web disables Pre-signed
/// for a jurat, forces Live when a line becomes a jurat, and clears the signing-status tick.
void main() {
  Future<void> mount(WidgetTester tester, Map<String, dynamic> file) async {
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
            'title': 'Affidavit',
            'clientName': 'Maria',
            'status': 'pending',
            'sessionMode': 'remote',
            'files': <Map<String, dynamic>>[
              <String, dynamic>{
                'fileObjectId': 'f1',
                'displayName': 'f1.pdf',
                'documentType': 'Affidavit of Loss',
                'feePhp': 100,
                'edstCount': 0,
                ...file,
              },
            ],
          }),
          onSend: (Map<String, dynamic> _) async {},
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  const Key notice = ValueKey<String>('enp-quote-jurat-live-only-f1');

  String signingShown(WidgetTester tester) => tester
      .widget<DropdownButtonFormField<String>>(
        find.byWidgetPredicate(
          (Widget w) =>
              w is DropdownButtonFormField<String> &&
              w.key.toString().contains('enp-quote-signing-f1'),
        ),
      )
      .initialValue!;

  Future<void> openSigning(WidgetTester tester) async {
    final Finder field = find.text('Live signing').first;
    await tester.ensureVisible(field);
    await tester.tap(field);
    await tester.pumpAndSettle();
  }

  Future<void> chooseAct(WidgetTester tester, String from, String to) async {
    final Finder field = find.text(from).first;
    await tester.ensureVisible(field);
    await tester.tap(field);
    await tester.pumpAndSettle();
    await tester.tap(find.text(to).last);
    await tester.pumpAndSettle();
  }

  testWidgets('a jurat that arrives pre-signed starts live, with the notice', (
    WidgetTester tester,
  ) async {
    await mount(tester, <String, dynamic>{
      'notarizationType': 'jurat',
      'signingMode': 'pre_signed',
    });
    expect(signingShown(tester), 'live');
    expect(find.byKey(notice), findsOneWidget);
  });

  testWidgets('a jurat line cannot be set to Pre-signed', (
    WidgetTester tester,
  ) async {
    await mount(tester, <String, dynamic>{'notarizationType': 'jurat'});
    await openSigning(tester);
    final DropdownMenuItem<String> preSigned = tester
        .widget<DropdownMenuItem<String>>(
          find.ancestor(
            of: find.text('Pre-signed').last,
            matching: find.byType(DropdownMenuItem<String>),
          ),
        );
    expect(preSigned.enabled, isFalse);
  });

  testWidgets('a pre-signed line changed to Jurat becomes live, unticked', (
    WidgetTester tester,
  ) async {
    await mount(tester, <String, dynamic>{
      'notarizationType': 'acknowledgment',
      'signingMode': 'pre_signed',
    });
    expect(signingShown(tester), 'pre_signed');
    expect(find.byKey(notice), findsNothing);

    final Finder confirm = find.byKey(
      const ValueKey<String>('enp-quote-confirm-signing-f1'),
    );
    await tester.ensureVisible(confirm);
    await tester.tap(confirm.hitTestable());
    await tester.pumpAndSettle();

    await chooseAct(tester, 'Acknowledgment', 'Jurat');

    expect(signingShown(tester), 'live');
    expect(find.byKey(notice), findsOneWidget);
    final CheckboxListTile tick = tester.widget<CheckboxListTile>(confirm);
    expect(tick.value, isFalse);
  });

  testWidgets('other acts still offer both modes', (WidgetTester tester) async {
    await mount(tester, <String, dynamic>{
      'notarizationType': 'acknowledgment',
    });
    await openSigning(tester);
    final DropdownMenuItem<String> preSigned = tester
        .widget<DropdownMenuItem<String>>(
          find.ancestor(
            of: find.text('Pre-signed').last,
            matching: find.byType(DropdownMenuItem<String>),
          ),
        );
    expect(preSigned.enabled, isTrue);
  });
  group('the client is told at upload', () {
    Future<void> step(WidgetTester tester, AppointmentPurpose purpose) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: Scaffold(
            body: RequestDocumentStep(
              draft: RequestDraft(purpose: purpose),
              onAdvance: () {},
              onAddDocument: () {},
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
    }

    const Key clientNotice = Key('request-document-jurat-notice');

    testWidgets('a notarization says to upload a jurat unsigned', (
      WidgetTester tester,
    ) async {
      await step(tester, AppointmentPurpose.notarization);
      expect(find.byKey(clientNotice), findsOneWidget);
    });

    testWidgets('a consultation does not', (WidgetTester tester) async {
      await step(tester, AppointmentPurpose.consultation);
      expect(find.byKey(clientNotice), findsNothing);
    });
  });
}
