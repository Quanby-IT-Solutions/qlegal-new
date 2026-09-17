import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// REQ-1 — FR-REQ-01..05, SF-12, SF-20, SF-21, SF-25, NFR-LOC-02.
void main() {
  late RecordingAnalyticsSink sink;
  late AnalyticsService analytics;

  setUp(() {
    sink = RecordingAnalyticsSink();
    analytics = AnalyticsService(
      sink: sink,
      consent: AnalyticsConsent.unknown,
      releaseTag: const ReleaseTag(
        version: '1.0.0',
        build: '1',
        environment: 'test',
      ),
    );
  });

  final RequestDraft filled = RequestDraft(
    documentId: 'doc-1',
    documentTitle: 'Deed of Sale.pdf',
    documentType: 'Deed of Sale',
    act: NotarialAct.acknowledgment,
    mode: SessionMode.remote,
    notaryId: 'n-1',
    notaryName: 'Atty. Maria Santos',
    scheduledAt: DateTime.utc(2026, 9, 1, 6),
    signers: const <AdditionalSigner>[
      AdditionalSigner(name: 'Juan Cruz', email: 'juan@example.com'),
    ],
  );

  Widget wizard({
    required RequestStep step,
    RequestDraft? draft,
    List<NotaryOption> notaries = const <NotaryOption>[],
    List<DateTime> slots = const <DateTime>[],
    FeeBreakdown? fee,
    String? onDemandWindow,
    String? userEmail,
    void Function(RequestDraft)? onDraftChanged,
    VoidCallback? onAdvance,
    VoidCallback? onBack,
    VoidCallback? onConfirm,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: analytics,
      child: Scaffold(
        // Keyed by step, so pumping a different step is a fresh mount rather than an
        // update of the same element — which is what makes `QAnalyticsStep` report.
        key: ValueKey<RequestStep>(step),
        body: RequestWizardScreen(
          step: step,
          draft: draft ?? filled,
          fee: fee,
          onBack: onBack ?? () {},
          onDraftChanged: onDraftChanged ?? (RequestDraft _) {},
          onAdvance: onAdvance ?? () {},
          onConfirm: onConfirm,
        ),
      ),
    ),
  );

  group('REQ1-T01 — one task per screen, with the onboarding indicator (AC 1)', () {
    test('four steps, each its own task', () {
      // **Four, not seven** (`WN-174`). `notary`, `signers` and `schedule` belonged to a
      // flow the backend does not implement: documents go to an open pool and the ENP
      // that claims them sets services and times at quote time. The create contract
      // carries no signers field at all.
      expect(RequestStep.values, hasLength(4));
      expect(RequestStep.total, 4);
      expect(RequestStep.document.position, 1);
      expect(RequestStep.review.position, 4);
      expect(
        RequestStep.values.map((RequestStep s) => s.name),
        <String>['document', 'act', 'mode', 'review'],
        reason: 'a client is never asked to choose a notary',
      );
      expect(RequestStep.document.previous, isNull);
      expect(RequestStep.review.next, isNull);
    });

    testWidgets('the indicator is FND-1\'s, and says where the user is', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wizard(step: RequestStep.act));
      await tester.pump();

      expect(
        find.byType(QStepDots),
        findsOneWidget,
        reason:
            'the technical note requires FND-1\'s component (DES-24), so the wizard reads '
            'as the same product as onboarding — which is the discs the onboarding steps '
            'carry, not the bar this screen used to draw alone',
      );
      final QStepDots dots = tester.widget<QStepDots>(find.byType(QStepDots));
      expect(dots.currentStep, 2);
      expect(dots.totalSteps, 4);
    });

    testWidgets('every step reports itself to the funnel', (
      WidgetTester tester,
    ) async {
      for (final RequestStep step in RequestStep.values) {
        sink.clear();
        await tester.pumpWidget(wizard(step: step));
        await tester.pump();
        expect(
          sink.payloads.firstWhere(
            (Map<String, Object> p) => p['event'] == 'step_viewed',
          ),
          containsPair('step', step.name),
          reason: step.name,
        );
      }
    });
  });

  group('REQ1-T02 — acts are explained in everyday terms (AC 2, FR-REQ-02)', () {
    test('five acts, from the backend\'s own notarial-act enum', () {
      expect(NotarialAct.values, hasLength(5));
      expect(
        NotarialAct.fromWire('acknowledgment'),
        NotarialAct.acknowledgment,
      );
      expect(
        NotarialAct.fromWire('deed_of_sale'),
        isNull,
        reason:
            'ActTypeEnum mixes acts with document types — asking "which notarial act?" '
            'and offering "Deed of sale" is a question with no right answer (WN-045)',
      );
    });

    testWidgets('each act carries a one-line explanation', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wizard(step: RequestStep.act));
      await tester.pump();

      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      for (final NotarialAct act in NotarialAct.values) {
        expect(find.text(act.labelOf(l10n)), findsOneWidget, reason: act.name);
        expect(
          find.text(act.explanationOf(l10n)),
          findsOneWidget,
          reason: '${act.name}: the explanation is not optional',
        );
      }
    });

    testWidgets('the comparison helper is optional, and reversible', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wizard(step: RequestStep.act));
      await tester.pump();

      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      expect(
        find.textContaining(l10n.reqActJuratDifference),
        findsNothing,
        reason:
            'a mandatory explainer between the user and their choice is a step, not a '
            'help — the criterion says optional',
      );

      await tester.tap(find.text("What's the difference?"));
      await tester.pumpAndSettle();
      expect(find.textContaining(l10n.reqActJuratDifference), findsOneWidget);

      await tester.tap(find.text("What's the difference?"));
      await tester.pumpAndSettle();
      expect(find.textContaining(l10n.reqActJuratDifference), findsNothing);
    });

    testWidgets('choosing an act records it and moves on', (
      WidgetTester tester,
    ) async {
      RequestDraft? recorded;
      int advanced = 0;
      await tester.pumpWidget(
        wizard(
          step: RequestStep.act,
          draft: const RequestDraft(),
          onDraftChanged: (RequestDraft d) => recorded = d,
          onAdvance: () => advanced++,
        ),
      );
      await tester.pump();

      await tester.tap(find.text('Jurat'));
      await tester.pumpAndSettle();

      // **Recorded, not advanced.** The reference ticks the card and leaves Continue to
      // move on; advancing on the tap took the decision away from someone still reading
      // the third option.
      expect(recorded?.act, NotarialAct.jurat);
      expect(advanced, 0);

      // With something chosen, Continue is what moves on — and until then it is
      // unavailable rather than absent (SF-08).
      await tester.pumpWidget(
        wizard(
          step: RequestStep.act,
          draft: const RequestDraft(act: NotarialAct.jurat),
          onAdvance: () => advanced++,
        ),
      );
      await tester.pumpAndSettle();
      // Five acts above it, so it is reached rather than always on screen.
      await tester.ensureVisible(find.byKey(const Key('request-act-continue')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('request-act-continue')));
      await tester.pumpAndSettle();
      expect(advanced, 1);
    });
  });

  group('REQ1-T06 — review shows everything, and the full price (AC 6)', () {
    const FeeBreakdown quote = FeeBreakdown(
      notarialFeePhp: 500,
      convenienceFeePhp: 100,
      processingFeePhp: 15,
      vatPhp: 74,
      totalPhp: 689,
    );

    testWidgets('document, act, mode, notary, when, parties and total', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wizard(step: RequestStep.review, fee: quote, onConfirm: () {}),
      );
      await tester.pump();

      expect(find.text('Deed of Sale.pdf'), findsOneWidget);
      expect(find.text('Acknowledgment'), findsOneWidget);
      expect(find.text('Online'), findsOneWidget);
      expect(find.text('Atty. Maria Santos'), findsOneWidget);
      expect(find.textContaining('Juan Cruz'), findsOneWidget);
      expect(find.textContaining('₱689'), findsOneWidget);
      expect(
        find.text(
          'Everything is included. There is nothing to add at the end.',
        ),
        findsOneWidget,
        reason:
            'the user story is "nothing feels like a trick"; saying the total is final '
            'is what answers it',
      );
    });

    testWidgets('the itemisation appears only when it adds up', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wizard(step: RequestStep.review, fee: quote, onConfirm: () {}),
      );
      await tester.pump();
      expect(find.text('Notarial fee'), findsOneWidget);
      expect(find.text('VAT'), findsOneWidget);

      // A breakdown that does not sum to the total is hidden — an incomplete itemisation
      // invites the user to believe they have seen every charge.
      const FeeBreakdown inconsistent = FeeBreakdown(
        notarialFeePhp: 500,
        convenienceFeePhp: 0,
        processingFeePhp: 0,
        vatPhp: 0,
        totalPhp: 689,
      );
      expect(inconsistent.isConsistent, isFalse);
      await tester.pumpWidget(
        wizard(step: RequestStep.review, fee: inconsistent, onConfirm: () {}),
      );
      await tester.pump();
      expect(find.text('Notarial fee'), findsNothing);
      expect(
        find.textContaining('₱689'),
        findsOneWidget,
        reason: 'the total is still the server\'s number and is still shown',
      );
    });

    testWidgets('no price means no payment', (WidgetTester tester) async {
      // **The gate moved; it did not go away** (WIR-14, `WN-078`). A quote does not exist
      // until the notary sends one, which cannot happen before the appointment is created,
      // so gating *submission* on a price gated it on something that can never be true on
      // this screen. The absolute rule — no full breakdown, no payment — now sits on the
      // quote screen, which is the screen that actually precedes payment. Here the review
      // step still says the price is coming, and still refuses to submit until the user
      // has said what they want notarised.
      int confirmed = 0;
      await tester.pumpWidget(
        wizard(
          step: RequestStep.review,
          // Incomplete: no instrument, so there is nothing to ask a notary for.
          draft: filled.copyWith(documentType: ''),
          onConfirm: () => confirmed++,
        ),
      );
      await tester.pump();

      expect(
        find.text("We'll show the full price before you pay."),
        findsWidgets,
        reason: 'the promise is still made, and WIR-14 is what keeps it',
      );
      final FilledButton action = tester.widget<FilledButton>(
        find.byType(FilledButton).first,
      );
      expect(
        action.onPressed,
        isNull,
        reason: 'an incomplete draft has nothing to ask for',
      );
      expect(confirmed, 0);
    });

    testWidgets('saying what the document is unlocks it', (
      WidgetTester tester,
    ) async {
      // **The instrument, not the notary's price list** (`WN-174`). The gate used to be
      // `documentTypeIds`, which this flow no longer collects — leaving the button dead on
      // every request.
      int confirmed = 0;
      await tester.pumpWidget(
        wizard(
          step: RequestStep.review,
          draft: filled,
          onConfirm: () => confirmed++,
        ),
      );
      await tester.pump();

      await tester.tap(find.byType(FilledButton).first);
      await tester.pump();
      expect(
        confirmed,
        1,
        reason: 'the request is sent; payment is a later, separate screen',
      );
    });

    test('the total is the server\'s number, not the client\'s arithmetic', () {
      expect(quote.isConsistent, isTrue);
      expect(quote.totalPhp, 689);
      expect(
        FeeBreakdown.fromJson(<String, Object?>{'totalPhp': 100})!.totalPhp,
        100,
      );
      expect(FeeBreakdown.fromJson(<String, Object?>{}), isNull);
    });
  });

  group('REQ1-T07 — nothing is lost on Back (AC 7, SF-21, SF-25)', () {
    test('a draft round-trips through the FND-6 store format', () {
      final Map<String, String> values = filled.toDraftValues();
      final RequestDraft restored = RequestDraft.fromDraftValues(values);

      expect(restored.documentTitle, 'Deed of Sale.pdf');
      expect(restored.act, NotarialAct.acknowledgment);
      expect(restored.mode, SessionMode.remote);
      expect(restored.notaryName, 'Atty. Maria Santos');
      expect(restored.scheduledAt, filled.scheduledAt);
      expect(restored.signers.single.email, 'juan@example.com');
    });

    test('an unreadable draft loses nothing it could have kept', () {
      expect(
        RequestDraft.fromDraftValues(<String, String>{
          'draft': 'not json',
        }).documentId,
        isNull,
      );
      // A field this build does not understand must not cost the others.
      final RequestDraft
      partial = RequestDraft.fromDraftValues(<String, String>{
        'draft':
            '{"documentTitle":"Deed","act":"acknowledgment","mode":"teleport"}',
      });
      expect(partial.documentTitle, 'Deed');
      expect(partial.act, NotarialAct.acknowledgment);
      expect(
        partial.mode,
        isNull,
        reason: 'the unknown value is dropped, the known ones survive',
      );
    });

    test('a resumed wizard opens at the first thing still missing', () {
      expect(const RequestDraft().firstIncomplete, RequestStep.document);
      expect(
        const RequestDraft(documentId: 'd').firstIncomplete,
        RequestStep.document,
        reason: 'a file without an instrument has not finished the first step',
      );
      expect(
        const RequestDraft(
          documentId: 'd',
          documentType: 'Deed of Sale',
        ).firstIncomplete,
        RequestStep.act,
      );
      expect(filled.firstIncomplete, RequestStep.review);
      expect(filled.isReadyForReview, isTrue);
    });

    test('a document with no instrument is not ready to send', () {
      // `documents[].documentType` is required by the create contract, so a file alone is
      // half an answer — and being told so at submit, three steps later, is the trap
      // `WN-076` describes (`WN-174`).
      const RequestDraft fileOnly = RequestDraft(documentId: 'file_1');
      expect(fileOnly.isComplete(RequestStep.document), isFalse);
      expect(
        fileOnly
            .copyWith(documentType: 'Deed of Sale')
            .isComplete(RequestStep.document),
        isTrue,
      );
    });

    testWidgets('Back is offered at every step', (WidgetTester tester) async {
      for (final RequestStep step in RequestStep.values) {
        int backs = 0;
        await tester.pumpWidget(wizard(step: step, onBack: () => backs++));
        await tester.pump();
        // The header carries the control as a glyph now, as the onboarding steps do;
        // its name is what a screen reader hears rather than what is drawn.
        await tester.tap(find.bySemanticsLabel('Back'));
        await tester.pumpAndSettle();
        expect(backs, 1, reason: step.name);
      }
    });
  });

  group('REQ1-T09 — the send button is reachable (`WN-174`)', () {
    testWidgets('a complete draft can actually be sent', (
      WidgetTester tester,
    ) async {
      // **Twice now this button has been gated on something that can never be true.**
      // `WN-078` removed a price gate that could not be satisfied before an appointment
      // existed; this replaces a gate on `documentTypeIds`, the notary's priced catalogue,
      // which this flow stopped collecting when it stopped choosing a notary. Neither
      // failed loudly — the button simply did nothing.
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      bool confirmed = false;
      await tester.pumpWidget(
        wizard(
          step: RequestStep.review,
          draft: filled,
          onConfirm: () => confirmed = true,
        ),
      );
      await tester.pump();

      final Finder send = find.widgetWithText(QButton, l10n.reqReviewSend);
      expect(send, findsOneWidget);
      await tester.tap(send);
      await tester.pump();
      expect(
        confirmed,
        isTrue,
        reason:
            'a draft with a document, an instrument, an act and a mode is complete',
      );
    });

    testWidgets('a draft missing its instrument cannot be sent', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      bool confirmed = false;
      await tester.pumpWidget(
        wizard(
          step: RequestStep.review,
          draft: filled.copyWith(documentType: ''),
          onConfirm: () => confirmed = true,
        ),
      );
      await tester.pump();
      final QButton send = tester.widget<QButton>(
        find.widgetWithText(QButton, l10n.reqReviewSend),
      );
      expect(send.onPressed, isNull);
      expect(send.disabledReason, l10n.reqInstrumentIntro);
      expect(confirmed, isFalse);
    });
  });

  group('REQ1-T08 — every scale, and the pseudo-locale', () {
    testWidgets('the act step at 100 / 150 / 200 %', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'req-1/act',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => RequestWizardScreen(
          step: RequestStep.act,
          draft: const RequestDraft(),
          onBack: () {},
          onDraftChanged: (RequestDraft _) {},
          onAdvance: () {},
        ),
      );
    });

    testWidgets('the review step too', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'req-1/review',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => RequestWizardScreen(
          step: RequestStep.review,
          draft: filled,
          fee: const FeeBreakdown(
            notarialFeePhp: 500,
            convenienceFeePhp: 100,
            processingFeePhp: 15,
            vatPhp: 74,
            totalPhp: 689,
          ),
          onBack: () {},
          onDraftChanged: (RequestDraft _) {},
          onAdvance: () {},
          onConfirm: () {},
        ),
      );
    });

    testWidgets('and at +40% message length', (WidgetTester tester) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'req-1/act-pseudo',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => RequestWizardScreen(
          step: RequestStep.act,
          draft: const RequestDraft(),
          onBack: () {},
          onDraftChanged: (RequestDraft _) {},
          onAdvance: () {},
        ),
      );
    });
  });
}
