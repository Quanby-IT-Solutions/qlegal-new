import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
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
    purpose: AppointmentPurpose.notarization,
    documents: <RequestDocument>[
      RequestDocument(
        // FLOW-5: a notarization document says why.
        purpose: 'Bank requirement',
        fileObjectIds: <String>['doc-1'],
        title: 'Deed of Sale.pdf',
      ),
    ],
    documentType: 'Deed of Sale',
    mode: SessionMode.remote,
    // A remote session is a video meeting, and the mode step is not finished until the
    // recording preference has been answered — `resolveClientRecordingRequested` on the
    // shared contract needs a value, not a default.
    clientRecordingRequested: false,
    notaryId: 'n-1',
    notaryName: 'Atty. Maria Santos',
    scheduledAt: DateTime.utc(2026, 9, 1, 6),
    signers: const <AdditionalSigner>[
      AdditionalSigner(name: 'Juan Cruz', email: 'juan@example.com'),
    ],
  );

  /// [filled] with the recording preference unanswered — the one thing the client still
  /// has to decide. Built rather than derived: `copyWith` cannot clear a field.
  final RequestDraft modeUnanswered = RequestDraft(
    purpose: AppointmentPurpose.notarization,
    documents: <RequestDocument>[
      RequestDocument(
        // FLOW-5: a notarization document says why.
        purpose: 'Bank requirement',
        fileObjectIds: <String>['doc-1'],
        title: 'Deed of Sale.pdf',
      ),
    ],
    documentType: 'Deed of Sale',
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
      //
      // `purpose` joined them (NPR-2): notarisation or consultation decides whether the
      // document step may be skipped and which modes the one after it offers, so it is a
      // question the wizard has to ask first rather than a field on another step.
      const AppointmentPurpose notarization = AppointmentPurpose.notarization;
      expect(RequestStep.totalFor(notarization), 4);
      expect(RequestStep.purpose.positionIn(notarization), 1);
      expect(RequestStep.review.positionIn(notarization), 4);
      expect(
        RequestStep.sequenceFor(notarization).map((RequestStep s) => s.name),
        <String>['purpose', 'document', 'mode', 'review'],
        reason:
            'a client is never asked to choose a notary — nor the notarial act, which '
            'the ENP sets on the create contract when they send the quote',
      );
      expect(RequestStep.purpose.previousIn(notarization), isNull);
      expect(RequestStep.review.nextIn(notarization), isNull);
      // CON-22: a consultation asks who and when, and has no mode step.
      expect(
        RequestStep.sequenceFor(
          AppointmentPurpose.consultation,
        ).map((RequestStep s) => s.name),
        <String>['purpose', 'lawyer', 'time', 'document', 'review'],
      );
    });

    testWidgets('the indicator is FND-1\'s, and says where the user is', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wizard(step: RequestStep.mode));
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
      // Mode is the third of four now that the purpose is asked first (NPR-2).
      expect(dots.currentStep, 3);
      expect(dots.totalSteps, 4);
    });

    testWidgets('every step reports itself to the funnel', (
      WidgetTester tester,
    ) async {
      // Each purpose's own steps (CON-22), with a draft of that purpose.
      for (final AppointmentPurpose purpose in AppointmentPurpose.values) {
        for (final RequestStep step in RequestStep.sequenceFor(purpose)) {
          sink.clear();
          // A fresh mount per step: the same step appears under both purposes.
          await tester.pumpWidget(const SizedBox());
          await tester.pumpWidget(
            wizard(step: step, draft: filled.withPurpose(purpose)),
          );
          await tester.pump();
          expect(
            sink.payloads.firstWhere(
              (Map<String, Object> p) => p['event'] == 'step_viewed',
            ),
            containsPair('step', step.name),
            reason: '${purpose.name} ${step.name}',
          );
        }
      }
    });
  });

  // REQ1-T02 asked that every notarial act carry a plain-language explanation. The
  // wizard no longer asks for the act at all — `documents[].documentType` is the ENP's to
  // set when they send the quote, because a client picking one was choosing a legal
  // characterisation they are not qualified to make. The group went with the step.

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
      // No act row: the instrument is the ENP's to set at quote time.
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
          // Incomplete: the session mode is unanswered, which is the one thing the
          // client still has to decide before a notary can be asked for anything.
          draft: modeUnanswered,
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
      // A one-document draft as a build before MUL-3 wrote it, restored as one document.
      final RequestDraft
      partial = RequestDraft.fromDraftValues(<String, String>{
        'draft':
            '{"documentId":"d1","documentTitle":"Deed","bookingDocumentIds":["d1"],"mode":"teleport"}',
      });
      expect(partial.documentTitle, 'Deed');
      expect(partial.bookingDocumentIds, <String>['d1']);
      expect(
        partial.mode,
        isNull,
        reason: 'the unknown value is dropped, the known ones survive',
      );
    });

    test('a resumed wizard opens at the first thing still missing', () {
      // A draft that has answered nothing opens on the question asked first (NPR-2).
      expect(const RequestDraft().firstIncomplete, RequestStep.purpose);
      expect(
        const RequestDraft(
          purpose: AppointmentPurpose.notarization,
        ).firstIncomplete,
        RequestStep.document,
      );
      expect(
        const RequestDraft(
          purpose: AppointmentPurpose.notarization,
          documents: <RequestDocument>[
            RequestDocument(
              fileObjectIds: <String>['d'],
              title: '',
              purpose: 'Bank requirement',
            ),
          ],
        ).firstIncomplete,
        RequestStep.mode,
        reason:
            'a file is the whole of the first step now — `documentType` is the ENP\'s to '
            'set when they send the quote, so the client is no longer asked for it',
      );
      expect(filled.firstIncomplete, RequestStep.review);
      expect(filled.isReadyForReview, isTrue);
    });

    test('a file and its purpose finish the document step', () {
      // **The instrument is no longer asked of the client.** This test used to assert the
      // opposite: `documents[].documentType` was required at submit, so a file alone was
      // half an answer. The ENP sets it when they send the quote — a client naming the
      // instrument was making a legal characterisation they are not qualified to make —
      // so the file is the whole of the step, and nothing is deferred to submit.
      //
      // FLOW-5 adds the purpose of notarization, which web requires per document and the
      // register records: a file without one is not yet the whole step.
      const RequestDraft fileOnly = RequestDraft(
        purpose: AppointmentPurpose.notarization,
        documents: <RequestDocument>[
          RequestDocument(fileObjectIds: <String>['file_1'], title: ''),
        ],
      );
      // VD-29 v6: the purpose is optional, so the file alone finishes the step.
      expect(fileOnly.isComplete(RequestStep.document), isTrue);
      expect(
        fileOnly
            .copyWith(
              documents: <RequestDocument>[
                fileOnly.documents.single.withPurpose('Bank requirement'),
              ],
            )
            .isComplete(RequestStep.document),
        isTrue,
      );
      expect(
        const RequestDraft(
          purpose: AppointmentPurpose.notarization,
        ).isComplete(RequestStep.document),
        isFalse,
        reason: 'no file is still no answer',
      );
    });

    testWidgets('Back is offered at every step', (WidgetTester tester) async {
      for (final AppointmentPurpose purpose in AppointmentPurpose.values) {
        for (final RequestStep step in RequestStep.sequenceFor(purpose)) {
          int backs = 0;
          await tester.pumpWidget(const SizedBox());
          await tester.pumpWidget(
            wizard(
              step: step,
              draft: filled.withPurpose(purpose),
              onBack: () => backs++,
            ),
          );
          await tester.pump();
          // The header carries the control as a glyph now, as the onboarding steps do;
          // its name is what a screen reader hears rather than what is drawn.
          await tester.tap(find.bySemanticsLabel('Back'));
          await tester.pumpAndSettle();
          expect(backs, 1, reason: '${purpose.name} ${step.name}');
        }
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

    testWidgets('an unanswered session mode cannot be sent', (
      WidgetTester tester,
    ) async {
      // **This used to be about the instrument.** Send was gated on `documentType`, and
      // the disabled reason pointed at the act step. Neither exists now: the ENP sets the
      // instrument when it sends the quote. What the client must still answer is the
      // session mode — so that is what the gate is on, and what it names.
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      bool confirmed = false;
      await tester.pumpWidget(
        wizard(
          step: RequestStep.review,
          draft: modeUnanswered,
          onConfirm: () => confirmed = true,
        ),
      );
      await tester.pump();
      final QButton send = tester.widget<QButton>(
        find.widgetWithText(QButton, l10n.reqReviewSend),
      );
      expect(send.onPressed, isNull);
      expect(send.disabledReason, isNotNull);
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
          step: RequestStep.mode,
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
          step: RequestStep.mode,
          draft: const RequestDraft(),
          onBack: () {},
          onDraftChanged: (RequestDraft _) {},
          onAdvance: () {},
        ),
      );
    });
  });
}
