import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/config/app_config.dart';

/// `WN-162` — the Google control was drawn on iOS in builds where it could not work.
void main() {
  const String server = '364893056857-example.apps.googleusercontent.com';
  const String ios = '364893056857-iosexample.apps.googleusercontent.com';

  bool gate({
    String serverClientId = server,
    String iosClientId = '',
    required bool apple,
  }) => AppConfig.isGoogleSignInConfiguredFor(
    serverClientId: serverClientId,
    iosClientId: iosClientId,
    isApplePlatform: apple,
  );

  group('WIR-26 — the control is offered only where it can complete', () {
    test('iOS needs its own client, not just the server one', () {
      expect(
        gate(apple: true),
        isFalse,
        reason:
            'iOS mints the id token with the iOS client and cannot fall back to '
            'the web one, so the server id alone draws a button that opens a '
            'sheet and fails — WN-089 all over again',
      );
    });

    test('iOS with both ids is offered', () {
      expect(gate(iosClientId: ios, apple: true), isTrue);
    });

    test('Android needs only the server client', () {
      expect(
        gate(apple: false),
        isTrue,
        reason:
            'Android passes the web client as serverClientId; its own OAuth '
            'client authorises the signing certificate and is never read by the '
            'app, so requiring one here would hide a control that works',
      );
    });

    test('nothing configured offers nothing, on either platform', () {
      expect(gate(serverClientId: '', apple: true), isFalse);
      expect(gate(serverClientId: '', apple: false), isFalse);
    });

    test('an unconfigured build is what this repository actually ships', () {
      expect(
        AppConfig.isGoogleSignInConfigured,
        isFalse,
        reason:
            'no dart-define is set in a test run, so the live getter must agree '
            'with the rule rather than only the extracted function being right',
      );
    });
  });
}
