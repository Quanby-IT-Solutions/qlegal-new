import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// The way into sign-up from Login, and the stack behind it (WN-111, WN-112).
///
/// Since the auth redesign sign-up is one page: the landing page, the chooser and the
/// name/email stepper are gone, so Login opens the sign-up page directly.
void main() {
  late String source;

  String read(String path) => File(path)
      .readAsStringSync()
      .split('\n')
      .where((String line) => !line.trimLeft().startsWith('//'))
      .join('\n');

  setUpAll(() {
    source = read('lib/features/auth/presentation/screens/login_screen.dart');
  });

  test('both pieces of onboarding state are cleared before navigating', () {
    final int flag = source.indexOf('resetOnboarding()');
    final int resume = source.indexOf('clearAll()');
    final int go = source.indexOf('context.push(AppRoutes.signUp)');

    expect(flag, greaterThan(-1), reason: 'the redirect would undo the tap');
    expect(
      resume,
      greaterThan(-1),
      reason: 'a stale resume point hijacks a fresh signup',
    );
    expect(go, greaterThan(-1), reason: 'the tap must navigate');
    expect(flag, lessThan(go));
    expect(resume, lessThan(go));
  });

  test('backing out of sign-up returns to Login', () {
    expect(
      source,
      contains('context.push(AppRoutes.signUp)'),
      reason: 'a go here leaves sign-up with nothing behind it',
    );
    final String signUp = read(
      'lib/features/onboarding/presentation/screens/sign_up_route.dart',
    );
    expect(
      signUp,
      contains(
        'context.canPop() ? context.pop() : context.go(AppRoutes.login)',
      ),
      reason:
          '"Already have an account? Login" goes back to the Login below it',
    );
  });

  test('walking forward from sign-up keeps the stack', () {
    final String signUp = read(
      'lib/features/onboarding/presentation/screens/sign_up_route.dart',
    );
    expect(signUp, contains('destination == AppRoutes.identityIntro'));
    expect(
      signUp,
      contains('context.push(AppRoutes.verifyEmail)'),
      reason: 'sign_up_route.dart strands the backs after it',
    );
    expect(signUp, isNot(contains('context.go(AppRoutes.identityIntro)')));

    final String verifyEmail = read(
      'lib/features/onboarding/presentation/screens/verify_email_route.dart',
    );
    expect(verifyEmail, contains('destination == AppRoutes.identityIntro'));
    expect(
      verifyEmail,
      contains('context.push(destination)'),
      reason: 'verify_email_route.dart strands the backs after it',
    );
    expect(verifyEmail, isNot(contains('context.go(AppRoutes.identityIntro)')));
  });

  test(
    'finishing onboarding replaces the stack, so it cannot be reversed into',
    () {
      final String identity = File(
        'lib/features/onboarding/presentation/screens/identity_route.dart',
      ).readAsStringSync();
      expect(identity, contains('context.go(AppRoutes.onboardingSuccess)'));
    },
  );

  test('it opens the one sign-up page, with no chooser or landing page', () {
    expect(source.contains('AppRoutes.signUp'), isTrue);
    final String router = File(
      'lib/core/navigation/app_router.dart',
    ).readAsStringSync();
    for (final String gone in <String>[
      'AppRoutes.welcome',
      'AppRoutes.howItWorks',
      'AppRoutes.chooseOption',
      'AppRoutes.yourName',
      'AppRoutes.yourEmail',
    ]) {
      expect(router, isNot(contains(gone)), reason: gone);
    }
  });
}
