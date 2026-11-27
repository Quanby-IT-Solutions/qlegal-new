import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// `WN-111`, `WN-112` — "Sign Up" on the sign-in screen.
///
/// A source contract: what this guards is an *ordering* and a *destination*, and the thing
/// that breaks it — the router's redirect — lives outside the screen, so no widget test
/// spans both halves.
void main() {
  late String source;

  setUpAll(() {
    source = File('lib/features/auth/presentation/screens/login_screen.dart')
        .readAsStringSync()
        .split('\n')
        .where((String line) => !line.trimLeft().startsWith('//'))
        .join('\n');
  });

  test('both pieces of onboarding state are cleared before navigating', () {
    // `hasCompletedOnboarding` is a device flag and is set for anyone on this screen, so
    // without clearing it the redirect undoes the navigation (`WN-111`). The resume point
    // is separate and survives that reset — left alone, it jumps a fresh signup to the
    // previous account's furthest step.
    final int flag = source.indexOf('resetOnboarding()');
    final int resume = source.indexOf('clearAll()');
    // Pushed rather than `go`, so backing out of screen 3 returns to sign-in instead of
    // walking to screen 1's "Let's get started" — see `stepBack`. The ordering this test
    // exists for is unchanged: both pieces of state must be cleared first either way.
    final int go = source.indexOf('context.push(AppRoutes.chooseOption)');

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

  test('backing out of sign-up returns to sign-in, not to screen 1', () {
    // Screen 1 is for people opening the app for the first time. Somebody who tapped
    // "Sign Up" on the sign-in screen has already found it — `WN-112` is that reasoning
    // applied to the way in, and it has to hold on the way out too.
    //
    // Structural, because the guarantee is the pair: this screen must push, and screen 3
    // must step back rather than name screen 2. Either one reverted brings the walk back.
    expect(
      source,
      contains('context.push(AppRoutes.chooseOption)'),
      reason: 'a `go` here leaves screen 3 with nothing behind it',
    );

    final String router = File(
      'lib/core/navigation/app_router.dart',
    ).readAsStringSync();
    expect(
      router,
      contains('stepBack(context, AppRoutes.howItWorks)'),
      reason:
          "screen 3's back must use the stack when there is one, or it walks to screen 1",
    );
  });

  test('walking forward through onboarding keeps the stack', () {
    // **A forward step that replaces the stack undoes the fix behind it.** After sign-up
    // pushed screen 3, `chooseOption -> yourName` still used `go`, which threw away both
    // screen 3 and the sign-in screen under it — so one step forward and one back put the
    // user on screen 2, and the next tap on screen 1's "Let's get started".
    //
    // Every link between screens 1 and 7 must push. The terminal ones must not, and are
    // asserted separately below.
    final String router = File(
      'lib/core/navigation/app_router.dart',
    ).readAsStringSync();
    for (final String forward in <String>[
      'context.push(AppRoutes.howItWorks)',
      'context.push(AppRoutes.chooseOption)',
      'context.push(AppRoutes.yourName)',
    ]) {
      expect(
        router,
        contains(forward),
        reason: 'a `go` here strands every back after it',
      );
    }

    for (final (String file, String forward) in <(String, String)>[
      ('your_name_route.dart', 'context.push(AppRoutes.yourEmail)'),
    ]) {
      final String source = File(
        'lib/features/onboarding/presentation/screens/$file',
      ).readAsStringSync();
      expect(
        source,
        contains(forward),
        reason: '$file strands the backs after it',
      );
    }

    // **Screen 5 asks for the code again** (PAL-111, reversing CON-DEV-10): a phone
    // sign-up starts with its address unconfirmed. The destination rule is still resolved
    // here, so "just exploring" can leave Annex A, but the way on to identity now goes
    // through Verify email and is pushed, so Back still walks the signup screens.
    final String yourEmail = File(
      'lib/features/onboarding/presentation/screens/your_email_route.dart',
    ).readAsStringSync();
    expect(yourEmail, contains('destination == AppRoutes.identityIntro'));
    expect(
      yourEmail,
      contains('context.push(AppRoutes.verifyEmail)'),
      reason: 'your_email_route.dart strands the backs after it',
    );
    expect(yourEmail, isNot(contains('context.go(AppRoutes.identityIntro)')));

    // **Screen 6's destination is computed now, so the literal moved** (`QA-ONB-2` AC 2).
    // "Just exploring" defers identity verification, so this screen leads either to screen
    // 7 or out of Annex A altogether, and the push-or-replace choice follows the
    // destination instead of being fixed. The guarantee this test exists for is unchanged
    // and still asserted below: the way on to screen 7 pushes, so screens 1 to 6 stay
    // under it, and the way out replaces, so Back cannot walk into a signup form for an
    // account that already exists.
    final String verifyEmail = File(
      'lib/features/onboarding/presentation/screens/verify_email_route.dart',
    ).readAsStringSync();
    expect(
      verifyEmail,
      contains('destination == AppRoutes.identityIntro'),
      reason: 'screen 7 must still be a destination this screen can choose',
    );
    expect(
      verifyEmail,
      contains('context.push(destination)'),
      reason: 'verify_email_route.dart strands the backs after it',
    );
    expect(
      verifyEmail,
      isNot(contains('context.go(AppRoutes.identityIntro)')),
      reason: 'a `go` onto screen 7 throws away screens 1 to 6',
    );
  });

  test(
    'finishing onboarding replaces the stack, so it cannot be reversed into',
    () {
      // The counterweight to the rule above. Screen 10 is an ending: a pushed success screen
      // would leave ID capture one swipe behind it, on a flow the user has completed.
      final String identity = File(
        'lib/features/onboarding/presentation/screens/identity_route.dart',
      ).readAsStringSync();
      expect(identity, contains('context.go(AppRoutes.onboardingSuccess)'));
    },
  );

  test('it opens screen 3, the earliest screen it can', () {
    // Screens 1 and 2 are orientation, and this user has already found the app. Screen 3
    // cannot be skipped: its intent decides whether identity verification happens at all,
    // and where screen 10 hands off (`WN-112`).
    expect(source.contains('AppRoutes.chooseOption'), isTrue);
    expect(
      source.contains('context.go(AppRoutes.welcome)'),
      isFalse,
      reason: 'screen 1 re-introduces an app the user has already found',
    );
  });
}
