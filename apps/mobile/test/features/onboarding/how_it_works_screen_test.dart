import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/presentation/screens/how_it_works_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';
import '../task2_geometry.dart';

/// ONB-2 — FR-ON-02, SF-15, SF-18, SF-20, SF-21, and Annex A screen 2.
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

  Widget screen({
    VoidCallback? onContinue,
    VoidCallback? onBack,
    VoidCallback? onGetHelp,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: analytics,
      child: HowItWorksScreen(
        onContinue: onContinue ?? () {},
        onBack: onBack ?? () {},
        onSignIn: () {},
      ),
    ),
  );

  group('ONB2-T01 — the four steps match the reference (AC 1)', () {
    testWidgets('all four, in order, one short line each', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(390, 1400));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(screen());
      await tester.pump();

      expect(find.text('ANYWHERE IN THE PHILIPPINES'), findsOneWidget);
      expect(find.text('How online notarization works'), findsOneWidget);
      expect(
        find.text(
          'A simple 4-step process to complete your notarization securely, '
          'wherever you are in the Philippines.',
        ),
        findsOneWidget,
      );

      for (final (String title, String detail) in <(String, String)>[
        ('Upload your document', 'Choose a PDF, JPG or PNG.'),
        ('Verify your identity', 'A quick ID and face check.'),
        ('Meet with your notary', 'Join at your scheduled time.'),
        ('Receive your document', 'Download it safely online.'),
      ]) {
        expect(find.text(title), findsOneWidget, reason: title);
        expect(find.text(detail), findsOneWidget, reason: detail);
      }

      // The four steps, drawn as cards the way the reference does — and only those.
      // The help row is gone; FND-4's pill already floats over this route.
      expect(find.byType(QJourneyRow), findsNWidgets(4));
      expect(find.text('Continue'), findsOneWidget);
      expect(find.text('Sign in'), findsOneWidget);
    });

    testWidgets('the steps are read in the order they happen', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(390, 1400));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(screen());
      await tester.pump();

      double topOf(String title) => tester.getRect(find.text(title)).top;
      expect(
        topOf('Upload your document'),
        lessThan(topOf('Verify your identity')),
      );
      expect(
        topOf('Verify your identity'),
        lessThan(topOf('Meet with your notary')),
      );
      expect(
        topOf('Meet with your notary'),
        lessThan(topOf('Receive your document')),
      );
    });

    testWidgets('the screen makes no second offer of help', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(390, 1400));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(screen());
      await tester.pump();

      // FND-4's pill floats over every route outside the shell, and its audit exists to
      // catch exactly this: a per-screen help card looks like coverage, duplicates the
      // affordance that is always there, and disappears the moment the screen changes.
      expect(find.byKey(const Key('how-it-works-help')), findsNothing);
      expect(
        tester
            .widgetList<QJourneyRow>(find.byType(QJourneyRow))
            .where((QJourneyRow r) => r.tone == QCardTone.tinted),
        isEmpty,
      );
    });
  });

  group('ONB2-T02 — the steps are content, not controls (technical note)', () {
    testWidgets('no step is a button, a tap target, or a chevron', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(390, 1400));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(screen());
      await tester.pump();

      // A switch-control user should reach Continue in one move, not five. And the
      // reference's per-step chevron is deliberately absent: it would promise a
      // destination this screen does not have.
      final Finder steps = find.byKey(const Key('how-it-works-last-content'));
      for (final Type interactive in <Type>[QButton, InkWell]) {
        expect(
          find.descendant(of: steps, matching: find.byType(interactive)),
          findsNothing,
          reason: '$interactive inside the step list',
        );
      }
      expect(
        find.descendant(of: steps, matching: find.byIcon(Icons.chevron_right)),
        findsNothing,
        reason:
            'a chevron that leads nowhere is a promise the screen cannot keep',
      );
      expect(
        tester
            .widgetList<QJourneyRow>(
              find.descendant(of: steps, matching: find.byType(QJourneyRow)),
            )
            .where((QJourneyRow r) => r.onTap != null),
        isEmpty,
      );
    });

    testWidgets('each step is announced as one sentence, not two fragments', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(390, 1400));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      final SemanticsHandle handle = tester.ensureSemantics();
      await tester.pumpWidget(screen());
      await tester.pump();

      try {
        for (final String spoken in <String>[
          'Upload your document Choose a PDF, JPG or PNG.',
          'Verify your identity A quick ID and face check.',
          'Meet with your notary Join at your scheduled time.',
          'Receive your document Download it safely online.',
        ]) {
          expect(
            find.bySemanticsLabel(spoken),
            findsOneWidget,
            reason:
                'the pause between two nodes turns one instruction into two '
                'half-instructions',
          );
        }
        // And the group is named, so four sentences arrive as a list.
        expect(
          find.bySemanticsLabel('How notarizing works, in four steps'),
          findsOneWidget,
        );
      } finally {
        handle.dispose();
      }
    });
  });

  group('ONB2-T03 — the progress indicator is graphic *and* text (SF-20)', () {
    testWidgets('it draws the phase and announces which phase it is', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(390, 1400));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      final SemanticsHandle handle = tester.ensureSemantics();
      await tester.pumpWidget(screen());
      await tester.pump();

      try {
        final QStepDots dots = tester.widget<QStepDots>(find.byType(QStepDots));
        expect(dots.currentStep, 2);
        expect(dots.totalSteps, 3);
        expect(find.text('STEP 2 OF 3'), findsOneWidget);

        // **The drawn label counts a phase; the spoken one says so.** Onboarding is ten
        // steps and this counts the first three, so a bare "step 2 of 3" would describe
        // a journey that does not exist to the one user who cannot see the eyebrow.
        expect(
          find.bySemanticsLabel('Step 2 of 3, getting started'),
          findsOneWidget,
        );
      } finally {
        handle.dispose();
      }
    });
  });

  group('ONB2-T04 — back returns to screen 1 with nothing lost (SF-21)', () {
    testWidgets('the back control is present, labelled and wired', (
      WidgetTester tester,
    ) async {
      int backs = 0;
      await tester.pumpWidget(screen(onBack: () => backs++));
      await tester.pump();

      expect(find.byType(QBackControl), findsOneWidget);
      await tester.tap(find.byType(QBackControl));
      await tester.pump();
      expect(backs, 1);
    });

    testWidgets('there is no input to lose — the screen collects none', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      expect(
        find.byType(TextField),
        findsNothing,
        reason:
            'SF-21 is satisfied by there being nothing to preserve, which is why this '
            'screen needs no guard',
      );
    });
  });

  group('ONB2-T05 — the funnel records step 2 (NFR-REL-06)', () {
    testWidgets('mounting reports, and continuing reports', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(390, 1600));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      int continues = 0;
      await tester.pumpWidget(screen(onContinue: () => continues++));
      await tester.pump();

      final Map<String, Object> viewed = sink.payloads.firstWhere(
        (Map<String, Object> p) => p['event'] == 'step_viewed',
      );
      expect(viewed, containsPair('step', 'how_it_works'));
      expect(viewed, containsPair('step_index', 2));

      sink.clear();
      await tester.tap(find.text('Continue'));
      await tester.pump();

      expect(continues, 1);
      expect(
        sink.payloads.last,
        containsPair('action', 'continue_from_how_it_works'),
      );
    });
  });

  group('ONB2-T06 — it scrolls vertically and never horizontally (AC 2)', () {
    testWidgets('390x844 keeps title, final step, and action separated', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(screen());
      await tester.pumpAndSettle();
      final Rect title = tester.getRect(
        find.byKey(const Key('how-it-works-title')),
      );
      expectInsideTask2Surface(title);
      expect(title.left, greaterThanOrEqualTo(0));
      expect(title.right, lessThanOrEqualTo(390));

      // **The action is not pinned, so it is reached rather than always on screen.**
      // In the placeholder font a widget test renders in — every glyph a square of the
      // font size, and so wider than any real face — this page is taller than the phone.
      // What has to hold is that the action is reachable and laid out inside the surface
      // once scrolled to, and that the steps stay above it.
      await tester.scrollUntilVisible(
        find.byKey(const Key('how-it-works-primary')),
        200,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();
      final Rect action = tester.getRect(
        find.byKey(const Key('how-it-works-primary')),
      );
      final Rect last = tester.getRect(
        find.byKey(const Key('how-it-works-last-content')),
      );
      expectInsideTask2Surface(action);
      expectVerticallySeparated(last, action);
      expect(action.bottom, lessThanOrEqualTo(844));
    });

    for (final double scale in SnapshotHarness.contractualScales) {
      testWidgets('no horizontal overflow at ${(scale * 100).round()}%', (
        WidgetTester tester,
      ) async {
        await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
        addTearDown(() => tester.binding.setSurfaceSize(null));

        await tester.pumpWidget(
          MediaQuery(
            data: MediaQueryData(textScaler: TextScaler.linear(scale)),
            child: screen(),
          ),
        );
        await tester.pumpAndSettle();

        // AC 2 says "no horizontal scrolling ever". Asserted as a property of the tree:
        // every scroll view on this screen is vertical.
        for (final Scrollable scrollable in tester.widgetList<Scrollable>(
          find.byType(Scrollable),
        )) {
          expect(
            scrollable.axisDirection,
            anyOf(AxisDirection.down, AxisDirection.up),
            reason: 'a horizontal scroll view at $scale× scale',
          );
        }
        expect(tester.takeException(), isNull);
      });
    }

    testWidgets('through the FND-2 harness, all three scales', (
      WidgetTester tester,
    ) async {
      await SnapshotHarness.verify(
        tester,
        name: 'onb-2/how-it-works',
        surfaceSize: const Size(390, 844),
        chrome: PumpChrome.page,
        builder: (BuildContext context) =>
            HowItWorksScreen(onContinue: () {}, onBack: () {}, onSignIn: () {}),
      );
    });

    testWidgets('and at +40% message length', (WidgetTester tester) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'onb-2/how-it-works-pseudo',
        chrome: PumpChrome.page,
        builder: (BuildContext context) =>
            HowItWorksScreen(onContinue: () {}, onBack: () {}, onSignIn: () {}),
      );
    });
  });
}
