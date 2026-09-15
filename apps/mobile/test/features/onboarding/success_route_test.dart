import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/data/completion_source.dart';
import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';
import 'package:mobile/features/onboarding/presentation/providers/intent_provider.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/onboarding/presentation/providers/resume_provider.dart';
import 'package:mobile/features/onboarding/presentation/screens/success_route.dart';
import 'package:mobile/features/onboarding/presentation/screens/success_screen.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/storage/onboarding_storage_service.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// ONB-10 — AC 3 (completion flag) and AC 4 (intent-driven hand-off).
void main() {
  late RecordingAnalyticsSink sink;

  /// How many times the profile has been fetched from the server.
  ///
  /// The subject of ONB10-T08: identity verification changes the profile, and the only
  /// thing that makes the app ask again is an explicit invalidation.
  late int profileFetches;

  setUp(() {
    sink = RecordingAnalyticsSink();
    profileFetches = 0;
  });

  Future<List<String>> pumpRoute(
    WidgetTester tester, {
    OnboardingIntent? intent,
    OnboardingOutcome outcome = OnboardingOutcome.verified,
    Map<String, Object> prefs = const <String, Object>{},
  }) async {
    SharedPreferences.setMockInitialValues(prefs);
    final SharedPreferences preferences = await SharedPreferences.getInstance();
    final ProviderContainer container = ProviderContainer(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(preferences),
        // ONB-11: screen 10's hand-off reads the invitation and the interrupted action.
        onboardingProgressStorageProvider.overrideWithValue(
          InMemorySecureStore(),
        ),
        currentProfileProvider.overrideWith((Ref ref) async {
          profileFetches++;
          return null;
        }),
      ],
    );
    addTearDown(container.dispose);

    // **A real listener, or the assertion cannot fail.** `currentProfile` is `keepAlive`
    // and nothing on screen 10 watches it, and a provider nobody listens to is paused — so
    // an invalidation would rebuild nothing, the counter would never move, and the test
    // would report the same number before and after the fix. `session_gained_refresh_test`
    // records the same trap. In the app the listener is Home and Settings, which mount
    // immediately after this hand-off.
    container.listen(currentProfileProvider, (_, _) {});

    if (intent != null) {
      await container
          .read(onboardingIntentControllerProvider.notifier)
          .choose(intent);
    }

    final List<String> visited = <String>[];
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
              return const Scaffold(body: Text('destination'));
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
            sink: sink,
            consent: AnalyticsConsent.unknown,
            releaseTag: const ReleaseTag(
              version: '1.0.0',
              build: '1',
              environment: 'test',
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
    // The container is the one the assertions read from.
    _containers[tester] = container;
    return visited;
  }

  group('ONB10-T06 — the route reads ONB-3\'s intent (AC 4)', () {
    testWidgets('each intent labels the button and reaches its destination', (
      WidgetTester tester,
    ) async {
      for (final OnboardingIntent intent in OnboardingIntent.values) {
        final List<String> visited = await pumpRoute(tester, intent: intent);
        final AppL10n l10n = AppL10n.of(
          tester.element(find.byType(SuccessScreen)),
        );

        await tester.tap(find.text(SuccessScreen.actionLabelFor(l10n, intent)));
        await tester.pumpAndSettle();

        expect(
          visited,
          contains(IntentDestination.forIntent(intent)),
          reason: '${intent.wireName} did not land on its own destination',
        );
      }
    });
  });

  /// The profile the user leaves onboarding with is not the one they arrived with.
  ///
  /// **Found on a device during `QA-ONB-1` AC 4.** Identity verification succeeded — the
  /// provider returned `auto_approved` and `client_profiles.identity_status` read
  /// `verified` — and Settings still said "not verified". `currentProfile` is `keepAlive`
  /// and its only reactive input is the session, which does not change during KYC, so the
  /// copy fetched at sign-up survived. Home reads the same provider to decide whether the
  /// notarisation wizard opens, so the user was also sent back to screen 7 to redo the
  /// check they had just passed.
  ///
  /// Asserted on the fetch count rather than on rendered text: the screen this breaks is
  /// Settings, which is not mounted here, and counting the refetch is what actually
  /// distinguishes the fix from the defect.
  group('ONB10-T08 — leaving onboarding refetches the profile', () {
    testWidgets('a verified hand-off asks the server again', (
      WidgetTester tester,
    ) async {
      await pumpRoute(tester, intent: OnboardingIntent.notarize);
      final int before = profileFetches;

      await tester.tap(find.text('Start my notarization'));
      await tester.pumpAndSettle();

      expect(
        profileFetches,
        greaterThan(before),
        reason:
            'the cached profile still says unverified; nothing else on the way to Home '
            'will ask again',
      );
    });

    testWidgets('a pending review asks too', (WidgetTester tester) async {
      await pumpRoute(
        tester,
        intent: OnboardingIntent.notarize,
        outcome: OnboardingOutcome.pendingReview,
      );
      final int before = profileFetches;

      await tester.tap(find.text('Start my notarization'));
      await tester.pumpAndSettle();

      expect(
        profileFetches,
        greaterThan(before),
        reason:
            'pending is not unverified either, and the badge must stop claiming it is',
      );
    });
  });

  group('ONB10-T07 — the completion flag (AC 3)', () {
    testWidgets('arriving does not mark completion; leaving does', (
      WidgetTester tester,
    ) async {
      await pumpRoute(tester, intent: OnboardingIntent.notarize);
      final ProviderContainer container = _containers[tester]!;

      expect(
        container.read(hasCompletedOnboardingProvider),
        isFalse,
        reason:
            'someone who force-quits on this screen has not been handed off to anything; '
            'marking them complete drops them into a product they have never seen',
      );

      await tester.tap(find.text('Start my notarization'));
      await tester.pumpAndSettle();

      expect(container.read(hasCompletedOnboardingProvider), isTrue);
      expect(
        container
            .read(onboardingStorageServiceProvider)
            .hasCompletedOnboarding(),
        isTrue,
        reason: 'AC 3: it must survive the launch, not just the session',
      );
    });

    testWidgets('a pending review is not completion', (
      WidgetTester tester,
    ) async {
      await pumpRoute(
        tester,
        intent: OnboardingIntent.notarize,
        outcome: OnboardingOutcome.pendingReview,
      );
      final ProviderContainer container = _containers[tester]!;

      await tester.tap(find.text('Start my notarization'));
      await tester.pumpAndSettle();

      expect(
        container.read(hasCompletedOnboardingProvider),
        isFalse,
        reason:
            'nothing is finished while a human is still looking — ONB-11 has to be able '
            'to bring the user back to the pending state rather than past it',
      );
    });

    testWidgets('a flag already set is left alone', (
      WidgetTester tester,
    ) async {
      await pumpRoute(
        tester,
        intent: OnboardingIntent.explore,
        prefs: const <String, Object>{'onboarding_completed': true},
      );
      final ProviderContainer container = _containers[tester]!;
      expect(container.read(hasCompletedOnboardingProvider), isTrue);
    });
  });

  group('ONB10-T08 — the server is read, never asserted (AC 3)', () {
    test('the shipped progress source refuses rather than answering false', () {
      const OnboardingProgressSource shipped =
          UnavailableOnboardingProgressSource();
      expect(
        shipped.isComplete(),
        throwsA(anything),
        reason:
            'a false answer sends a user who finished verification back through ten '
            'screens; an error is recoverable, a wrong answer is not',
      );
    });
  });
}

final Map<WidgetTester, ProviderContainer> _containers =
    <WidgetTester, ProviderContainer>{};
