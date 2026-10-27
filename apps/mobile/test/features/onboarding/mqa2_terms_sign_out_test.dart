import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/auth/auth_client.dart';
import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/auth/local_data_owner.dart';
import 'package:mobile/core/auth/session_controller.dart';
import 'package:mobile/core/auth/sign_out_purge.dart';
import 'package:mobile/core/auth/token_store.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/data/terms_acceptance_client.dart';
import 'package:mobile/features/onboarding/presentation/screens/terms_acceptance_route.dart';
import 'package:mobile/features/onboarding/presentation/terms_acceptance.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// MQA-2, 2026-10-27 — Sign out on the terms step landed in the middle of sign-up.
///
/// Walked on the Android emulator: an account signed in on a phone that had started a
/// sign-up of its own pressed Sign out on "Before you continue" and was shown "Step 1 of 4,
/// creating your account". The step left the move to the router, which resumed the phone's
/// unfinished sign-up. Settings and the review screen go to sign-in themselves.
void main() {
  testWidgets('signing out from the terms step leaves for sign-in', (
    WidgetTester tester,
  ) async {
    final ProviderContainer container = ProviderContainer(
      overrides: [
        currentProfileProvider.overrideWith(
          (Ref ref) => Future<UserProfile?>.value(
            const UserProfile(
              id: 'u1',
              name: 'Juan Cruz',
              email: 'juan@example.ph',
              role: 'client',
              owesTermsAcceptance: true,
            ),
          ),
        ),
        termsAcceptanceClientProvider.overrideWithValue(_Terms()),
        profileClientProvider.overrideWithValue(
          const UnavailableProfileClient(),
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

    final GoRouter router = GoRouter(
      initialLocation: AppRoutes.termsAcceptance,
      routes: <RouteBase>[
        GoRoute(
          path: AppRoutes.termsAcceptance,
          builder: (_, _) => const TermsAcceptanceRoute(),
        ),
        GoRoute(
          path: AppRoutes.login,
          builder: (_, _) => const Scaffold(body: Text('sign in')),
        ),
      ],
    );
    addTearDown(router.dispose);

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp.router(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          routerConfig: router,
          builder: (BuildContext context, Widget? child) => AnalyticsScope(
            service: AnalyticsService.disabled(),
            child: child!,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    final Finder signOut = find.widgetWithText(QButton, 'Sign out');
    await tester.ensureVisible(signOut);
    await tester.tap(signOut);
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
}

class _Terms implements TermsAcceptanceClient {
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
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
