import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/delivery/domain/certified_copy.dart';
import 'package:mobile/features/delivery/presentation/screens/request_certified_copy_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

/// MQA-6 (PAL-181), the certified true copy form as walked on 10/29.
///
/// Three findings on one screen: the date of the notarial act was asked for although the
/// server sends it, "Please answer every question above" named no question and stayed up
/// after the blank was filled, and "Use this signature" changed nothing anyone could see.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  SignedDocumentRecord record({DateTime? completedAt}) => SignedDocumentRecord(
    id: 'apt-1:file-1',
    appointmentId: 'apt-1',
    documentFileId: 'file-1',
    documentTitle: 'Affidavit of Loss',
    enpName: 'Atty. Test',
    registryEntryHint: 'Book 6 / Entry 103',
    completedAt: completedAt,
  );

  Future<void> mount(WidgetTester tester, SignedDocumentRecord record) =>
      pumpComponentRaw(
        tester,
        RequestCertifiedCopyScreen(
          record: record,
          requesterName: 'Client Testing',
          onSubmit:
              ({
                required String requesterAddress,
                required CtcComplianceForm compliance,
                required QSignature signature,
              }) {},
          onBack: () {},
          onGetHelp: () {},
        ),
      );

  Future<void> fill(WidgetTester tester, String label, String text) async {
    await tester.ensureVisible(find.text(label));
    await tester.enterText(
      find.descendant(
        of: find.ancestor(
          of: find.text(label),
          matching: find.byType(QTextField),
        ),
        matching: find.byType(EditableText),
      ),
      text,
    );
    await tester.pump();
  }

  Future<void> send(WidgetTester tester) async {
    await tester.ensureVisible(find.text(l10n.ctcFormSubmit));
    await tester.tap(find.text(l10n.ctcFormSubmit));
    await tester.pump();
  }

  Future<void> sign(WidgetTester tester) async {
    final Finder canvas = find
        .descendant(
          of: find.byType(QSignaturePad),
          matching: find.byType(CustomPaint),
        )
        .first;
    await tester.ensureVisible(canvas);
    await tester.dragFrom(tester.getCenter(canvas), const Offset(40, 20));
    await tester.pump();
  }

  testWidgets(
    'MQA6-C01 the date of the notarial act is prefilled from the server',
    (WidgetTester tester) async {
      await mount(tester, record(completedAt: DateTime.utc(2026, 10, 26, 3)));

      expect(
        find.descendant(
          of: find.ancestor(
            of: find.text(l10n.ctcFieldActDate),
            matching: find.byType(QTextField),
          ),
          matching: find.text('2026-10-26'),
        ),
        findsOneWidget,
      );
    },
  );

  testWidgets('MQA6-C02 an unknown date is left for the client to give', (
    WidgetTester tester,
  ) async {
    await mount(tester, record());

    expect(find.text('2026-10-26'), findsNothing);
  });

  testWidgets(
    'MQA6-C03 a refused send names the blank answers and clears as they are given',
    (WidgetTester tester) async {
      await mount(tester, record(completedAt: DateTime.utc(2026, 10, 26, 3)));
      await fill(tester, l10n.ctcFieldAddress, '12 Mabini St, Manila');

      await send(tester);

      final String named = l10n.ctcFormMissingFields(
        '${l10n.ctcFieldIdentityCheck}, ${l10n.ctcFieldPurpose}',
      );
      expect(find.text(named), findsOneWidget);
      expect(find.text(l10n.ctcFormIncomplete), findsNothing);

      // Answering one shortens the list without another press of Send.
      await fill(tester, l10n.ctcFieldIdentityCheck, 'Passport shown on video');
      expect(
        find.text(l10n.ctcFormMissingFields(l10n.ctcFieldPurpose)),
        findsOneWidget,
      );

      // Answering the last moves on to what is still missing: the signature.
      await fill(tester, l10n.ctcFieldPurpose, 'Bank requirement');
      expect(find.textContaining(l10n.ctcFieldPurpose), findsOneWidget);
      expect(find.text(l10n.ctcFormSignatureMissing), findsOneWidget);
    },
  );

  testWidgets(
    'MQA6-C04 "Use this signature" visibly confirms, and drawing again undoes it',
    (WidgetTester tester) async {
      await mount(tester, record());
      await sign(tester);

      await tester.ensureVisible(find.text(l10n.vidSignConfirm));
      await tester.tap(find.text(l10n.vidSignConfirm));
      await tester.pump();

      expect(find.text(l10n.vidSignConfirmed), findsOneWidget);
      expect(find.text(l10n.vidSignConfirmedNote), findsOneWidget);
      expect(find.text(l10n.vidSignConfirm), findsNothing);

      await sign(tester);

      expect(find.text(l10n.vidSignConfirmed), findsNothing);
      expect(find.text(l10n.vidSignConfirmedNote), findsNothing);
      expect(find.text(l10n.vidSignConfirm), findsOneWidget);
    },
  );
}
