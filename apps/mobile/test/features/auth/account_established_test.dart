import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/route_decision.dart';

/// `WN-121` — signing out sent the user to Welcome as though the app were new.
///
/// `hasCompletedOnboarding` was set only at Annex A screen 10, so anyone who **signed in**
/// rather than onboarding — a reinstall, a second device, a returning user — never set it.
/// After sign-out the rules read that as a first run.
void main() {
  String? go(String at, {required bool done, required bool session}) =>
      RouteRules.resolve(
        location: at,
        isOnboardingDone: done,
        hasSession: session,
        resume: null,
        resumeApplied: true,
      ).redirect;

  group('WN121-T01 — signing out leads to sign-in, not to Welcome', () {
    test('the flag is what decides it', () {
      // Unset, a signed-out user is a new user and the rules start them at the beginning.
      // That is correct *for a new user*, and was being applied to someone who had just
      // been signed in.
      expect(
        go(AppRoutes.home, done: false, session: false),
        // Login since the auth redesign removed the landing page; the flag still
        // decides whether sign-up's resume rules apply.
        AppRoutes.login,
      );
      // Set, they are offered the way back in.
      expect(go(AppRoutes.home, done: true, session: false), AppRoutes.login);
    });
  });

  group('WN121-T02 — every way in records that the device has an account', () {
    late String loginScreen;
    late String codeRoute;

    String read(String path) => File(path)
        .readAsStringSync()
        .split('\n')
        .where((String line) => !line.trimLeft().startsWith('//'))
        .join('\n');

    setUpAll(() {
      loginScreen = read(
        'lib/features/auth/presentation/screens/login_screen.dart',
      );
      codeRoute = read(
        'lib/features/auth/presentation/screens/sign_in_code_route.dart',
      );
    });

    test('password and Google sign-in, on the sign-in screen', () {
      // Two adopt sites on this screen: the password form and the Google exchange.
      expect(
        'markAccountEstablished'.allMatches(loginScreen).length,
        2,
        reason:
            'a way in that does not record it sends the user to Welcome on sign-out',
      );
    });

    test('the one-time code route', () {
      expect(codeRoute.contains('markAccountEstablished'), isTrue);
    });

    test('and onboarding does not, or it would eject the user mid-flow', () {
      // ONB-5 and ONB-6 adopt a session *during* Annex A. Marking there would make rule 2
      // sweep the user off the flow between screens 6 and 7; ONB-10 sets it for them.
      for (final String path in <String>[
        'lib/features/onboarding/presentation/screens/sign_up_route.dart',
        'lib/features/onboarding/presentation/screens/verify_email_route.dart',
        'lib/features/onboarding/data/google_onboarding_shortcut.dart',
      ]) {
        expect(
          read(path).contains('markAccountEstablished'),
          isFalse,
          reason: '$path would eject the user from onboarding',
        );
      }
    });
  });
}
