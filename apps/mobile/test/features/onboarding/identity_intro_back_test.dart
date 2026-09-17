import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/onboarding/presentation/screens/identity_route.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

/// Screen 7's back control, which assumed everybody arrived through onboarding.
///
/// **Identity verification outlives onboarding.** The screen is reached forward from
/// screen 6 during first-run, and deliberately from Home or Settings by someone already
/// signed in whose identity is not verified — Google sign-in creates exactly that user,
/// because it establishes an account without verifying an ID. Back went to `verifyEmail`
/// either way, which dropped a signed-in user into the onboarding flow and, one more tap
/// back, into "What's your name" for an account they already had.
void main() {
  Future<void> pumpAndBack(WidgetTester tester) async {
    await tester.pumpAndSettle();
    final AppL10n l10n = AppL10n.of(
      tester.element(find.byType(IdentityIntroRoute)),
    );
    // Found by its accessible name, not its ink: the reference draws the control as an
    // arrow alone, and `showLabel` governs what is painted, never what is announced.
    final Finder back = find.bySemanticsLabel(l10n.commonBack);
    expect(back, findsOneWidget, reason: 'screen 7 must offer a way out');
    await tester.ensureVisible(back);
    await tester.pumpAndSettle();
    await tester.tap(back);
    await tester.pumpAndSettle();
  }

  testWidgets('pushed from elsewhere, back returns there', (
    WidgetTester tester,
  ) async {
    // Settings pushes this screen, so the stack already knows the answer — no guess is
    // needed, and a guess is what walked the user into onboarding.
    SharedPreferences.setMockInitialValues(<String, Object>{
      'onboarding_completed': true,
    });
    final SharedPreferences prefs = await SharedPreferences.getInstance();

    final GoRouter router = GoRouter(
      initialLocation: '/somewhere',
      routes: <RouteBase>[
        GoRoute(
          path: '/somewhere',
          builder: (BuildContext context, GoRouterState _) => Scaffold(
            body: Center(
              child: TextButton(
                onPressed: () => context.push(AppRoutes.identityIntro),
                child: const Text('came from here'),
              ),
            ),
          ),
        ),
        GoRoute(
          path: AppRoutes.identityIntro,
          builder: (BuildContext _, GoRouterState _) =>
              const IdentityIntroRoute(),
        ),
      ],
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
        child: MaterialApp.router(
          routerConfig: router,
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('came from here'));
    await tester.pumpAndSettle();

    await pumpAndBack(tester);
    expect(find.text('came from here'), findsOneWidget);
  });

  test('the Google shortcut is the exception, and screen 7 knows it', () {
    // The shortcut on screens 4 and 5 creates the account and jumps to screen 7, discarding
    // the stack deliberately — screens 4 to 6 are answered by Google. That leaves screen 7
    // with no stack, and its fallback decided where a signed-in user lands.
    //
    // `isOnboardingDone` could not tell this user from a first-run one: it is deliberately
    // never set from inside onboarding, so the shortcut user read as mid-first-run and was
    // sent to screen 6 — which redirects to "What's your email" when nothing is pending,
    // and from there back walked to screen 1.
    final String source = File(
      'lib/features/onboarding/presentation/screens/identity_route.dart',
    ).readAsStringSync();

    expect(
      source,
      contains('hasValidSessionProvider'),
      reason:
          'screen 7 must decide on whether an account exists, not on onboarding progress',
    );
    expect(
      source,
      isNot(contains('onboardingStateProvider')),
      reason:
          'that flag is never set from inside onboarding, so it cannot tell them apart',
    );
  });

  test('the identity flow never replaces the stack on its way through', () {
    // The reported bug in full: Settings -> intro -> capture -> back -> back walked the
    // user onto "What's your email" and from there backwards through the whole of
    // onboarding. Each step used `go`, so the stack was gone by the second back and the
    // fallback had to guess where the user had come from.
    //
    // Asserted against the source because the failure is structural — one `go` reinstated
    // anywhere in the chain reintroduces it, on a screen a widget test may not cover.
    final String source = File(
      'lib/features/onboarding/presentation/screens/identity_route.dart',
    ).readAsStringSync();

    for (final String replacing in <String>[
      'context.go(AppRoutes.identityIntro)',
      'context.go(AppRoutes.idCapture)',
    ]) {
      expect(
        source,
        isNot(contains(replacing)),
        reason:
            '`$replacing` replaces the stack, so back can no longer know where the user '
            'entered from. Push forward and use `_stepBack` to return.',
      );
    }

    // And the way in pushes, so there is a stack to pop.
    expect(source, contains('context.push(AppRoutes.idCapture)'));
  });
}
