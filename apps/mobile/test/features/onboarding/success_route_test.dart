import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/auth/auth_client.dart';
import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/auth/local_data_owner.dart';
import 'package:mobile/core/auth/session_controller.dart';
import 'package:mobile/core/auth/sign_out_purge.dart';
import 'package:mobile/core/auth/token_store.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/data/completion_source.dart';
import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';
import 'package:mobile/features/onboarding/presentation/providers/intent_provider.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/onboarding/presentation/providers/resume_provider.dart';
import 'package:mobile/features/onboarding/presentation/screens/success_route.dart';
import 'package:mobile/features/onboarding/presentation/screens/success_screen.dart';
import 'package:mobile/services/storage/onboarding_storage_service.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// ONB-10 — AC 3 (completion flag) and AC 4 (intent-driven hand-off).
void main() {
  late RecordingAnalyticsSink sink;

  setUp(() => sink = RecordingAnalyticsSink());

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
        sessionControllerProvider.overrideWith((Ref ref) {
          final InMemorySecureStore vault = InMemorySecureStore();
          return SessionController(
            store: TokenStore(vault),
            client: _Auth(),
            purge: _Purge(),
            owner: LocalDataOwner(vault),
          );
        }),
      ],
    );
    addTearDown(container.dispose);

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
        GoRoute(
          path: AppRoutes.login,
          builder: (BuildContext context, GoRouterState state) =>
              const Scaffold(body: Text('sign in')),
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

      // MQA-2: the review outcome waits with "Check again" and offers no hand-off at all;
      // the server lets no one in while a person reviews their ID.
      expect(find.text('Start my notarization'), findsNothing);
      expect(find.byKey(const Key('success-check-again')), findsOneWidget);

      expect(
        container.read(hasCompletedOnboardingProvider),
        isFalse,
        reason:
            'nothing is finished while a human is still looking — ONB-11 has to be able '
            'to bring the user back to the pending state rather than past it',
      );
    });

    // MQA-2, 2026-10-27: Sign out on the review screen cleared the session and left the
    // user on "We're checking your details". The review screen is an onboarding route, and
    // the router lets a signed-out user stay on one, so nothing moved them.
    testWidgets('signing out from the review leaves for sign-in', (
      WidgetTester tester,
    ) async {
      await pumpRoute(
        tester,
        intent: OnboardingIntent.notarize,
        outcome: OnboardingOutcome.pendingReview,
      );

      await tester.tap(find.byKey(const Key('success-sign-out')));
      await tester.pumpAndSettle();
      await tester.tap(
        find.descendant(
          of: find.byType(QConfirmationDialog),
          matching: find.widgetWithText(QButton, 'Sign out'),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('sign in'), findsOneWidget);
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

class _Auth implements AuthClient {
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Purge implements SignOutPurge {
  @override
  Future<void> run() async {}

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

final Map<WidgetTester, ProviderContainer> _containers =
    <WidgetTester, ProviderContainer>{};
