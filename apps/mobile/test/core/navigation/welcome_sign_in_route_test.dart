import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/presentation/screens/welcome_screen.dart';

/// ONB-1 AC 4 — the sign-in entry, tested through the **route**, not the screen.
///
/// `welcome_screen_test.dart` injects `showSignIn` directly, which is why the control could
/// be built, styled, localised and asserted while the wiring that decides it was
/// unsatisfiable (`WN-082`). These tests read what the route actually passes, so the same
/// defect cannot come back quietly.
void main() {
  Widget app({required Widget home, required List<String> navigated}) {
    final GoRouter router = GoRouter(
      routes: <RouteBase>[
        GoRoute(
          path: '/',
          builder: (BuildContext context, GoRouterState state) => home,
        ),
        GoRoute(
          path: AppRoutes.login,
          builder: (BuildContext context, GoRouterState state) {
            navigated.add(state.uri.toString());
            return const Scaffold(body: Text('sign in'));
          },
        ),
        GoRoute(
          path: AppRoutes.help,
          builder: (BuildContext context, GoRouterState state) {
            navigated.add(state.uri.toString());
            return const Scaffold(body: Text('help'));
          },
        ),
        GoRoute(
          path: AppRoutes.howItWorks,
          builder: (BuildContext context, GoRouterState state) {
            navigated.add(state.uri.toString());
            return const Scaffold(body: Text('how it works'));
          },
        ),
      ],
    );
    addTearDown(router.dispose);

    return ProviderScope(
      child: MaterialApp.router(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        routerConfig: router,
      ),
    );
  }

  /// The Welcome route exactly as `createRouter` builds it — same callbacks, same flag.
  Widget welcomeAsRouted(BuildContext context) => MediaQuery(
    // Qee's greeting loops, so `pumpAndSettle` would never return. A widget test is a
    // still. Copied rather than constructed so the surface size survives.
    data: MediaQuery.of(context).copyWith(disableAnimations: true),
    child: WelcomeScreen(
      onGetStarted: () => context.push(AppRoutes.howItWorks),
      onSignIn: () => context.push(AppRoutes.login),
      showSignIn: true,
    ),
  );

  /// The approved design is taller than a phone, so a control below the fold would be
  /// tapped at an offset that hit-tests nothing. These tests are about where a control
  /// *goes*, so they give the screen room rather than scrolling to each one.
  Future<void> tallSurface(WidgetTester tester) async {
    await tester.binding.setSurfaceSize(const Size(390, 1600));
    addTearDown(() => tester.binding.setSurfaceSize(null));
  }

  group('ONB1-T09 — a returning user can always get out of onboarding', () {
    testWidgets('the sign-in entry is on screen 1 from the first run', (
      WidgetTester tester,
    ) async {
      // The state this matters in is a **fresh install** — a reinstall, a new handset —
      // where the onboarding flag reads false for someone who has had an account for a
      // year. There is nothing the app can read to tell them apart, so the entry is
      // unconditional.
      await tallSurface(tester);
      final List<String> navigated = <String>[];
      await tester.pumpWidget(
        app(
          navigated: navigated,
          home: Builder(builder: welcomeAsRouted),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Sign in'), findsOneWidget);
    });

    testWidgets('tapping it reaches sign-in, not the next onboarding step', (
      WidgetTester tester,
    ) async {
      await tallSurface(tester);
      final List<String> navigated = <String>[];
      await tester.pumpWidget(
        app(
          navigated: navigated,
          home: Builder(builder: welcomeAsRouted),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.text('Sign in'));
      await tester.pumpAndSettle();

      expect(navigated, <String>[AppRoutes.login]);
      expect(find.text('sign in'), findsOneWidget);
    });

    testWidgets('the system Back on sign-in returns to Welcome', (
      WidgetTester tester,
    ) async {
      // MQA-1 (Android, 2026-10-20): with `go` the stack was replaced and Back on sign-in
      // closed the app.
      await tallSurface(tester);
      final List<String> navigated = <String>[];
      await tester.pumpWidget(
        app(
          navigated: navigated,
          home: Builder(builder: welcomeAsRouted),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Sign in'));
      await tester.pumpAndSettle();

      final bool handled = await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();

      expect(handled, isTrue, reason: 'not handled means the app closes');
      expect(find.text('sign in'), findsNothing);
      expect(find.text('Sign in'), findsOneWidget);
    });

    testWidgets('the primary action still leads into onboarding', (
      WidgetTester tester,
    ) async {
      // The escape hatch must not have become the main road: FR-ON-01's flow is still
      // what the big button does.
      await tallSurface(tester);
      final List<String> navigated = <String>[];
      await tester.pumpWidget(
        app(
          navigated: navigated,
          home: Builder(builder: welcomeAsRouted),
        ),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.text('Get started'));
      await tester.pumpAndSettle();

      expect(navigated, <String>[AppRoutes.howItWorks]);
    });
  });

  group('ONB1-T10 — the flag that used to gate it cannot come back', () {
    test('the route passes a constant, not the onboarding flag', () {
      // The gate was unsatisfiable in both directions: true only in the state where the
      // redirect had already left Welcome for `/login`, and false wherever the user was
      // actually stuck on screen 1. Asserted against the source because the property is
      // the *absence* of a condition.
      final String source = File(
        'lib/core/navigation/app_router.dart',
      ).readAsStringSync();
      final int welcome = source.indexOf('WelcomeScreen(');
      expect(welcome, greaterThan(-1));
      final String route = source.substring(welcome, welcome + 2200);
      expect(route, contains('showSignIn: true'));
      // MQA-1: pushed, so Android's Back on sign-in returns to Welcome.
      expect(route, contains('onSignIn: () => context.push(AppRoutes.login)'));
      expect(
        route,
        isNot(contains('showSignIn: ref.read(hasCompletedOnboardingProvider)')),
      );
    });
  });
}
