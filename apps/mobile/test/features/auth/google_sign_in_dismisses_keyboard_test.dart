import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Signing in with Google left the keyboard on screen.
///
/// Tapping the Google button with the email or password field focused opened the native
/// account sheet over a still-focused field. After the exchange the screen navigated to
/// Home, which has no text field, so the keyboard stayed up with nothing to dismiss it —
/// the only way out was to focus a field on some other screen.
///
/// **Asserted against the source, not through the widget.** The Google button is drawn only
/// when `AppConfig.isGoogleSignInConfigured`, which reads `String.fromEnvironment` and is
/// therefore empty under `flutter test`; the control cannot be tapped in a test at all.
/// Same reason `WN121-T02` reads this file rather than pumping it.
void main() {
  group('the Google sign-in handler drops focus before the sheet opens', () {
    late String handler;

    setUpAll(() {
      final String source = File(
        'lib/features/auth/presentation/screens/login_screen.dart',
      ).readAsStringSync();
      final int start = source.indexOf('Future<void> _handleGoogleSignIn()');
      expect(start, isNot(-1), reason: '_handleGoogleSignIn was renamed');
      final int end = source.indexOf('\n  Future<', start + 1);
      handler = source.substring(start, end == -1 ? source.length : end);
    });

    test('focus is dropped at all', () {
      expect(
        handler.contains('primaryFocus?.unfocus()'),
        isTrue,
        reason:
            'nothing else in this feature unfocuses; if this goes, the bug returns',
      );
    });

    test(
      'it happens before Google is asked, so the cancel path is covered too',
      () {
        // Unfocusing beside `context.go` would fix only the successful sign-in. Backing out
        // of the account sheet returns to this screen, which has no more use for the
        // keyboard either, and that path never reaches the navigation.
        expect(
          handler.indexOf('primaryFocus?.unfocus()'),
          lessThan(handler.indexOf('.identify()')),
        );
      },
    );
  });
}
