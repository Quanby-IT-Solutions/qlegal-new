import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/a11y/feedback_service.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/domain/liveness.dart';
import 'package:mobile/features/onboarding/presentation/screens/liveness_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';
import '../task2_geometry.dart';

/// ONB-9 — FR-ON-09, SF-18, SF-23, SF-31, SF-32, SF-35, Annex A screen 9.
void main() {
  late RecordingAnalyticsSink sink;
  late AnalyticsService analytics;
  late List<String> platformCalls;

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
    platformCalls = <String>[];
    TestWidgetsFlutterBinding.ensureInitialized();
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(SystemChannels.platform, (
          MethodCall call,
        ) async {
          platformCalls.add('${call.method}:${call.arguments}');
          return null;
        });
    addTearDown(
      () => TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(SystemChannels.platform, null),
    );
  });

  Widget screen({
    VoidCallback? onStart,
    VoidCallback? onAssist,
    LivenessStep? step,
    LivenessFailure? failure,
    bool haptics = true,
    bool sounds = true,
    Duration cue = const Duration(seconds: 3),
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: analytics,
      child: LivenessScreen(
        onStart: onStart ?? () {},
        onRequestAssistance: onAssist ?? () {},
        onBack: () {},
        feedback: FeedbackService(hapticEnabled: haptics, soundEnabled: sounds),
        currentStep: step,
        failure: failure,
        readinessCue: cue,
      ),
    ),
  );

  group('ONB9-T01 — the screen matches Annex A (AC 1)', () {
    testWidgets(
      'heading, intro, face circle and the annex\'s own instruction',
      (WidgetTester tester) async {
        await tester.pumpWidget(screen(step: LivenessStep.turnRight));
        await tester.pump();

        expect(find.text('Liveness check'), findsOneWidget);
        expect(find.text('Get ready to verify your face.'), findsOneWidget);
        expect(
          find.text(
            "We'll check that you're a real person to keep your documents and "
            'identity safe.',
          ),
          findsOneWidget,
        );

        // The briefing, read before the camera opens — and distinct from the
        // one-at-a-time instruction below, which is what SF-18 governs.
        for (final String prep in <String>[
          'Center your face',
          'Look at the camera',
          'Turn your head when prompted',
        ]) {
          expect(find.text(prep), findsOneWidget, reason: prep);
        }
        expect(
          find.text('Great! Now turn your head slightly to the right.'),
          findsOneWidget,
        );
      },
    );

    testWidgets('exactly one instruction is on screen (SF-18)', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen(step: LivenessStep.turnRight));
      await tester.pump();

      // The other two must not be visible. A list to remember while a camera watches you
      // is the thing SF-18 exists to prevent.
      expect(find.text('Look straight at the camera.'), findsNothing);
      expect(
        find.text('Nearly done. Now turn your head slightly to the left.'),
        findsNothing,
      );
    });

    testWidgets('the progress dots say what they mean (SF-30)', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await tester.pumpWidget(screen(step: LivenessStep.turnRight));
      await tester.pump();

      try {
        expect(find.bySemanticsLabel('Step 2 of 3'), findsOneWidget);
      } finally {
        handle.dispose();
      }
    });
  });

  group('ONB9-T02 — instructions arrive in more than one channel (SF-32)', () {
    testWidgets('each new instruction is announced and felt', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen(step: LivenessStep.centre));
      await tester.pump();

      expect(
        platformCalls.where((String c) => c.startsWith('HapticFeedback')),
        isNotEmpty,
        reason: 'someone looking at the camera is not looking at the screen',
      );
    });

    testWidgets('a user who turned feedback off is not buzzed anyway', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        screen(step: LivenessStep.centre, haptics: false, sounds: false),
      );
      await tester.pump();

      expect(
        platformCalls.where((String c) => c.startsWith('HapticFeedback')),
        isEmpty,
        reason:
            'SF-32 names this screen because reaching for HapticFeedback directly here '
            'would break the setting quietly',
      );
    });

    testWidgets('the same instruction is not re-delivered on every rebuild', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen(step: LivenessStep.centre));
      await tester.pump();
      final int afterFirst = platformCalls.length;

      await tester.pumpWidget(screen(step: LivenessStep.centre));
      await tester.pump();

      expect(
        platformCalls.length,
        afterFirst,
        reason:
            'a buzz on every frame is not multi-modal delivery, it is noise',
      );
    });
  });

  group('ONB9-T03 — the check starts when the user says so (AC 3)', () {
    testWidgets('a readiness cue counts down, then starts', (
      WidgetTester tester,
    ) async {
      int starts = 0;
      await tester.pumpWidget(
        screen(onStart: () => starts++, cue: const Duration(seconds: 3)),
      );
      await tester.pump();

      expect(find.text("I'm ready"), findsOneWidget);
      expect(starts, 0);

      await tester.tap(find.text("I'm ready"));
      await tester.pump();

      expect(find.textContaining('Starting in'), findsWidgets);
      expect(starts, 0, reason: 'the cue is unhurried, not instant');

      await tester.pump(const Duration(seconds: 1));
      await tester.pump(const Duration(seconds: 1));
      await tester.pump(const Duration(seconds: 1));

      expect(starts, 1);

      await tester.pumpWidget(const SizedBox.shrink());
    });

    testWidgets('the cue is long enough to be a cue', (
      WidgetTester tester,
    ) async {
      expect(
        kLivenessReadinessCue.inSeconds,
        greaterThanOrEqualTo(3),
        reason: 'a cue shorter than this is a jump scare',
      );
    });

    testWidgets('no timeout on this screen may be under five minutes (SF-23)', (
      WidgetTester tester,
    ) async {
      expect(kLivenessMinimumTimeout, const Duration(minutes: 5));
    });
  });

  group(
    'ONB9-T04 — the assisted alternative is there from the start (SF-35, AC 6)',
    () {
      testWidgets('one tap, before any failure', (WidgetTester tester) async {
        int assists = 0;
        await tester.pumpWidget(screen(onAssist: () => assists++));
        await tester.pump();

        expect(find.text('I need human assistance'), findsOneWidget);

        await tester.ensureVisible(find.text('I need human assistance'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('I need human assistance'));
        await tester.pump();

        expect(
          assists,
          1,
          reason:
              'someone who already knows they cannot do this should not have to fail three '
              'times to be told there is another way',
        );
      });

      testWidgets('it is framed as equal, not as a concession', (
        WidgetTester tester,
      ) async {
        await tester.pumpWidget(screen());
        await tester.pump();

        // The reference draws the link alone; what AC 6 asks for is that taking it is
        // stated as an equal route, which one line beneath it does.
        expect(find.text('I need human assistance'), findsOneWidget);
        expect(find.textContaining('works the same way'), findsOneWidget);
        expect(find.textContaining('a few minutes'), findsOneWidget);
        for (final String word in <String>[
          'unable',
          'failed',
          'cannot complete',
        ]) {
          expect(find.textContaining(word), findsNothing, reason: word);
        }
      });
    },
  );

  group('ONB9-T05 — failures explain without blaming (AC 5, SF-19)', () {
    testWidgets('each reason has its own single instruction', (
      WidgetTester tester,
    ) async {
      final Set<String> messages = <String>{};
      for (final LivenessFailure failure in LivenessFailure.values) {
        await tester.pumpWidget(screen(failure: failure));
        await tester.pump();

        final String text = tester
            .widget<Text>(
              find
                  .descendant(
                    of: find.byType(QCard),
                    matching: find.byType(Text),
                  )
                  .first,
            )
            .data!;
        messages.add(text);

        final List<String> sentences = text
            .split(RegExp(r'(?<=\.)\s+'))
            .where((String s) => s.trim().isNotEmpty)
            .toList();
        expect(sentences.length, lessThanOrEqualTo(2), reason: failure.name);
        expect(
          sentences.where((String s) => s.contains("Let's")).length,
          1,
          reason: '${failure.name}: one thing to change, not two',
        );
      }
      expect(messages.length, LivenessFailure.values.length);
    });

    testWidgets('the unclear message never names a cause it does not know', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen(failure: LivenessFailure.unclear));
      await tester.pump();

      final String text = tester
          .widget<Text>(
            find
                .descendant(of: find.byType(QCard), matching: find.byType(Text))
                .first,
          )
          .data!
          .toLowerCase();

      for (final String cause in <String>['face', 'quick', 'dark']) {
        expect(text.contains(cause), isFalse, reason: cause);
      }
    });

    test('three attempts before help, matching ONB-8 (SF-29)', () {
      expect(kLivenessAttemptsBeforeHelp, 3);
    });
  });

  group('ONB9-T06 — outcomes are distinct, and review flows to ONB-10', () {
    test('pass, fail, review and cancel are four different things', () {
      expect(const LivenessOutcome.passed(), isA<LivenessPassed>());
      expect(
        const LivenessOutcome.failed(LivenessFailure.tooDark),
        isA<LivenessFailed>(),
      );
      expect(
        const LivenessOutcome.needsReview(),
        isA<LivenessNeedsReview>(),
        reason:
            "ONB-9's technical note: pending-manual-review outcomes flow to ONB-10's "
            'pending state, so they cannot be collapsed into failure',
      );
      expect(const LivenessOutcome.cancelled(), isA<LivenessCancelled>());
    });

    test('the sequence is three steps, positioned 1..3', () {
      expect(LivenessStep.count, 3);
      expect(LivenessStep.centre.position, 1);
      expect(LivenessStep.turnRight.position, 2);
      expect(LivenessStep.turnLeft.position, 3);
    });
  });

  group('ONB9-T07 — the funnel records step 9, and every scale holds', () {
    testWidgets('mounting reports step 9', (WidgetTester tester) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      final Map<String, Object> viewed = sink.payloads.firstWhere(
        (Map<String, Object> p) => p['event'] == 'step_viewed',
      );
      expect(viewed, containsPair('step', 'liveness'));
      expect(viewed, containsPair('step_index', 9));
    });

    testWidgets('100 / 150 / 200 %', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'onb-9/liveness',
        surfaceSize: const Size(390, 844),
        chrome: PumpChrome.page,
        builder: (BuildContext context) => LivenessScreen(
          onStart: () {},
          onRequestAssistance: () {},
          onBack: () {},
          feedback: const FeedbackService(
            hapticEnabled: false,
            soundEnabled: false,
          ),
          currentStep: LivenessStep.turnRight,
        ),
      );
    });

    testWidgets('390x844 keeps the title, guidance, and action separated', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(screen(step: LivenessStep.turnRight));
      await tester.pumpAndSettle();

      final Rect title = tester.getRect(
        find.byKey(const Key('liveness-title')),
      );
      final Rect action = tester.getRect(
        find.byKey(const Key('liveness-primary')),
      );
      expectInsideTask2Surface(title);
      expectInsideTask2Surface(action);

      expect(title.left, greaterThanOrEqualTo(0));
      expect(title.right, lessThanOrEqualTo(390));
      expect(title.top, greaterThanOrEqualTo(0));
      expect(action.bottom, lessThanOrEqualTo(844));
      // Past the end and clamped there: the briefing and the face frame make this a
      // scrolling page, and what has to hold is that the last of the content clears the
      // pinned action rather than sitting under it.
      await tester.drag(
        find.byKey(const Key('q-form-content-scroll')),
        const Offset(0, -2000),
      );
      await tester.pumpAndSettle();
      final Rect guidance = tester.getRect(
        find.byKey(const Key('liveness-last-content')),
      );
      expectInsideTask2Surface(guidance);
      expectVerticallySeparated(guidance, action);
      expect(guidance.bottom, lessThanOrEqualTo(action.top));
      expect(guidance.top, greaterThanOrEqualTo(0));
      expect(tester.takeException(), isNull);
    });

    testWidgets('and at +40% message length', (WidgetTester tester) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'onb-9/liveness-pseudo',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => LivenessScreen(
          onStart: () {},
          onRequestAssistance: () {},
          onBack: () {},
          feedback: const FeedbackService(
            hapticEnabled: false,
            soundEnabled: false,
          ),
          currentStep: LivenessStep.turnRight,
        ),
      );
    });
  });

  testWidgets('NPH-OB-1 AC5: each tip carries one marker, the icon', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(screen());
    await tester.pump();
    final Iterable<QJourneyRow> rows = tester.widgetList<QJourneyRow>(
      find.byType(QJourneyRow),
    );
    expect(rows, isNotEmpty);
    expect(rows.map((QJourneyRow row) => row.number), everyElement(isNull));
  });
}
