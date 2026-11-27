import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/biometric_unlock.dart';
import 'package:mobile/core/auth/device_biometric_unlock.dart';

/// `WN-143` — biometric unlock, wired to the platform.
void main() {
  group('AUTH1-T29 — an unlock that cannot run is absent, not broken', () {
    test(
      'availability is unsupported without a platform, never available',
      () async {
        // FR-AU-06 makes biometric unlock optional, so an app without it conforms. One that
        // offers a switch doing nothing does not — which is why the failure direction is
        // `unsupported` and never `available`.
        expect(
          await DeviceBiometricAuthenticator().availability(),
          BiometricAvailability.unsupported,
        );
      },
    );

    test('authenticate is false without a platform, never true', () async {
      // Cancelled, locked out, or no platform at all: every one of them is "not proven",
      // which is the only answer this may safely give.
      expect(
        await DeviceBiometricAuthenticator().authenticate(reason: 'x'),
        isFalse,
      );
    });
  });
}
