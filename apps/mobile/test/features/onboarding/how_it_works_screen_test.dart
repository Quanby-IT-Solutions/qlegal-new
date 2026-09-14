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

  Widget screen({VoidCallback? onContinue, VoidCallback? onBack}) =>
      MaterialApp(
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

  group('ONB2-T01 — the four steps match Annex A (AC 1)', () {
    testWidgets('all four, in order, one short sentence each', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      expect(find.text("Let's make notarization simple."), findsOneWidget);
      expect(
        find.text("A few quick steps and you're on your way."),
        findsOneWidget,
      );

      for (final (String title, String detail) in <(String, String)>[
        ('Upload', 'your document'),
        ('Verify', 'your identity'),
        ('Meet with', 'a notary'),
        ('Receive your', 'notarized document'),
      ]) {
        expect(find.text(title), findsOneWidget, reason: title);
        expect(find.text(detail), findsOneWidget, reason: detail);
      }

      expect(find.byType(QStepList), findsOneWidget);
      expect(
        find.descendant(
          of: find.byType(QStepList),
          matching: find.byType(QCard),
        ),
        findsNothing,
        reason:
            'the reference uses a compact open step list, not four large cards',
      );
      expect(find.text('Get started'), findsOneWidget);
      expect(find.text('Sign in'), findsOneWidget);
    });

    testWidgets('the steps are read in the order they happen', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      double topOf(String title) => tester.getRect(find.text(title)).top;
      expect(topOf('Upload'), lessThan(topOf('Verify')));
      expect(topOf('Verify'), lessThan(topOf('Meet with')));
      expect(topOf('Meet with'), lessThan(topOf('Receive your')));
    });
  });

  group('ONB2-T02 — the steps are content, not controls (technical note)', () {
    testWidgets('nothing in the list is a button or a tap target', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      // Only the back control and the primary action are actionable. A switch-control
      // user should reach "Continue" in one move, not five.
      final Finder inList = find.descendant(
        of: find.byType(QStepList),
        matching: find.byType(QButton),
      );
      expect(inList, findsNothing);
      expect(
        find.descendant(
          of: find.byType(QStepList),
          matching: find.byType(InkWell),
        ),
        findsNothing,
      );
    });

    testWidgets('each step is announced as one sentence, not two fragments', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await tester.pumpWidget(screen());
      await tester.pump();

      try {
        for (final String spoken in <String>[
          'Upload your document',
          'Verify your identity',
          'Meet with a notary',
          'Receive your notarized document',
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
    testWidgets('position is announced even though the numbers are not drawn', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await tester.pumpWidget(screen());
      await tester.pump();

      try {
        expect(find.byType(QStepProgressBar), findsOneWidget);
        final QStepProgressBar bar = tester.widget<QStepProgressBar>(
          find.byType(QStepProgressBar),
        );
        expect(bar.currentStep, 2);
        expect(bar.totalSteps, 10);
        expect(
          bar.stepLabel,
          'How it works',
          reason:
              'SF-20: a progress bar with no accessible value is a decoration, not an '
              'indicator',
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
      int continues = 0;
      await tester.pumpWidget(screen(onContinue: () => continues++));
      await tester.pump();

      final Map<String, Object> viewed = sink.payloads.firstWhere(
        (Map<String, Object> p) => p['event'] == 'step_viewed',
      );
      expect(viewed, containsPair('step', 'how_it_works'));
      expect(viewed, containsPair('step_index', 2));

      sink.clear();
      await tester.tap(find.text('Get started'));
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
      final Rect action = tester.getRect(
        find.byKey(const Key('how-it-works-primary')),
      );
      final Rect last = tester.getRect(
        find.byKey(const Key('how-it-works-last-content')),
      );
      expectInsideTask2Surface(title);
      expectInsideTask2Surface(last);
      expectInsideTask2Surface(action);
      expectVerticallySeparated(last, action);
      expect(title.left, greaterThanOrEqualTo(0));
      expect(title.right, lessThanOrEqualTo(390));
      expect(action.bottom, lessThanOrEqualTo(844));
      expect(last.bottom, lessThanOrEqualTo(action.top));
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
