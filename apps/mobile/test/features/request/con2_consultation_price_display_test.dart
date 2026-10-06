import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/ph_formats.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_screen.dart';

import '../../support/harness.dart';

/// CON-2 (PAL-53) — the consultation figure is the lawyer's fee, and says so.
///
/// Product rule (2026-10-06): the client pays the lawyer's fee plus payment processing
/// and VAT; Qredits are the ENP's. So the review step may show the lawyer's fee before a
/// quote exists, but never under a word that reads as the amount charged, and the card
/// itself names what is added. These assert the English copy itself, because the defect
/// was the wording, not the arithmetic.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  Widget step(RequestStep step, RequestDraft draft) => RequestWizardScreen(
    step: step,
    draft: draft,
    onBack: () {},
    onDraftChanged: (RequestDraft _) {},
    onAdvance: () {},
  );

  RequestDraft consultation(int minutes) => RequestDraft(
    purpose: AppointmentPurpose.consultation,
    consultationDurationMinutes: minutes,
    mode: SessionMode.remote,
  );

  Finder inFeeCard(Finder matching) => find.descendant(
    of: find.byKey(const Key('request-review-consultation-fee')),
    matching: matching,
  );

  testWidgets('CON2-T02: a 30-minute consultation shows the lawyer\'s fee, '
      'labelled as such, with what is added in the same card', (
    WidgetTester tester,
  ) async {
    await pumpComponent(
      tester,
      step(RequestStep.review, consultation(30)),
      chrome: PumpChrome.page,
      theme: AppTheme.light(),
    );

    expect(inFeeCard(find.text("Lawyer's fee")), findsOneWidget);
    expect(inFeeCard(find.text(PhFormats.currency(50))), findsOneWidget);
    expect(
      inFeeCard(
        find.text(
          'Payment processing and VAT are added at checkout. '
          'You pay only after the lawyer accepts.',
        ),
      ),
      findsOneWidget,
    );
    expect(
      find.text('Consultation fee'),
      findsNothing,
      reason: 'the old label read as the amount charged',
    );
  });

  testWidgets('CON2-T03: a 3-hour consultation shows a ₱300 lawyer\'s fee', (
    WidgetTester tester,
  ) async {
    await pumpComponent(
      tester,
      step(RequestStep.review, consultation(180)),
      chrome: PumpChrome.page,
      theme: AppTheme.light(),
    );
    expect(inFeeCard(find.text(PhFormats.currency(300))), findsOneWidget);
    expect(inFeeCard(find.text("Lawyer's fee")), findsOneWidget);
  });

  testWidgets(
    'CON2-T04: the length picker says its rate is the lawyer\'s fee',
    (WidgetTester tester) async {
      await pumpComponent(
        tester,
        step(RequestStep.mode, consultation(30)),
        chrome: PumpChrome.page,
        theme: AppTheme.light(),
      );
      expect(
        find.text(
          "The lawyer's fee is ${PhFormats.currency(50)} per 30 minutes. "
          'You can book up to 3 hours.',
        ),
        findsOneWidget,
      );
    },
  );
}
