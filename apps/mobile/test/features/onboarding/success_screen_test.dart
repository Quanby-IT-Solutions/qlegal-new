import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';
import 'package:mobile/features/onboarding/presentation/screens/success_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';
import '../task2_geometry.dart';

/// ONB-10 — FR-ON-10, SF-15, AC-F-08, Annex A screen 10.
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
    OnboardingOutcome outcome = OnboardingOutcome.verified,
    OnboardingIntent? intent,
    void Function(String)? onContinue,
    String? reviewWindow,
    Future<void> Function()? onCheckAgain,
    VoidCallback? onSignOut,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: analytics,
      child: SuccessScreen(
        outcome: outcome,
        intent: intent,
        reviewWindow: reviewWindow,
        onContinue: onContinue ?? (String _) {},
        onCheckAgain: onCheckAgain,
        onSignOut: onSignOut,
      ),
    ),
  );

  // MQA-2 (2026-10-27, Miguel's iPhone): "Go to NotarioPH" on the review outcome led to a
  // terms step the server refuses while the ID is under review, and back through
  // verification. Waiting, the screen offers the check and a way out instead.
  group('MQA-2 — the review outcome waits', () {
    testWidgets('Check again replaces the hand-off, with Sign out below', (
      WidgetTester tester,
    ) async {
      int checks = 0;
      int signOuts = 0;
      await tester.pumpWidget(
        screen(
          outcome: OnboardingOutcome.pendingReview,
          intent: OnboardingIntent.notarize,
          onCheckAgain: () async => checks++,
          onSignOut: () => signOuts++,
        ),
      );
      await tester.pump();

      expect(find.text("We're checking your details"), findsOneWidget);
      expect(find.byKey(const Key('success-primary')), findsNothing);
      await tester.tap(find.byKey(const Key('success-check-again')));
      await tester.pump();
      expect(checks, 1);
      await tester.tap(find.byKey(const Key('success-sign-out')));
      await tester.pump();
      expect(signOuts, 1);
    });

    testWidgets('approval still hands off by intent', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        screen(
          intent: OnboardingIntent.notarize,
          onCheckAgain: () async {},
          onSignOut: () {},
        ),
      );
      await tester.pump();
      expect(find.byKey(const Key('success-primary')), findsOneWidget);
      expect(find.byKey(const Key('success-check-again')), findsNothing);
    });
  });

  group('ONB10-T01 — the approved state matches Annex A (AC 1)', () {
    testWidgets('heading, confirmation and next-steps copy, verbatim', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen(intent: OnboardingIntent.notarize));
      await tester.pump();

      expect(find.text("You're all set"), findsOneWidget);
      expect(
        find.text('Your identity has been successfully verified.'),
        findsOneWidget,
      );
      expect(
        find.text(
          'You can now start notarizing or signing documents with NotarioPH.',
        ),
        findsOneWidget,
      );
    });

    testWidgets('the whole congratulation is announced as one statement', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await tester.pumpWidget(screen(intent: OnboardingIntent.notarize));
      await tester.pump();

      try {
        expect(
          find.bySemanticsLabel(
            "You're all set Your identity has been successfully verified.",
          ),
          findsOneWidget,
          reason:
              'this is the sentence the user has been waiting nine screens to hear; two '
              'fragments after a pause is not it',
        );
      } finally {
        handle.dispose();
      }
    });
  });

  group(
    'ONB10-T02 — the action is labelled by intent, never generically (AC 1)',
    () {
      testWidgets('each intent gets its own words', (
        WidgetTester tester,
      ) async {
        const Map<OnboardingIntent, String> expected =
            <OnboardingIntent, String>{
              OnboardingIntent.notarize: 'Start my notarization',
              OnboardingIntent.sign: 'Start signing my document',
              OnboardingIntent.invited: 'Open my invitation',
              OnboardingIntent.explore: 'Take a look around',
            };

        for (final MapEntry<OnboardingIntent, String> entry
            in expected.entries) {
          await tester.pumpWidget(screen(intent: entry.key));
          await tester.pump();

          expect(
            find.text(entry.value),
            findsOneWidget,
            reason: entry.key.name,
          );
          expect(
            find.text('Go to NotarioPH'),
            findsNothing,
            reason:
                '${entry.key.name}: the generic label makes someone find their way back to '
                'the thing they already asked for',
          );
        }
      });

      testWidgets('"just exploring" is not pushed toward a transaction', (
        WidgetTester tester,
      ) async {
        await tester.pumpWidget(screen(intent: OnboardingIntent.explore));
        await tester.pump();

        expect(find.text('Take a look around'), findsOneWidget);
        for (final String pushy in <String>[
          'Start',
          'notarization',
          'signing',
        ]) {
          expect(
            find.widgetWithText(ElevatedButton, pushy),
            findsNothing,
            reason:
                'they declined a transaction; the button should not offer one',
          );
        }
      });

      testWidgets('with no intent recorded, the annex label is the fallback', (
        WidgetTester tester,
      ) async {
        await tester.pumpWidget(screen());
        await tester.pump();

        expect(
          find.text('Go to NotarioPH'),
          findsOneWidget,
          reason:
              'should not happen after ONB-3, and is still better than an empty button',
        );
      });
    },
  );

  group('ONB10-T03 — every intent lands where ONB-3 says (AC 4, AC-F-08)', () {
    testWidgets('all four destinations, from the button', (
      WidgetTester tester,
    ) async {
      for (final OnboardingIntent intent in OnboardingIntent.values) {
        final List<String> destinations = <String>[];
        await tester.pumpWidget(
          screen(intent: intent, onContinue: destinations.add),
        );
        await tester.pump();

        await tester.tap(
          find.text(
            SuccessScreen.actionLabelFor(
              AppL10n.of(tester.element(find.byType(SuccessScreen))),
              intent,
            ),
          ),
        );
        await tester.pump();

        expect(destinations, <String>[
          IntentDestination.forIntent(intent),
        ], reason: intent.name);
      }
    });

    testWidgets('intent (b) does not land in the notarization wizard', (
      WidgetTester tester,
    ) async {
      final List<String> destinations = <String>[];
      await tester.pumpWidget(
        screen(intent: OnboardingIntent.sign, onContinue: destinations.add),
      );
      await tester.pump();
      await tester.tap(find.text('Start signing my document'));
      await tester.pump();

      expect(
        destinations.single,
        isNot(IntentDestination.notarizeRoute),
        reason:
            'FR-SGN-01 forbids assuming signing is a variant of Module D, and ONB-10 is '
            'the screen where that assumption would actually route someone wrongly',
      );
    });
  });

  group('ONB10-T04 — the pending state is honest (AC 2)', () {
    testWidgets('it says so plainly and confirms notification', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen(outcome: OnboardingOutcome.pendingReview));
      await tester.pump();

      expect(find.text("We're checking your details"), findsOneWidget);
      expect(find.textContaining("We'll notify you"), findsOneWidget);
      expect(
        find.textContaining("don't need to stay on this screen"),
        findsOneWidget,
        reason: 'SF-26: releasing the user rather than parking them',
      );
      // The success copy must not appear — nothing has been approved.
      expect(find.text("You're all set"), findsNothing);
    });

    testWidgets('no waiting time is invented when none is supplied', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen(outcome: OnboardingOutcome.pendingReview));
      await tester.pump();

      expect(
        find.textContaining('Most reviews finish within'),
        findsNothing,
        reason:
            'a waiting time is a service commitment, not a Developer estimate — the '
            'guess is what the user would hold us to (WN-031)',
      );
      for (final String guess in <String>[
        '24 hours',
        'business day',
        'minutes',
      ]) {
        expect(find.textContaining(guess), findsNothing, reason: guess);
      }
    });

    testWidgets('a supplied waiting time is stated', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        screen(
          outcome: OnboardingOutcome.pendingReview,
          reviewWindow: 'one business day',
        ),
      );
      await tester.pump();

      expect(
        find.text('Most reviews finish within one business day.'),
        findsOneWidget,
      );
    });

    testWidgets('the two outcomes report as different funnel steps', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();
      expect(
        sink.payloads.firstWhere(
          (Map<String, Object> p) => p['event'] == 'step_viewed',
        ),
        containsPair('step', 'onboarding_complete'),
      );

      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump();
      sink.clear();
      await tester.pumpWidget(screen(outcome: OnboardingOutcome.pendingReview));
      await tester.pump();
      expect(
        sink.payloads.firstWhere(
          (Map<String, Object> p) => p['event'] == 'step_viewed',
        ),
        containsPair('step', 'onboarding_pending_review'),
        reason:
            'OBJ-03 needs to distinguish "finished" from "waiting on us" — collapsing '
            'them would report a manual-review backlog as a completed funnel',
      );
    });
  });

  group('ONB10-T09 — the celebration honours Reduce Motion (SF-31)', () {
    Widget withMotion({required bool reduce}) => MediaQuery(
      data: MediaQueryData(disableAnimations: reduce),
      child: screen(intent: OnboardingIntent.notarize),
    );

    testWidgets(
      'with it on, the illustration is simply there on the first frame',
      (WidgetTester tester) async {
        await tester.pumpWidget(withMotion(reduce: true));
        await tester.pump();

        expect(
          find.byType(AnimatedScale),
          findsNothing,
          reason:
              'not a bounce at a shorter duration — a reduced vestibular trigger is still a '
              'vestibular trigger',
        );
        expect(find.byType(AnimatedOpacity), findsNothing);
        expect(
          find.byType(QIllustration),
          findsOneWidget,
          reason: 'removing the motion must not remove the completion art',
        );
      },
    );

    testWidgets('with it off, the celebration animates and settles visible', (
      WidgetTester tester,
    ) async {
      // The first frame only — the entrance is scheduled at the end of it.
      await tester.pumpWidget(withMotion(reduce: false));

      expect(find.byType(AnimatedScale), findsOneWidget);
      expect(
        tester.widget<AnimatedOpacity>(find.byType(AnimatedOpacity)).opacity,
        0,
        reason: 'it has somewhere to come from',
      );

      await tester.pumpAndSettle();
      expect(
        tester.widget<AnimatedOpacity>(find.byType(AnimatedOpacity)).opacity,
        1,
        reason:
            'a celebration that never finishes arriving is a screen with invisible art',
      );
    });

    testWidgets('tapping through immediately does not outlive the screen', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(withMotion(reduce: false));
      // No settle: leave during the frame the entrance was scheduled in.
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump();
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
    });
  });

  group('ONB10-T05 — every scale, and the pseudo-locale', () {
    testWidgets('390x844 keeps verified content above its action', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(screen(outcome: OnboardingOutcome.verified));
      await tester.pumpAndSettle();
      final Rect progress = tester.getRect(
        find.byKey(const Key('success-progress')),
      );
      final Rect title = tester.getRect(find.byKey(const Key('success-title')));
      final Rect last = tester.getRect(
        find.byKey(const Key('success-last-content')),
      );
      final Rect action = tester.getRect(
        find.byKey(const Key('success-primary')),
      );
      expectInsideTask2Surface(title);
      expectInsideTask2Surface(last);
      expectInsideTask2Surface(action);
      expectVerticallySeparated(last, action);
      expect(progress.top, greaterThanOrEqualTo(AppSpacing.xl));
      expect(progress.bottom, lessThanOrEqualTo(title.top));
      expect(title.left, greaterThanOrEqualTo(0));
      expect(title.right, lessThanOrEqualTo(390));
      expect(action.bottom, lessThanOrEqualTo(812));
      expect(last.bottom, lessThanOrEqualTo(action.top));
    });

    testWidgets('100 / 150 / 200 %', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'onb-10/success',
        surfaceSize: const Size(390, 844),
        chrome: PumpChrome.page,
        builder: (BuildContext context) => SuccessScreen(
          outcome: OnboardingOutcome.verified,
          intent: OnboardingIntent.notarize,
          onContinue: (String _) {},
        ),
      );
    });

    testWidgets('the pending state too', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'onb-10/pending-review',
        surfaceSize: const Size(390, 844),
        chrome: PumpChrome.page,
        builder: (BuildContext context) => SuccessScreen(
          outcome: OnboardingOutcome.pendingReview,
          onContinue: (String _) {},
        ),
      );
    });

    testWidgets('390x844 keeps pending review content above its action', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(screen(outcome: OnboardingOutcome.pendingReview));
      await tester.pumpAndSettle();

      final Rect title = tester.getRect(find.byKey(const Key('success-title')));
      final Rect illustration = tester.getRect(
        find.byKey(const Key('success-last-content')),
      );
      final Rect action = tester.getRect(
        find.byKey(const Key('success-primary')),
      );
      expectInsideTask2Surface(title);
      expectInsideTask2Surface(illustration);
      expectInsideTask2Surface(action);
      expectVerticallySeparated(illustration, action);

      expect(title.left, greaterThanOrEqualTo(0));
      expect(title.right, lessThanOrEqualTo(390));
      expect(title.top, greaterThanOrEqualTo(0));
      expect(action.bottom, lessThanOrEqualTo(844));
      expect(illustration.bottom, lessThanOrEqualTo(action.top));
      expect(tester.takeException(), isNull);
    });

    testWidgets('and at +40% message length', (WidgetTester tester) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'onb-10/success-pseudo',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => SuccessScreen(
          outcome: OnboardingOutcome.verified,
          intent: OnboardingIntent.sign,
          onContinue: (String _) {},
        ),
      );
    });
  });
}
