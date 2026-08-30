import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// `WN-111` — "Sign Up" on the sign-in screen did nothing.
///
/// A source contract: the ordering is the fix, and the failure it guards against is
/// invisible to a widget test — the redirect that undoes the navigation lives in the router,
/// not the screen.
void main() {
  test(
    'the sign-in screen clears the onboarding flag before opening screen 1',
    () {
      final String source =
          File('lib/features/auth/presentation/screens/login_screen.dart')
              .readAsStringSync()
              .split('\n')
              .where((String line) => !line.trimLeft().startsWith('//'))
              .join('\n');

      final int at = source.indexOf('resetOnboarding()');
      final int then = source.indexOf('context.go(AppRoutes.welcome)');

      expect(
        at,
        greaterThan(-1),
        reason: 'without this the tap is undone by the redirect',
      );
      expect(
        at,
        lessThan(then),
        reason:
            'the flag has to be cleared before the navigation, not after it',
      );
    },
  );
}
