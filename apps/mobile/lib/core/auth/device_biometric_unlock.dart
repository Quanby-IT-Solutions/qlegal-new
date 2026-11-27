import 'package:local_auth/local_auth.dart';

import 'package:mobile/core/auth/biometric_unlock.dart';

/// Biometric unlock, via the platform (FR-AU-06, `WN-143`).
///
/// `local_auth` is a set of instance methods with no side effects until one is called, so
/// nothing here can prompt at launch — the property `WN-026` and `WN-141` were both about.
class DeviceBiometricAuthenticator implements BiometricAuthenticator {
  DeviceBiometricAuthenticator({LocalAuthentication? platform})
    : _platform = platform ?? LocalAuthentication();

  final LocalAuthentication _platform;

  @override
  Future<BiometricAvailability> availability() async {
    try {
      // **Two questions, and the order matters.** `isDeviceSupported` asks whether the
      // hardware exists; `getAvailableBiometrics` asks whether the user has enrolled a
      // face or finger. A phone with a sensor and no enrolment is `notEnrolled` — the
      // toggle can be offered with an instruction — while a phone without one is
      // `unsupported` and the feature is simply absent (FR-AU-06 makes it optional).
      if (!await _platform.isDeviceSupported()) {
        return BiometricAvailability.unsupported;
      }
      final List<BiometricType> enrolled = await _platform
          .getAvailableBiometrics();
      return enrolled.isEmpty
          ? BiometricAvailability.notEnrolled
          : BiometricAvailability.available;
    } on Object {
      // A platform that cannot answer is `unsupported`, never `available`: the failure
      // that matters is offering an unlock that cannot run.
      return BiometricAvailability.unsupported;
    }
  }

  @override
  Future<bool> authenticate({required String reason}) async {
    try {
      return await _platform.authenticate(
        localizedReason: reason,
        // **Biometrics only.** The default is `false`, which lets a device PIN satisfy
        // this — and FR-AU-06's unlock is a convenience over a session the user already
        // holds. A PIN fallback would make the app's lock weaker than the phone's rather
        // than equal to it.
        biometricOnly: true,
        // Survives the OS prompt taking the app out of the foreground, which is what the
        // prompt does on both platforms.
        persistAcrossBackgrounding: true,
      );
    } on Object {
      // Cancelled, locked out, or no platform. All of them are "not proven", which is the
      // only answer this may safely give.
      return false;
    }
  }
}
