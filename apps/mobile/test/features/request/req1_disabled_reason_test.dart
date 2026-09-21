import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// QA-REQ-1 AC1 and AC2 — SF-08: a control that cannot be pressed says why.
///
/// **These assert the sentence, not that the button is disabled.** The defect was not a
/// missing guard — advancing was correctly blocked throughout. It was that the explanation
/// offered for the block was the step's own introduction: "Choose whichever is easiest." on
/// the document step, which names nothing that is missing and which the step *also* renders
/// as its guidance card, so one sentence appeared twice on one screen, once as advice and
/// once as a reason. A test that only checked `onPressed == null` passed before and after.
void main() {
  late AnalyticsService analytics;

  setUp(() {
    analytics = AnalyticsService(
      sink: RecordingAnalyticsSink(),
      consent: AnalyticsConsent.unknown,
      releaseTag: const ReleaseTag(
        version: '1.0.0',
        build: '1',
        environment: 'test',
      ),
    );
  });

  Widget wizard({required RequestStep step, required RequestDraft draft}) =>
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: AnalyticsScope(
          service: analytics,
          child: Scaffold(
            body: RequestWizardScreen(
              step: step,
              draft: draft,
              onBack: () {},
              onDraftChanged: (RequestDraft _) {},
              onAdvance: () {},
              onAddDocument: () {},
              onConfirm: () {},
            ),
          ),
        ),
      );

  Future<QButton> buttonLabelled(WidgetTester tester, String label) async {
    await tester.pump();
    return tester.widget<QButton>(find.widgetWithText(QButton, label));
  }

  group('QA-REQ-1 — a blocked step names what is missing (AC1, SF-08)', () {
    testWidgets('with no document, the reason asks for a document', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        wizard(step: RequestStep.document, draft: const RequestDraft()),
      );

      final QButton button = await buttonLabelled(tester, l10n.commonContinue);
      expect(button.onPressed, isNull);
      expect(button.disabledReason, l10n.reqDocumentNeeded);
      expect(
        button.disabledReason,
        isNot(l10n.docAddIntro),
        reason:
            'the step introduction is not a reason, and it is already on screen as the '
            'guidance card',
      );
    });

    testWidgets('a document on its own unlocks the step (NPR-1)', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        wizard(
          step: RequestStep.document,
          draft: const RequestDraft(
            documentId: 'doc-1',
            documentTitle: 'Deed of Sale',
            bookingDocumentIds: <String>['file-1'],
          ),
        ),
      );

      // The step used to also demand an instrument. `documents[].documentType` is
      // optional on the create contract and the ENP sets it at quote time, so there is
      // nothing left for the client to answer here.
      final QButton button = await buttonLabelled(tester, l10n.commonContinue);
      expect(button.onPressed, isNotNull);
      expect(button.disabledReason, isNull);
    });

    testWidgets('an online session must answer the recording question (NPR-1)', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        wizard(
          step: RequestStep.mode,
          draft: const RequestDraft(
            documentId: 'doc-1',
            bookingDocumentIds: <String>['file-1'],
            mode: SessionMode.remote,
          ),
        ),
      );

      final QButton button = await buttonLabelled(tester, l10n.commonContinue);
      expect(button.onPressed, isNull);
      expect(button.disabledReason, l10n.reqRecordingNeeded);
    });

    testWidgets('an in-person session has no recording question to answer', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        wizard(
          step: RequestStep.mode,
          draft: const RequestDraft(
            documentId: 'doc-1',
            bookingDocumentIds: <String>['file-1'],
            mode: SessionMode.inPerson,
          ),
        ),
      );

      final QButton button = await buttonLabelled(tester, l10n.commonContinue);
      expect(button.onPressed, isNotNull);
      expect(button.disabledReason, isNull);
      expect(find.text(l10n.reqRecordingTitle), findsNothing);
    });
  });

  group('QA-REQ-1 — an incomplete draft cannot be sent, and says so (AC2)', () {
    testWidgets('the reason names the earlier steps, not the instrument alone', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        wizard(
          step: RequestStep.review,
          // A document but no mode: naming any single earlier answer would be a false
          // explanation, because more than one can be outstanding.
          draft: const RequestDraft(
            documentId: 'doc-1',
            documentTitle: 'Deed of Sale',
            bookingDocumentIds: <String>['file-1'],
          ),
        ),
      );

      final QButton button = await buttonLabelled(tester, l10n.reqReviewSend);
      expect(button.onPressed, isNull);
      expect(button.disabledReason, l10n.reqReviewIncomplete);
    });

    testWidgets('a complete draft can be sent, with no reason shown', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await tester.pumpWidget(
        wizard(
          step: RequestStep.review,
          draft: const RequestDraft(
            documentId: 'doc-1',
            documentTitle: 'Deed of Sale',
            mode: SessionMode.remote,
            clientRecordingRequested: false,
            bookingDocumentIds: <String>['file-1'],
          ),
        ),
      );

      final QButton button = await buttonLabelled(tester, l10n.reqReviewSend);
      expect(button.onPressed, isNotNull);
      expect(button.disabledReason, isNull);
    });
  });

  /// The evidence pack for this ticket's fix, at the three OS font scales AC-A-01 requires.
  /// The document step had no capture at all before — only the act and review steps did —
  /// which is why a reason that read as an introduction survived every snapshot review.
  group('QA-REQ-1 — the blocked document step, at every scale', () {
    testWidgets('100 / 150 / 200 %', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'req-1/document-blocked',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => RequestWizardScreen(
          step: RequestStep.document,
          draft: const RequestDraft(),
          onBack: () {},
          onDraftChanged: (RequestDraft _) {},
          onAdvance: () {},
          onAddDocument: () {},
        ),
      );
    });

    testWidgets('and the online session asking about recording (NPR-1)', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'req-1/mode-needs-recording-answer',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => RequestWizardScreen(
          step: RequestStep.mode,
          draft: const RequestDraft(
            documentId: 'doc-1',
            documentTitle: 'Deed of Sale',
            bookingDocumentIds: <String>['file-1'],
            mode: SessionMode.remote,
          ),
          onBack: () {},
          onDraftChanged: (RequestDraft _) {},
          onAdvance: () {},
          onAddDocument: () {},
        ),
      );
    });
  });
}
