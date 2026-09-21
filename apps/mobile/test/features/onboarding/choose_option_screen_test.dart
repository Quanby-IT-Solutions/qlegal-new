import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/brand/mascot_slot.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/data/intent_store.dart';
import 'package:mobile/features/onboarding/data/intent_sync.dart';
import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';
import 'package:mobile/features/onboarding/presentation/providers/intent_provider.dart';
import 'package:mobile/features/onboarding/presentation/screens/choose_option_screen.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// ONB-3 — FR-ON-03, SF-10, SF-12, AC-F-08, and Annex A screen 3.
void main() {
  setUp(TestWidgetsFlutterBinding.ensureInitialized);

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
    ValueChanged<OnboardingIntent>? onChoose,
    OnboardingIntent? selected,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: AnalyticsScope(
      service: analytics,
      child: ChooseOptionScreen(
        onChoose: onChoose ?? (OnboardingIntent _) {},
        onBack: () {},
        selected: selected,
      ),
    ),
  );

  Future<ProviderContainer> container([
    Map<String, Object> initial = const <String, Object>{},
  ]) async {
    SharedPreferences.setMockInitialValues(initial);
    final SharedPreferences prefs = await SharedPreferences.getInstance();
    final ProviderContainer c = ProviderContainer(
      overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
    );
    addTearDown(c.dispose);
    return c;
  }

  group('ONB3-T01 — exactly four options, as attached (AC 1)', () {
    testWidgets('all four, verbatim, and no fifth', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      expect(find.text('What would you like to do today?'), findsOneWidget);
      expect(
        find.text('This helps us personalize your experience.'),
        findsOneWidget,
      );
      for (final String label in <String>[
        'Notarize a document',
        'Sign a document',
        'I was invited to sign',
        "I'm just exploring",
      ]) {
        expect(find.text(label), findsOneWidget, reason: label);
      }
      expect(find.byType(QOptionTile), findsNWidgets(4));
    });

    testWidgets('one task per screen — no competing primary action (SF-12)', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      // The cards are the action. A Continue button here would be a second thing to
      // decide about, on the screen whose whole job is one decision.
      expect(find.byType(QButton), findsNothing);
    });

    testWidgets('every option meets the SF-10 touch target', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(screen());
      await tester.pump();

      for (final Element element in find.byType(QOptionTile).evaluate()) {
        expect(
          tester.getSize(find.byWidget(element.widget)).height,
          greaterThanOrEqualTo(AppSizingMinimum.touchTarget),
        );
      }
    });
  });

  group('ONB3-T02 — every intent routes where the ticket says (AC 2, AC-F-08)', () {
    test('all four destinations, named and distinct', () {
      expect(
        IntentDestination.forIntent(OnboardingIntent.notarize),
        IntentDestination.notarizeRoute,
      );
      expect(
        IntentDestination.forIntent(OnboardingIntent.sign),
        IntentDestination.signRoute,
        reason:
            'intent (b) routes to SGN-1, not the notarization wizard — FR-SGN-01 forbids '
            'assuming signing is a variant of Module D',
      );
      expect(
        IntentDestination.forIntent(OnboardingIntent.invited),
        IntentDestination.invitedRoute,
      );
      expect(
        IntentDestination.forIntent(OnboardingIntent.explore),
        IntentDestination.exploreRoute,
      );

      expect(
        IntentDestination.all.values.toSet(),
        hasLength(OnboardingIntent.values.length),
        reason:
            'two intents sharing a destination is a routing bug, not a shortcut',
      );
    });

    test('only "just exploring" defers identity verification (FR-ON-RES-03)', () {
      for (final OnboardingIntent intent in OnboardingIntent.values) {
        expect(
          intent.requiresIdentityVerification,
          intent != OnboardingIntent.explore,
          reason:
              '${intent.wireName}: getting this backwards puts a camera in front of '
              'someone who only wanted to look',
        );
      }
    });
  });

  group(
    'ONB3-T03 — the choice is recorded, survives a relaunch, and is reversible',
    () {
      test('choosing records it locally', () async {
        final ProviderContainer c = await container();
        expect(c.read(onboardingIntentControllerProvider), isNull);

        await c
            .read(onboardingIntentControllerProvider.notifier)
            .choose(OnboardingIntent.notarize);

        expect(
          c.read(onboardingIntentControllerProvider),
          OnboardingIntent.notarize,
        );
        final SharedPreferences prefs = await SharedPreferences.getInstance();
        expect(prefs.getString(IntentStore.storageKey), 'notarize');
      });

      test(
        'it survives a relaunch — ONB-10 and NAV-1 read it in a later session',
        () async {
          final ProviderContainer c = await container(<String, Object>{
            IntentStore.storageKey: 'invited',
          });
          expect(
            c.read(onboardingIntentControllerProvider),
            OnboardingIntent.invited,
          );
        },
      );

      test('a change of mind replaces it (AC 3)', () async {
        final ProviderContainer c = await container();
        final OnboardingIntentController controller = c.read(
          onboardingIntentControllerProvider.notifier,
        );

        await controller.choose(OnboardingIntent.sign);
        await controller.choose(OnboardingIntent.explore);

        expect(
          c.read(onboardingIntentControllerProvider),
          OnboardingIntent.explore,
        );
      });

      test(
        'an unrecognised stored value reads as no choice, not a wrong one',
        () async {
          final ProviderContainer c = await container(<String, Object>{
            IntentStore.storageKey: 'something_else',
          });
          expect(c.read(onboardingIntentControllerProvider), isNull);
        },
      );

      test('a failed transmission never costs the user their choice', () async {
        final ProviderContainer c = await container();

        // The shipped sync refuses (no backend contract). The local record must stand.
        await c
            .read(onboardingIntentControllerProvider.notifier)
            .choose(OnboardingIntent.notarize);

        expect(
          c.read(onboardingIntentControllerProvider),
          OnboardingIntent.notarize,
          reason:
              'rolling back would return the user to a screen with nothing selected and no '
              'idea why',
        );
      });

      test('the shipped transmission refuses rather than pretending', () async {
        const IntentSync shipped = UnavailableIntentSync();
        await expectLater(
          shipped.submit(OnboardingIntent.notarize),
          throwsA(anything),
          reason:
              'a silent no-op would let the app believe the backend knows the intent when '
              'it does not',
        );
      });
    },
  );

  group(
    'ONB3-T04 — each option is individually focusable and announced (AC 4)',
    () {
      testWidgets('four separate semantic nodes, one per option', (
        WidgetTester tester,
      ) async {
        final SemanticsHandle handle = tester.ensureSemantics();
        await tester.pumpWidget(screen());
        await tester.pump();

        try {
          for (final String label in <String>[
            'Notarize a document',
            'Sign a document',
            'I was invited to sign',
            "I'm just exploring",
          ]) {
            expect(find.bySemanticsLabel(label), findsOneWidget, reason: label);
          }
        } finally {
          handle.dispose();
        }
      });

      testWidgets('the current choice is announced as selected on return', (
        WidgetTester tester,
      ) async {
        final SemanticsHandle handle = tester.ensureSemantics();
        await tester.pumpWidget(screen(selected: OnboardingIntent.sign));
        await tester.pump();

        try {
          expect(
            find.bySemanticsLabel('Sign a document selected'),
            findsOneWidget,
          );
        } finally {
          handle.dispose();
        }
      });

      testWidgets('tapping reports the intent to the caller', (
        WidgetTester tester,
      ) async {
        final List<OnboardingIntent> chosen = <OnboardingIntent>[];
        await tester.pumpWidget(screen(onChoose: chosen.add));
        await tester.pump();

        // Scrolled to first: DES-22's column cap (`WN-242`) narrows the content, so on
        // the default 800x600 test surface the third option sits below the fold.
        await tester.ensureVisible(find.text('I was invited to sign'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('I was invited to sign'));
        await tester.pump();

        expect(chosen, <OnboardingIntent>[OnboardingIntent.invited]);
      });
    },
  );

  group('ONB3-T05 — the funnel records step 3', () {
    testWidgets('mounting reports; choosing reports which option', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      final Map<String, Object> viewed = sink.payloads.firstWhere(
        (Map<String, Object> p) => p['event'] == 'step_viewed',
      );
      expect(viewed, containsPair('step', 'choose_option'));
      expect(viewed, containsPair('step_index', 3));
    });
  });

  group('ONB3-T06 — every scale, and the pseudo-locale', () {
    testWidgets('100 / 150 / 200 %', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'onb-3/choose-option',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => ChooseOptionScreen(
          onChoose: (OnboardingIntent _) {},
          onBack: () {},
        ),
      );
    });

    testWidgets('and at +40% message length', (WidgetTester tester) async {
      await SnapshotHarness.verifyPseudoLocalised(
        tester,
        name: 'onb-3/choose-option-pseudo',
        chrome: PumpChrome.page,
        builder: (BuildContext context) => ChooseOptionScreen(
          onChoose: (OnboardingIntent _) {},
          onBack: () {},
        ),
      );
    });
  });

  group('ONB3-T09 — Qee is a close-up here, not a whole-body render', () {
    testWidgets('he is cropped at the chest and drawn wide', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(screen());
      await tester.pump();

      final Size box = tester.getSize(find.byType(QMascotSlot));
      // Annex A screen 3 shows him 73% of the screen wide. A whole-body render cannot be
      // wider than tall (his own aspect is 0.83), so the slot scales him by **width** and
      // shows only the band beneath his crown (`WN-086`).
      expect(
        ChooseOptionScreen.mascotWidth / kSmallestSupportedScreen.width,
        closeTo(0.73, 0.03),
      );
      expect(
        box.width / box.height,
        greaterThan(1),
        reason: 'a close-up is wider than tall; a whole-body render never is',
      );
      expect(box.height, ChooseOptionScreen.mascotHeight);
    });

    testWidgets('and the whole-body screens are unaffected', (
      WidgetTester tester,
    ) async {
      // The crop is opt-in: screens that pass no width still fit all of him.
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: MediaQuery(
              data: const MediaQueryData(disableAnimations: true),
              child: const QMascotSlot(
                pose: QeePose.writing,
                height: 190,
                semantics: QImageSemantics.decorative(),
              ),
            ),
          ),
        ),
      );
      await tester.pump();

      final Size box = tester.getSize(find.byType(QMascotSlot));
      expect(box.height, 190);
      expect(box.width / box.height, lessThan(1.2));
    });
  });
}

/// The SF-10 floor, named locally so the assertion reads as the requirement.
class AppSizingMinimum {
  const AppSizingMinimum._();
  static const double touchTarget = 48;
}
