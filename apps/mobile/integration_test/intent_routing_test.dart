import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:integration_test/integration_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/app_shell.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/home/domain/home_summary.dart';
import 'package:mobile/features/home/presentation/screens/home_route.dart';
import 'package:mobile/features/onboarding/data/onboarding_progress_store.dart';
import 'package:mobile/features/onboarding/domain/invitation_context.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/features/onboarding/data/intent_store.dart';
import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';
import 'package:mobile/features/onboarding/presentation/providers/intent_provider.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/onboarding/presentation/providers/resume_provider.dart';
import 'package:mobile/features/onboarding/presentation/screens/success_route.dart';
import 'package:mobile/features/onboarding/presentation/screens/success_screen.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

/// AC-F-08 — "routing demonstrated for all four intents in integration test".
///
/// The destinations themselves belong to REQ-1, SGN-1, INV-1 and NAV-1, none of which
/// exist. What ONB-3 owns and what this demonstrates is the **contract**: a chosen intent
/// is recorded, survives the process, and resolves to a distinct destination that the
/// ticket names. When those flows land, each registers the route this already points at.
void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  Future<ProviderContainer> freshApp([
    Map<String, Object> initial = const <String, Object>{},
  ]) async {
    SharedPreferences.setMockInitialValues(initial);
    final SharedPreferences prefs = await SharedPreferences.getInstance();
    final ProviderContainer container = ProviderContainer(
      overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
    );
    addTearDown(container.dispose);
    return container;
  }

  testWidgets(
    'all four intents record, persist and resolve to their own destination',
    (WidgetTester tester) async {
      for (final OnboardingIntent intent in OnboardingIntent.values) {
        // Choose, in a container that knows nothing of the previous iteration.
        final ProviderContainer chooser = await freshApp();
        await chooser
            .read(onboardingIntentControllerProvider.notifier)
            .choose(intent);

        // Re-read through a *second* container over the same store: the relaunch ONB-10
        // and NAV-1 actually face, since the choice is usually made in an earlier session.
        final SharedPreferences prefs = await SharedPreferences.getInstance();
        final ProviderContainer relaunched = ProviderContainer(
          overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
        );
        addTearDown(relaunched.dispose);

        expect(
          relaunched.read(onboardingIntentControllerProvider),
          intent,
          reason: '${intent.wireName} did not survive the relaunch',
        );
        expect(
          IntentDestination.forIntent(intent),
          isNotEmpty,
          reason: '${intent.wireName} has no destination',
        );

        await relaunched
            .read(onboardingIntentControllerProvider.notifier)
            .clear();
      }
    },
  );

  testWidgets('the four destinations are distinct, and (b) is not the wizard', (
    WidgetTester tester,
  ) async {
    final Map<OnboardingIntent, String> destinations = IntentDestination.all;

    expect(destinations, hasLength(4));
    expect(destinations.values.toSet(), hasLength(4));
    expect(
      destinations[OnboardingIntent.sign],
      isNot(destinations[OnboardingIntent.notarize]),
      reason:
          'ONB-3: intent (b) routes to SGN-1, not to the notarization wizard. FR-SGN-01 '
          'forbids assuming signing is a variant of Module D.',
    );
  });

  testWidgets('"just exploring" defers identity verification (FR-ON-RES-03)', (
    WidgetTester tester,
  ) async {
    final ProviderContainer container = await freshApp();
    await container
        .read(onboardingIntentControllerProvider.notifier)
        .choose(OnboardingIntent.explore);

    expect(
      container
          .read(onboardingIntentControllerProvider)!
          .requiresIdentityVerification,
      isFalse,
      reason:
          'someone who only wanted to look around must not be asked for a government ID '
          'to look around',
    );

    // And the other three do require it, so the deferral is specific rather than a hole.
    for (final OnboardingIntent other in <OnboardingIntent>[
      OnboardingIntent.notarize,
      OnboardingIntent.sign,
      OnboardingIntent.invited,
    ]) {
      expect(
        other.requiresIdentityVerification,
        isTrue,
        reason: other.wireName,
      );
    }
  });

  _successHandOff();
  _browseOnlyLandsHome();

  testWidgets(
    'a stored intent from an older build does not resolve to a wrong one',
    (WidgetTester tester) async {
      final ProviderContainer container = await freshApp(<String, Object>{
        IntentStore.storageKey: 'notarise_document_v1',
      });
      expect(
        container.read(onboardingIntentControllerProvider),
        isNull,
        reason:
            'an unrecognised value must read as "no choice"; guessing would route someone '
            'into a flow they never picked',
      );
    },
  );
}

/// ONB-10 AC 4 / AC-F-08 — the hand-off itself, per intent, through a real router.
void _successHandOff() {
  Future<void> pumpSuccess(
    WidgetTester tester, {
    required ProviderContainer container,
    required List<String> visited,
    OnboardingOutcome outcome = OnboardingOutcome.verified,
  }) async {
    final GoRouter router = GoRouter(
      initialLocation: '/success',
      routes: <RouteBase>[
        GoRoute(
          path: '/success',
          builder: (BuildContext context, GoRouterState state) =>
              SuccessRoute(outcome: outcome),
        ),
        for (final String destination in IntentDestination.all.values.toSet())
          GoRoute(
            path: destination,
            builder: (BuildContext context, GoRouterState state) {
              visited.add(destination);
              return const Scaffold(body: Center(child: Text('destination')));
            },
          ),
      ],
    );
    addTearDown(router.dispose);

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: AnalyticsScope(
          service: AnalyticsService(
            sink: const NoOpAnalyticsSink(),
            consent: AnalyticsConsent.unknown,
            releaseTag: const ReleaseTag(
              version: '1.0.0',
              build: '1',
              environment: 'integration-test',
            ),
          ),
          child: MaterialApp.router(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            routerConfig: router,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets(
    'each intent is chosen on screen 3, survives a relaunch, and hands off from screen 10',
    (WidgetTester tester) async {
      for (final OnboardingIntent intent in OnboardingIntent.values) {
        // Screen 3, in one session.
        SharedPreferences.setMockInitialValues(<String, Object>{});
        final SharedPreferences chooserPrefs =
            await SharedPreferences.getInstance();
        final ProviderContainer chooser = ProviderContainer(
          overrides: [
            sharedPreferencesProvider.overrideWithValue(chooserPrefs),
          ],
        );
        addTearDown(chooser.dispose);
        await chooser
            .read(onboardingIntentControllerProvider.notifier)
            .choose(intent);

        // Screen 10, in another — the verification gap is minutes at best and a new
        // launch at worst, which is exactly when a session-only intent would be lost.
        final SharedPreferences prefs = await SharedPreferences.getInstance();
        final ProviderContainer relaunched = ProviderContainer(
          overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
        );
        addTearDown(relaunched.dispose);

        final List<String> visited = <String>[];
        await pumpSuccess(tester, container: relaunched, visited: visited);

        final AppL10n l10n = AppL10n.of(
          tester.element(find.byType(SuccessScreen)),
        );
        final String label = SuccessScreen.actionLabelFor(l10n, intent);
        expect(
          find.text(label),
          findsOneWidget,
          reason: '${intent.wireName}: the button is not labelled by intent',
        );
        expect(
          find.text(l10n.onbSuccessAction),
          findsNothing,
          reason: '${intent.wireName}: AC 1 forbids the generic label',
        );

        await tester.tap(find.text(label));
        await tester.pumpAndSettle();

        expect(
          visited,
          <String>[IntentDestination.forIntent(intent)],
          reason:
              '${intent.wireName} did not land on the destination ONB-3 names — '
              '(a) REQ-1, (b) SGN-1, (c) INV-1, (d) NAV-1 browse-only',
        );
        expect(
          relaunched.read(hasCompletedOnboardingProvider),
          isTrue,
          reason:
              '${intent.wireName}: AC 3 — onboarding must not reappear on the next launch',
        );

        await relaunched
            .read(onboardingIntentControllerProvider.notifier)
            .clear();
        await relaunched
            .read(onboardingStateProvider.notifier)
            .resetOnboarding();
      }
    },
  );

  testWidgets('a pending review hands off without claiming completion', (
    WidgetTester tester,
  ) async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    final SharedPreferences prefs = await SharedPreferences.getInstance();
    final ProviderContainer container = ProviderContainer(
      overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
    );
    addTearDown(container.dispose);
    await container
        .read(onboardingIntentControllerProvider.notifier)
        .choose(OnboardingIntent.notarize);

    final List<String> visited = <String>[];
    await pumpSuccess(
      tester,
      container: container,
      visited: visited,
      outcome: OnboardingOutcome.pendingReview,
    );

    await tester.tap(find.text('Start my notarization'));
    await tester.pumpAndSettle();

    expect(visited, <String>[IntentDestination.notarizeRoute]);
    expect(
      container.read(hasCompletedOnboardingProvider),
      isFalse,
      reason:
          'the user is free to leave, but nothing is finished while a human is still '
          'looking — ONB-11 must be able to bring them back to the pending state',
    );
  });
}

/// NAV-1 AC 1 / AC 5 — intent (d) lands on Home, and a transaction resumes verification
/// and comes back (FR-NAV-04, FR-NAV-05, FR-ON-RES-03).
void _browseOnlyLandsHome() {
  testWidgets('"just exploring" resolves to Home, not to a wizard', (
    WidgetTester tester,
  ) async {
    expect(
      IntentDestination.forIntent(OnboardingIntent.explore),
      AppRoutes.home,
      reason:
          'FR-NAV-04: the browse-only user lands on Home with verification deferred — '
          'anywhere else and the deferral has nowhere to happen',
    );
    expect(
      RouteRegistry.byPath(AppRoutes.home)!.gate,
      RouteGate.session,
      reason:
          'gating Home on verification would make the destination unreachable for the '
          'only intent that is supposed to reach it',
    );
  });

  testWidgets(
    'starting a transaction unverified remembers the place and resumes at screen 7',
    (WidgetTester tester) async {
      SharedPreferences.setMockInitialValues(<String, Object>{});
      final SharedPreferences prefs = await SharedPreferences.getInstance();
      final _MemoryVault vault = _MemoryVault();
      final ProviderContainer container = ProviderContainer(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(prefs),
          onboardingProgressStorageProvider.overrideWithValue(vault),
        ],
      );
      addTearDown(container.dispose);

      await container
          .read(onboardingIntentControllerProvider.notifier)
          .choose(OnboardingIntent.explore);

      final List<String> visited = <String>[];
      final GoRouter router = GoRouter(
        initialLocation: AppRoutes.home,
        routes: <RouteBase>[
          ShellRoute(
            builder:
                (BuildContext context, GoRouterState state, Widget child) =>
                    QAppShell(location: state.matchedLocation, child: child),
            routes: <RouteBase>[
              GoRoute(
                path: AppRoutes.home,
                builder: (BuildContext context, GoRouterState state) =>
                    const HomeRoute(summary: HomeSummary(firstName: 'Maria')),
              ),
              GoRoute(
                path: AppRoutes.documents,
                builder: (BuildContext context, GoRouterState state) =>
                    const Text('documents'),
              ),
              GoRoute(
                path: AppRoutes.notifications,
                builder: (BuildContext context, GoRouterState state) =>
                    const Text('notifications'),
              ),
              GoRoute(
                path: AppRoutes.help,
                builder: (BuildContext context, GoRouterState state) =>
                    const Text('help'),
              ),
            ],
          ),
          GoRoute(
            path: AppRoutes.identityIntro,
            builder: (BuildContext context, GoRouterState state) {
              visited.add(AppRoutes.identityIntro);
              return const Scaffold(body: Text('identity'));
            },
          ),
          GoRoute(
            path: IntentDestination.notarizeRoute,
            builder: (BuildContext context, GoRouterState state) {
              visited.add(IntentDestination.notarizeRoute);
              return const Scaffold(body: Text('wizard'));
            },
          ),
        ],
      );
      addTearDown(router.dispose);

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: AnalyticsScope(
            service: AnalyticsService(
              sink: const NoOpAnalyticsSink(),
              consent: AnalyticsConsent.unknown,
              releaseTag: const ReleaseTag(
                version: '1.0.0',
                build: '1',
                environment: 'integration-test',
              ),
            ),
            child: MaterialApp.router(
              theme: AppTheme.light(),
              locale: AppLocale.english,
              localizationsDelegates: AppL10n.localizationsDelegates,
              supportedLocales: AppLocale.supported,
              routerConfig: router,
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Home, with the navigation bar, for a user who never verified. Asserted on the
      // hero rather than the greeting: the greeting depends on the wall clock, and a test
      // that passes only in the morning is a test that fails in CI at 6pm.
      expect(find.text('Need a document notarized?'), findsOneWidget);
      expect(find.byType(QNavBar), findsOneWidget);

      await tester.tap(find.text('Need a document notarized?'));
      await tester.pumpAndSettle();

      // Explained, not refused.
      expect(find.text('We need to check who you are first'), findsOneWidget);
      expect(
        find.text('Not right now'),
        findsOneWidget,
        reason:
            'a prompt with one way out is a dead end wearing a button (SF-26)',
      );
      expect(
        visited,
        isEmpty,
        reason: 'nothing has happened yet — the user has only been told why',
      );

      await tester.tap(find.text('Verify my identity'));
      await tester.pumpAndSettle();

      expect(
        visited,
        <String>[AppRoutes.identityIntro],
        reason:
            'ONB-11: screen 7, not screen 1 — they already gave their name, email and '
            'intent, and sending them back through those is the restart this prevents',
      );

      // And the place they were going is kept, so screen 10 can return them to it.
      final InterruptedAction? remembered = await OnboardingProgressStore(
        vault,
      ).readInterruptedAction();
      expect(remembered?.route, IntentDestination.notarizeRoute);
    },
  );

  testWidgets('declining leaves the user browsing rather than trapped', (
    WidgetTester tester,
  ) async {
    SharedPreferences.setMockInitialValues(<String, Object>{});
    final SharedPreferences prefs = await SharedPreferences.getInstance();
    final ProviderContainer container = ProviderContainer(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(prefs),
        onboardingProgressStorageProvider.overrideWithValue(_MemoryVault()),
      ],
    );
    addTearDown(container.dispose);

    final GoRouter router = GoRouter(
      initialLocation: AppRoutes.home,
      routes: <RouteBase>[
        GoRoute(
          path: AppRoutes.home,
          builder: (BuildContext context, GoRouterState state) =>
              const Scaffold(
                body: HomeRoute(summary: HomeSummary(firstName: 'Maria')),
              ),
        ),
      ],
    );
    addTearDown(router.dispose);

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: AnalyticsScope(
          service: AnalyticsService(
            sink: const NoOpAnalyticsSink(),
            consent: AnalyticsConsent.unknown,
            releaseTag: const ReleaseTag(
              version: '1.0.0',
              build: '1',
              environment: 'integration-test',
            ),
          ),
          child: MaterialApp.router(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            routerConfig: router,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('Need a document notarized?'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Not right now'));
    await tester.pumpAndSettle();

    expect(find.text('Your notarizations'), findsOneWidget);
    expect(
      find.text('We need to check who you are first'),
      findsNothing,
      reason:
          '"not right now" is a legitimate answer from someone still deciding',
    );
  });
}

class _MemoryVault implements SecureKeyValueStore {
  final Map<String, String> _values = <String, String>{};

  @override
  Future<String?> read(String key) async => _values[key];

  @override
  Future<void> write(String key, String value) async => _values[key] = value;

  @override
  Future<void> delete(String key) async => _values.remove(key);

  @override
  Future<Map<String, String>> readAll() async =>
      Map<String, String>.of(_values);
}
