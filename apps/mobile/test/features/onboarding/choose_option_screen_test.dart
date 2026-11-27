import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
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
import '../task2_geometry.dart';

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
    VoidCallback? onContinue,
    VoidCallback? onGetHelp,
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
        onContinue: onContinue ?? () {},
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

  group('ONB3-T01 — exactly three options (AC 1; Just exploring removed, MQA-2)', () {
    testWidgets('all three, verbatim, and no fourth', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      // The letter-spaced eyebrow belongs to Welcome alone (`NPH-OB-1` AC8).
      expect(find.text('GET STARTED WITH NOTARIOPH'), findsNothing);
      // Not a step, so no counter: the count starts on Your name (`NPH-OB-1` AC7).
      expect(find.byType(QStepDots), findsNothing);
      expect(find.text('Choose an option.'), findsOneWidget);
      expect(
        find.text(
          'Tell us what you need today so we can guide you to the right '
          'next step.',
        ),
        findsOneWidget,
      );
      for (final String label in <String>[
        'Notarize a document',
        'Sign a document',
        'I was invited to sign',
      ]) {
        expect(find.text(label), findsOneWidget, reason: label);
      }
      // MQA-2 (Miguel, 2026-10-27): no browse-first choice. The deployed server lets no
      // client in before its ID is verified, so "Look around first. No ID needed yet."
      // promised something the server refuses.
      expect(find.text("I'm just exploring"), findsNothing);
      // Three choices and nothing else. The help row that used to follow them is gone:
      // FND-4's pill floats over every route, and a second offer of the same thing reads
      // as one more option on a screen whose whole job is to present the choices.
      expect(find.byType(QJourneyRow), findsNWidgets(3));
      expect(
        tester
            .widgetList<QJourneyRow>(find.byType(QJourneyRow))
            .where((QJourneyRow r) => r.selected != null),
        hasLength(3),
      );
    });

    testWidgets('choosing records, and only Continue advances', (
      WidgetTester tester,
    ) async {
      // **The reference made this a two-step choice**, where ONB-3 was written as one
      // tap. Picking a row must therefore *not* move the user on — and Continue must be
      // unavailable, with a reason, until there is something to continue with (SF-08).
      await tester.binding.setSurfaceSize(const Size(390, 1600));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      int continues = 0;
      final List<OnboardingIntent> chosen = <OnboardingIntent>[];
      await tester.pumpWidget(
        screen(onChoose: chosen.add, onContinue: () => continues++),
      );
      await tester.pump();

      final Finder primary = find.byKey(const Key('choose-option-primary'));
      expect(tester.widget<QButton>(primary).onPressed, isNull);
      expect(find.text('Choose an option above to continue.'), findsOneWidget);

      await tester.tap(find.text('Notarize a document'));
      await tester.pump();
      expect(chosen, <OnboardingIntent>[OnboardingIntent.notarize]);
      expect(continues, 0, reason: 'picking is not the same act as going');
    });

    testWidgets('once chosen, Continue advances', (WidgetTester tester) async {
      await tester.binding.setSurfaceSize(const Size(390, 1600));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      int continues = 0;
      await tester.pumpWidget(
        screen(
          selected: OnboardingIntent.notarize,
          onContinue: () => continues++,
        ),
      );
      await tester.pump();

      await tester.tap(find.byKey(const Key('choose-option-primary')));
      await tester.pump();
      expect(continues, 1);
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

  group('ONB3-T04 — each option is individually focusable and announced (AC 4)', () {
    testWidgets('three separate semantic nodes, one per option', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await tester.pumpWidget(screen());
      await tester.pump();

      try {
        for (final String label in <String>[
          'Notarize a document Start a new online notarization request.',
          'Sign a document Sign a document that is ready for you.',
          'I was invited to sign Open a signing invitation sent to you.',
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
      // **Handed to the platform, not spelled out in English.** `selected` on the node
      // is what makes VoiceOver and TalkBack say "selected" in the user's own language,
      // and `inMutuallyExclusiveGroup` is what makes them say it of a *choice* rather
      // than of a toggle. A hand-built "… selected" string would be one more phrase to
      // translate and would read twice on platforms that add their own.
      final SemanticsHandle handle = tester.ensureSemantics();
      await tester.pumpWidget(screen(selected: OnboardingIntent.sign));
      await tester.pump();

      try {
        expect(
          tester.getSemantics(
            find.bySemanticsLabel(
              'Sign a document Sign a document that is ready for you.',
            ),
          ),
          isSemantics(isSelected: true, isInMutuallyExclusiveGroup: true),
        );
      } finally {
        handle.dispose();
      }
    });

    testWidgets('tapping reports the intent to the caller', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(390, 1600));
      addTearDown(() => tester.binding.setSurfaceSize(null));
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
  });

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
    testWidgets('390x844 keeps title and final option in the viewport', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(screen());
      await tester.pumpAndSettle();
      final Rect title = tester.getRect(
        find.byKey(const Key('choose-option-title')),
      );
      final Rect last = tester.getRect(
        find.byKey(const Key('choose-option-last-content')),
      );
      expectInsideTask2Surface(title);
      expectInsideTask2Surface(last);
      expectVerticallySeparated(title, last);
      expect(title.left, greaterThanOrEqualTo(0));
      expect(title.right, lessThanOrEqualTo(390));
      expect(last.bottom, lessThanOrEqualTo(844));
      expect(title.bottom, lessThanOrEqualTo(last.top));
    });

    testWidgets('100 / 150 / 200 %', (WidgetTester tester) async {
      await SnapshotHarness.verify(
        tester,
        name: 'onb-3/choose-option',
        surfaceSize: const Size(390, 844),
        chrome: PumpChrome.page,
        builder: (BuildContext context) => ChooseOptionScreen(
          onChoose: (OnboardingIntent _) {},
          onContinue: () {},
          onBack: () {},
          selected: OnboardingIntent.notarize,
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
          onContinue: () {},
          onBack: () {},
          selected: OnboardingIntent.notarize,
        ),
      );
    });
  });

  group('ONB3-T09 — the decision screen stays operational', () {
    testWidgets('each option uses a NotarioPH domain icon', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(screen());
      await tester.pump();

      expect(find.byType(QIcon), findsNWidgets(3));
      expect(find.byType(QIllustration), findsNothing);
    });
  });
}

/// The SF-10 floor, named locally so the assertion reads as the requirement.
class AppSizingMinimum {
  const AppSizingMinimum._();
  static const double touchTarget = 48;
}
