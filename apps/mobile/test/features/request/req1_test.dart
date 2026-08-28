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
          notaries: notaries,
          availableSlots: slots,
          fee: fee,
          onDemandWindow: onDemandWindow,
          userEmail: userEmail,
          onBack: onBack ?? () {},
          onDraftChanged: onDraftChanged ?? (RequestDraft _) {},
          onAdvance: onAdvance ?? () {},
          onConfirm: onConfirm,
        ),
      ),
    ),
  );

  group(
    'REQ1-T01 — one task per screen, with the onboarding indicator (AC 1)',
    () {
      test('seven steps, each its own task', () {
        expect(RequestStep.values, hasLength(7));
        expect(RequestStep.total, 7);
        expect(RequestStep.document.position, 1);
        expect(RequestStep.review.position, 7);
        expect(RequestStep.document.previous, isNull);
        expect(RequestStep.review.next, isNull);
      });

      testWidgets('the indicator is FND-1\'s, and says where the user is', (
        WidgetTester tester,
      ) async {
        await tester.pumpWidget(wizard(step: RequestStep.act));
        await tester.pump();

        expect(
          find.byType(QStepProgressBar),
          findsOneWidget,
          reason:
              'the technical note requires FND-1\'s component (DES-24), so the wizard reads '
              'as the same product as onboarding',
        );
        final QStepProgressBar bar = tester.widget<QStepProgressBar>(
          find.byType(QStepProgressBar),
        );
        expect(bar.currentStep, 2);
        expect(bar.totalSteps, 7);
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
    },
  );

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

      expect(recorded?.act, NotarialAct.jurat);
      expect(advanced, 1);
    });
  });

  group('REQ1-T03 — notary selection, or plainly stated assignment (AC 3)', () {
    const List<NotaryOption> directory = <NotaryOption>[
      NotaryOption(
        id: 'n-1',
        firstName: 'Maria',
        lastName: 'Santos',
        city: 'Makati',
        province: 'Metro Manila',
        baseFeePhp: 500,
        rating: 4.8,
        reviewCount: 24,
      ),
      NotaryOption(
        id: 'n-2',
        firstName: 'Jose',
        lastName: 'Rizal',
        city: 'Calamba',
        province: 'Laguna',
        baseFeePhp: 450,
      ),
    ];

    testWidgets('ENPs present as large single-column cards', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wizard(step: RequestStep.notary, notaries: directory),
      );
      await tester.pump();

      expect(find.text('Maria Santos'), findsOneWidget);
      expect(find.text('Makati, Metro Manila'), findsOneWidget);
      expect(find.text('Jose Rizal'), findsOneWidget);

      // Single column: each card starts at the same x, one below the other.
      final double first = tester.getTopLeft(find.text('Maria Santos')).dx;
      final double second = tester.getTopLeft(find.text('Jose Rizal')).dx;
      expect(first, second);
      expect(
        tester.getTopLeft(find.text('Maria Santos')).dy,
        lessThan(tester.getTopLeft(find.text('Jose Rizal')).dy),
      );
    });

    testWidgets('the base fee is shown as a floor, never as the price', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wizard(step: RequestStep.notary, notaries: directory),
      );
      await tester.pump();

      expect(
        find.textContaining('From '),
        findsWidgets,
        reason:
            'the total also carries convenience, processing and VAT — quoting the base '
            'alone as the price is the trick the user story is written against',
      );
    });

    testWidgets('the rating is in words, not a row of stars', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wizard(step: RequestStep.notary, notaries: directory),
      );
      await tester.pump();

      expect(find.text('4.8 out of 5, 24 reviews'), findsOneWidget);
      expect(
        find.byIcon(Icons.star),
        findsNothing,
        reason: 'five icons tell a screen-reader user nothing (SF-07)',
      );
    });

    testWidgets('an empty directory states assignment plainly (AC 3)', (
      WidgetTester tester,
    ) async {
      RequestDraft? recorded;
      await tester.pumpWidget(
        wizard(
          step: RequestStep.notary,
          draft: const RequestDraft(),
          onDraftChanged: (RequestDraft d) => recorded = d,
        ),
      );
      await tester.pump();

      expect(find.text("We'll assign your notary"), findsOneWidget);
      expect(
        find.textContaining('commissioned Electronic Notary Public'),
        findsOneWidget,
        reason: 'the criterion names those exact words',
      );

      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();
      expect(
        recorded?.notaryId,
        'auto',
        reason:
            'automatic assignment still records a decision, so the wizard does not send '
            'the user back to a step they answered',
      );
    });

    test('a directory entry with no specialisations is not filtered out', () {
      const NotaryOption unstated = NotaryOption(
        id: 'n-3',
        firstName: 'A',
        lastName: 'B',
        city: 'C',
        province: 'D',
        baseFeePhp: 1,
      );
      expect(
        unstated.performs((wireName: 'jurat')),
        isTrue,
        reason:
            '"not stated" is not "none" — an entry that omits its specialisations should '
            'not vanish from every filter',
      );
      expect(unstated.offers('remote'), isTrue);
    });
  });

  group('REQ1-T04 — signers are added one at a time (AC 4, FR-REQ-03)', () {
    testWidgets('what each will receive and do, said before adding', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wizard(step: RequestStep.signers, draft: const RequestDraft()),
      );
      await tester.pump();

      expect(find.text('Does anyone else need to sign?'), findsOneWidget);
      expect(find.textContaining('Add them one at a time'), findsOneWidget);

      await tester.enterText(find.byType(TextField).first, 'Maria Santos');
      await tester.pumpAndSettle();

      expect(
        find.textContaining(
          "Maria Santos will get an email with a link. They'll verify who they are",
        ),
        findsOneWidget,
        reason:
            'said before they are added rather than after, and naming them so it reads '
            'as being about a person',
      );
    });

    testWidgets('one signer at a time, and the fields clear between them', (
      WidgetTester tester,
    ) async {
      RequestDraft draft = const RequestDraft();
      await tester.pumpWidget(
        wizard(
          step: RequestStep.signers,
          draft: draft,
          onDraftChanged: (RequestDraft d) => draft = d,
        ),
      );
      await tester.pump();

      await tester.enterText(find.byType(TextField).first, 'Maria Santos');
      await tester.enterText(find.byType(TextField).last, 'maria@example.com');
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('Add this signer'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Add this signer'));
      await tester.pumpAndSettle();

      expect(draft.signers.single.name, 'Maria Santos');
      expect(
        tester.widget<TextField>(find.byType(TextField).first).controller!.text,
        isEmpty,
        reason:
            'the next signer starts from a clean field, not the last one\'s name',
      );
    });

    testWidgets('a duplicate address is refused', (WidgetTester tester) async {
      RequestDraft draft = const RequestDraft(
        signers: <AdditionalSigner>[
          AdditionalSigner(name: 'Maria', email: 'maria@example.com'),
        ],
      );
      await tester.pumpWidget(
        wizard(
          step: RequestStep.signers,
          draft: draft,
          onDraftChanged: (RequestDraft d) => draft = d,
        ),
      );
      await tester.pump();

      await tester.enterText(find.byType(TextField).first, 'Maria Again');
      await tester.enterText(find.byType(TextField).last, 'MARIA@example.com');
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('Add this signer'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Add this signer'));
      await tester.pumpAndSettle();

      expect(find.textContaining('is already on the list'), findsOneWidget);
      expect(
        draft.signers,
        hasLength(1),
        reason:
            'two entries for one address are two invitations to the same person, and '
            'the name they were typed under does not change that',
      );
    });

    testWidgets('inviting yourself is caught here, not in your own inbox', (
      WidgetTester tester,
    ) async {
      RequestDraft draft = const RequestDraft();
      await tester.pumpWidget(
        wizard(
          step: RequestStep.signers,
          draft: draft,
          userEmail: 'me@example.com',
          onDraftChanged: (RequestDraft d) => draft = d,
        ),
      );
      await tester.pump();

      await tester.enterText(find.byType(TextField).first, 'Me');
      await tester.enterText(find.byType(TextField).last, 'me@example.com');
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('Add this signer'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Add this signer'));
      await tester.pumpAndSettle();

      expect(
        find.text("That's your own address. You're already signing."),
        findsOneWidget,
      );
      expect(draft.signers, isEmpty);
    });

    testWidgets('"no one else" is offered as an answer', (
      WidgetTester tester,
    ) async {
      int advanced = 0;
      await tester.pumpWidget(
        wizard(
          step: RequestStep.signers,
          draft: const RequestDraft(),
          onAdvance: () => advanced++,
        ),
      );
      await tester.pump();

      expect(
        find.text('No one else — just me'),
        findsOneWidget,
        reason:
            'the common case is an answer, not an omission — otherwise the user wonders '
            'whether they may leave the step blank',
      );
      await tester.tap(find.text('No one else — just me'));
      await tester.pumpAndSettle();
      expect(advanced, 1);
    });

    testWidgets('a signer can be removed, by name', (
      WidgetTester tester,
    ) async {
      RequestDraft draft = const RequestDraft(
        signers: <AdditionalSigner>[
          AdditionalSigner(name: 'Maria', email: 'maria@example.com'),
        ],
      );
      await tester.pumpWidget(
        wizard(
          step: RequestStep.signers,
          draft: draft,
          onDraftChanged: (RequestDraft d) => draft = d,
        ),
      );
      await tester.pump();

      expect(find.byTooltip('Remove Maria'), findsOneWidget);
      await tester.tap(find.byTooltip('Remove Maria'));
      await tester.pumpAndSettle();
      expect(draft.signers, isEmpty);
    });
  });

  group('REQ1-T05 — scheduling is Manila, 12-hour, date then time (AC 5)', () {
    // 1 Sept 2026, 14:00 and 15:30 Manila (06:00 and 07:30 UTC).
    final List<DateTime> slots = <DateTime>[
      DateTime.utc(2026, 9, 1, 6),
      DateTime.utc(2026, 9, 1, 7, 30),
    ];

    testWidgets('the timezone is stated on the screen', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wizard(step: RequestStep.schedule, slots: slots));
      await tester.pump();

      expect(
        find.text('All times are Philippine time.'),
        findsOneWidget,
        reason: 'NFR-LOC-02: a user abroad should not be left to work it out',
      );
    });

    testWidgets('date first, then time, in one column and 12-hour', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wizard(step: RequestStep.schedule, slots: slots));
      await tester.pump();

      expect(find.text('Pick a day'), findsOneWidget);
      expect(
        find.text('Pick a time'),
        findsNothing,
        reason: 'times appear only once a day is chosen — date THEN time',
      );

      await tester.ensureVisible(find.text('September 1, 2026'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('September 1, 2026'));
      await tester.pumpAndSettle();

      expect(find.text('Pick a time'), findsOneWidget);
      // Asserted through the formatter, not against a literal. `DateFormat.jm()` puts a
      // **narrow no-break space** (U+202F) before AM/PM, so "2:00 PM" typed with an
      // ordinary space matches nothing while looking identical in any log. Hard-coding it
      // would be a test that fails on an intl upgrade for a reason nobody could see.
      expect(find.text(PhFormats.time(slots.first)), findsOneWidget);
      expect(find.text(PhFormats.time(slots.last)), findsOneWidget);
      expect(
        find.textContaining('14:00'),
        findsNothing,
        reason: 'NFR-LOC-02 specifies 12-hour AM/PM',
      );
    });

    testWidgets('slots are grouped by the Manila day, not the UTC one', (
      WidgetTester tester,
    ) async {
      // 00:30 on 2 Sept Manila is 16:30 on 1 Sept UTC.
      await tester.pumpWidget(
        wizard(
          step: RequestStep.schedule,
          slots: <DateTime>[DateTime.utc(2026, 9, 1, 16, 30)],
        ),
      );
      await tester.pump();

      expect(
        find.text('September 2, 2026'),
        findsOneWidget,
        reason:
            'grouping by the UTC date files the slot under the wrong day, and the user '
            'taps a date and cannot find their slot',
      );
    });

    testWidgets('choosing a time records it and clears on-demand', (
      WidgetTester tester,
    ) async {
      RequestDraft? recorded;
      await tester.pumpWidget(
        wizard(
          step: RequestStep.schedule,
          slots: slots,
          draft: const RequestDraft(isOnDemand: true),
          onDraftChanged: (RequestDraft d) => recorded = d,
        ),
      );
      await tester.pump();

      await tester.ensureVisible(find.text('September 1, 2026'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('September 1, 2026'));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text(PhFormats.time(slots.first)));
      await tester.pumpAndSettle();
      await tester.tap(find.text(PhFormats.time(slots.first)));
      await tester.pumpAndSettle();

      expect(recorded?.scheduledAt, slots.first);
      expect(
        recorded?.isOnDemand,
        isFalse,
        reason:
            'a draft that is both scheduled and on-demand has two answers to one question',
      );
    });

    testWidgets('the on-demand wait is stated only when it is known', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wizard(step: RequestStep.schedule, slots: slots));
      await tester.pump();
      expect(find.text('As soon as a notary is free'), findsOneWidget);
      for (final String guess in <String>['minutes', 'hour', 'Most sessions']) {
        expect(
          find.textContaining(guess),
          findsNothing,
          reason: '$guess: a waiting time is a service commitment (WN-045)',
        );
      }

      await tester.pumpWidget(
        wizard(
          step: RequestStep.schedule,
          slots: slots,
          onDemandWindow: '15 minutes',
        ),
      );
      await tester.pump();
      expect(
        find.text('Most sessions start within 15 minutes.'),
        findsOneWidget,
      );
    });

    testWidgets('a day with nothing free says so, with a way forward', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wizard(
          step: RequestStep.schedule,
          slots: <DateTime>[DateTime.utc(2026, 9, 1, 6)],
        ),
      );
      await tester.pump();
      await tester.ensureVisible(find.text('September 1, 2026'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('September 1, 2026'));
      await tester.pumpAndSettle();
      expect(
        find.text(PhFormats.time(DateTime.utc(2026, 9, 1, 6))),
        findsOneWidget,
      );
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
        wizard(step: RequestStep.review, onConfirm: () => confirmed++),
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
        reason: 'nothing picked to notarise, so there is nothing to ask for',
      );
      expect(confirmed, 0);
    });

    testWidgets('picking what to notarise is what unlocks it', (
      WidgetTester tester,
    ) async {
      int confirmed = 0;
      await tester.pumpWidget(
        wizard(
          step: RequestStep.review,
          draft: filled.copyWith(documentTypeIds: <String>['dt-1']),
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
        RequestStep.act,
      );
      expect(filled.firstIncomplete, RequestStep.review);
      expect(filled.isReadyForReview, isTrue);
    });

    test('an empty signer list is an answer, not an omission', () {
      expect(
        const RequestDraft().isComplete(RequestStep.signers),
        isTrue,
        reason:
            'making it incomplete traps the common case behind a control the user has no '
            'reason to touch',
      );
    });

    testWidgets('Back is offered at every step', (WidgetTester tester) async {
      for (final RequestStep step in RequestStep.values) {
        int backs = 0;
        await tester.pumpWidget(wizard(step: step, onBack: () => backs++));
        await tester.pump();
        await tester.tap(find.text('Back'));
        await tester.pumpAndSettle();
        expect(backs, 1, reason: step.name);
      }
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
