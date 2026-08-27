import 'package:flutter/material.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:go_router/go_router.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';
import 'package:mobile/features/auth/presentation/providers/auth_provider.dart';
import 'package:mobile/features/auth/presentation/screens/login_screen.dart';
import 'package:mobile/features/auth/presentation/screens/register_screen.dart';
import 'package:mobile/features/home/presentation/screens/home_screen.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/onboarding/presentation/screens/onboarding_screen.dart';

part 'app_router.g.dart';

/// Named route paths used across the app.
class AppRoutes {
  AppRoutes._();

  static const onboarding = '/onboarding';
  static const login = '/login';
  static const register = '/register';
  static const home = '/';
}

/// Provides the [GoRouter] instance configured with redirect logic
/// based on onboarding and authentication state.
///
/// Uses [refreshListenable] so the **same** GoRouter instance re-evaluates
/// its redirect whenever auth or onboarding state changes, instead of
/// recreating the router (which would not trigger a navigation).
@Riverpod(keepAlive: true)
GoRouter appRouter(Ref ref) {
  // A notifier that fires whenever auth or onboarding state changes,
  // telling GoRouter to re-run its redirect callback.
  final refreshNotifier = ValueNotifier<int>(0);

  ref.listen(authStateProvider, (_, _) {
    refreshNotifier.value++;
  });
  ref.listen(hasCompletedOnboardingProvider, (_, _) {
    refreshNotifier.value++;
  });

  final router = GoRouter(
    initialLocation: AppRoutes.home,
    debugLogDiagnostics: true,
    refreshListenable: refreshNotifier,
    redirect: (context, state) {
      final isOnboardingDone = ref.read(hasCompletedOnboardingProvider);
      final authState = ref.read(authStateProvider);
      final isAuthenticated = !authState.isLoading && authState.value != null;
      final isOnOnboarding = state.matchedLocation == AppRoutes.onboarding;
      final isOnLogin = state.matchedLocation == AppRoutes.login;
      final isOnRegister = state.matchedLocation == AppRoutes.register;
      final isOnAuthRoute = isOnLogin || isOnRegister;

      // 1. Not done with onboarding → force onboarding
      if (!isOnboardingDone) {
        return isOnOnboarding ? null : AppRoutes.onboarding;
      }

      // 2. Done with onboarding but still on onboarding page → go to login
      if (isOnOnboarding) {
        return isAuthenticated ? AppRoutes.home : AppRoutes.login;
      }

      // 3. Not authenticated → force login (except register)
      if (!isAuthenticated) {
        return isOnAuthRoute ? null : AppRoutes.login;
      }

      // 4. Authenticated but on auth route → go home
      if (isOnAuthRoute) {
        return AppRoutes.home;
      }

      return null;
    },
    routes: [
      GoRoute(
        path: AppRoutes.onboarding,
        builder: (context, state) => const OnboardingScreen(),
      ),
      GoRoute(
        path: AppRoutes.login,
        builder: (context, state) => const LoginScreen(),
      ),
      GoRoute(
        path: AppRoutes.register,
        builder: (context, state) => const RegisterScreen(),
      ),
      GoRoute(
        path: AppRoutes.home,
        builder: (context, state) => const HomeScreen(),
      ),
    ],
    // Wording and layout unchanged — LOC-1 only moved the string out of the source
    // (NFR-LOC-01). The shared error surface, its plain-language copy (FR-GEN-05) and
    // its forward path (SF-26) belong to FND-6; the registry belongs to NAV-1.
    // FND-4: every navigation reports the route into the support context, so chat opens
    // knowing where the user is without asking them (FR-SUP-03). Done here rather than
    // per screen — a screen that forgets is a support conversation that starts with
    // "which page are you on?".
    observers: <NavigatorObserver>[
      _SupportContextObserver(
        () => ref.read(supportContextControllerProvider.notifier),
      ),
    ],
    errorBuilder: (context, state) => Scaffold(
      body: Center(
        child: Text(context.l10n.routeNotFound(state.uri.toString())),
      ),
    ),
  );

  ref.onDispose(() {
    refreshNotifier.dispose();
    router.dispose();
  });

  return router;
}

/// Reports each route into the FND-4 support context (FR-SUP-03).
///
/// A `NavigatorObserver` rather than a per-screen call: FND-4's rule is that screens
/// inherit support coverage rather than opting into it, and the same applies to the
/// context that makes the coverage useful.
class _SupportContextObserver extends NavigatorObserver {
  _SupportContextObserver(this._controller);

  final SupportContextController Function() _controller;

  void _report(Route<dynamic>? route) {
    final String? name = route?.settings.name;
    if (name == null || name.isEmpty) return;
    // Deferred by one microtask. `didPush` fires *during* the navigator's build, and
    // Riverpod refuses a provider mutation inside a build for good reason — two widgets
    // watching the same provider could otherwise see different states in one frame.
    // The support context has no reason to be set synchronously with the frame.
    Future<void>.microtask(() => _controller().enterRoute(name));
  }

  @override
  void didPush(Route<dynamic> route, Route<dynamic>? previousRoute) =>
      _report(route);

  @override
  void didPop(Route<dynamic> route, Route<dynamic>? previousRoute) =>
      _report(previousRoute);

  @override
  void didReplace({Route<dynamic>? newRoute, Route<dynamic>? oldRoute}) =>
      _report(newRoute);
}
