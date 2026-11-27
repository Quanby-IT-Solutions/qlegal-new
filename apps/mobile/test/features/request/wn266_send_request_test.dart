import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// `WN-266` — the request could not be sent.
///
/// **Two dead-ends, both of them silent.** `isComplete(RequestStep.mode)` refuses a mode
/// that is not `principalSelectable`, and refuses a video mode whose recording preference
/// is still null. The mode step offered all three `SessionMode.values` and asked the
/// recording question nowhere — so of the three options on screen, two produced a draft
/// that could never satisfy the review step, and Send request stayed disabled for good.
/// The only message on the screen was `reqInstrumentIntro`, the copy for a step this
/// wizard does not have, which pointed away from the cause.
///
/// The domain is not at fault and is not changed here: the comment on `principalSelectable`
/// names this exact loop as the thing that "made Hybrid selectable on mobile while web hid
/// it", and the recording field's three states are what keep a draft restored from an older
/// build out of the review step.
void main() {
  Widget wizard({
    required RequestStep step,
    required RequestDraft draft,
    void Function(RequestDraft draft)? onDraftChanged,
    VoidCallback? onAdvance,
    VoidCallback? onConfirm,
    ({String title, String body})? failure,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: RequestWizardScreen(
      step: step,
      draft: draft,
      onBack: () {},
      onDraftChanged: onDraftChanged ?? (RequestDraft _) {},
      onAdvance: onAdvance ?? () {},
      onConfirm: onConfirm,
      submissionFailure: failure,
      onEditStep: (RequestStep _) {},
    ),
  );

  const RequestDraft uploaded = RequestDraft(
    purpose: AppointmentPurpose.notarization,
    documents: <RequestDocument>[
      RequestDocument(
        // FLOW-5: a notarization document says why.
        purpose: 'Bank requirement',
        fileObjectIds: <String>['f1'],
        title: 'Affidavit of Loss',
      ),
    ],
  );

  group('WN-266 — the mode step offers only what can be sent', () {
    testWidgets('Either is not offered, because a hybrid draft cannot be sent', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wizard(step: RequestStep.mode, draft: uploaded));
      await tester.pumpAndSettle();

      expect(
        find.byKey(const Key('request-mode-option-remote')),
        findsOneWidget,
      );
      expect(
        find.byKey(const Key('request-mode-option-inPerson')),
        findsOneWidget,
      );
      expect(
        find.byKey(const Key('request-mode-option-hybrid')),
        findsNothing,
        reason:
            'isComplete refuses it, so offering it hands the client an unsendable request',
      );
    });
  });

  group('WN-266 — the recording question is asked, so it can be answered', () {
    testWidgets('it appears for a video mode and not for an in-person one', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wizard(
          step: RequestStep.mode,
          draft: uploaded.copyWith(mode: SessionMode.remote),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('request-mode-recording')), findsOneWidget);

      await tester.pumpWidget(
        wizard(
          step: RequestStep.mode,
          draft: uploaded.copyWith(mode: SessionMode.inPerson),
        ),
      );
      await tester.pumpAndSettle();
      expect(
        find.byKey(const Key('request-mode-recording')),
        findsNothing,
        reason: 'there is no video meeting to record — web hides it too',
      );
    });

    testWidgets('ticking it records the answer', (WidgetTester tester) async {
      RequestDraft? recorded;
      await tester.pumpWidget(
        wizard(
          step: RequestStep.mode,
          draft: uploaded.copyWith(mode: SessionMode.remote),
          onDraftChanged: (RequestDraft next) => recorded = next,
        ),
      );
      await tester.pumpAndSettle();

      // Scrolled to first: the choice rows have room inside them now (`NPH-OB-2` AC4), and
      // on the test's 800x600 surface the checkbox sits below the fold.
      await tester.ensureVisible(
        find.byKey(const Key('request-mode-recording')),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('request-mode-recording')));
      await tester.pumpAndSettle();

      expect(recorded?.clientRecordingRequested, isTrue);
    });

    testWidgets('and continuing without touching it records a decline', (
      WidgetTester tester,
    ) async {
      // **The fix for the dead-end.** Left alone, the preference stayed null and the
      // review step refused for ever. A client who has been shown the box and moved past
      // it has declined, which is an answer — and the same `false` web's checkbox starts
      // at and sends. Recorded on Continue rather than on selection, so "not asked" and
      // "no" stay distinguishable.
      RequestDraft? recorded;
      bool advanced = false;
      await tester.pumpWidget(
        wizard(
          step: RequestStep.mode,
          draft: uploaded.copyWith(mode: SessionMode.remote),
          onDraftChanged: (RequestDraft next) => recorded = next,
          onAdvance: () => advanced = true,
        ),
      );
      await tester.pumpAndSettle();

      final Finder continueAction = find.byKey(
        const Key('request-mode-continue'),
      );
      await tester.ensureVisible(continueAction);
      await tester.pumpAndSettle();
      await tester.tap(continueAction);
      await tester.pumpAndSettle();

      expect(recorded?.clientRecordingRequested, isFalse);
      expect(advanced, isTrue);
      expect(
        recorded?.isReadyForReview,
        isTrue,
        reason: 'which is the whole point: Send request becomes pressable',
      );
    });
  });

  group('WN-266 — the review step says why, and says when it failed', () {
    testWidgets('an online request can be sent once the mode step is done', (
      WidgetTester tester,
    ) async {
      bool sent = false;
      await tester.pumpWidget(
        wizard(
          step: RequestStep.review,
          draft: uploaded.copyWith(
            mode: SessionMode.remote,
            clientRecordingRequested: false,
          ),
          onConfirm: () => sent = true,
        ),
      );
      await tester.pumpAndSettle();

      final Finder send = find.byKey(const Key('request-review-action'));
      await tester.ensureVisible(send);
      await tester.pumpAndSettle();
      await tester.tap(send);
      await tester.pumpAndSettle();

      expect(sent, isTrue);
    });

    testWidgets('an unfinished draft names the step that is unfinished', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

      await tester.pumpWidget(
        wizard(step: RequestStep.review, draft: uploaded, onConfirm: () {}),
      );
      await tester.pumpAndSettle();

      final QButton send = tester.widget<QButton>(
        find.byKey(const Key('request-review-action')),
      );
      expect(send.onPressed, isNull);
      expect(
        send.disabledReason,
        l10n.reqReviewIncomplete(RequestStep.mode.labelOf(l10n)),
      );
      expect(
        send.disabledReason,
        isNot(l10n.reqInstrumentIntro),
        reason:
            'that is the document step\'s copy, about a question nobody asks',
      );
    });

    testWidgets('a refused submission is said out loud', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wizard(
          step: RequestStep.review,
          draft: uploaded.copyWith(
            mode: SessionMode.remote,
            clientRecordingRequested: false,
          ),
          onConfirm: () {},
          failure: (title: 'We can\'t reach our service', body: 'Try again.'),
        ),
      );
      await tester.pumpAndSettle();

      expect(
        find.byKey(const Key('request-review-failure')),
        findsOneWidget,
        reason: 'it used to return the user to this screen with nothing said',
      );
      final QButton send = tester.widget<QButton>(
        find.byKey(const Key('request-review-action')),
      );
      expect(send.onPressed, isNotNull, reason: 'it can be tried again');
    });
  });
}
