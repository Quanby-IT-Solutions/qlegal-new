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
    final int go = source.indexOf('context.go(AppRoutes.chooseOption)');

    expect(flag, greaterThan(-1), reason: 'the redirect would undo the tap');
    expect(
      resume,
      greaterThan(-1),
      reason: 'a stale resume point hijacks a fresh signup',
    );
    expect(flag, lessThan(go));
    expect(resume, lessThan(go));
  });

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
