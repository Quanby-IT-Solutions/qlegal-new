import 'package:flutter/foundation.dart';

/// Whether the device can do it, and whether the user wants it.
enum BiometricAvailability {
  /// Hardware present and enrolled.
  available,

  /// Hardware present, nothing enrolled — offering the toggle would be offering something
  /// that cannot work.
  notEnrolled,

  /// No hardware.
  unsupported,
}

/// The platform call, behind an interface so the policy is testable without a device.
abstract interface class BiometricAuthenticator {
  Future<BiometricAvailability> availability();

  /// Prompts. Returns whether the user proved themselves.
  Future<bool> authenticate({required String reason});
}

/// The shipped authenticator until a platform plugin is chosen.
///
/// Reports [BiometricAvailability.unsupported], so the toggle is never offered and the
/// feature is simply absent rather than present-and-broken. FR-AU-06 makes biometric
/// unlock optional, so an app without it is a conforming app; one that offers a switch
/// that does nothing is not.
class UnavailableBiometricAuthenticator implements BiometricAuthenticator {
  const UnavailableBiometricAuthenticator();

  @override
  Future<BiometricAvailability> availability() async =>
      BiometricAvailability.unsupported;

  @override
  Future<bool> authenticate({required String reason}) async => false;
}

/// Optional biometric unlock (FR-AU-06).
///
/// FR-AU-06 constrains this more tightly than it first appears: **convenience-only,
/// default off, and never a substitute for notarial identity verification.** The third
/// clause is the one with teeth. A fingerprint proves the same person holds the phone; it
/// does not prove who they are to a notary, and an implementation that let it stand in for
/// ONB-8's ID capture or ONB-9's liveness check would be a legal defect wearing a
/// usability feature's clothes.
///
/// So this class unlocks **an existing local session** and can do nothing else. It has no
/// path to issuing one, and [isPermittedFor] refuses the notarial contexts by name.
@immutable
class BiometricUnlock {
  const BiometricUnlock({required this.authenticator, required this.isEnabled});

  final BiometricAuthenticator authenticator;

  /// **Default off** (FR-AU-06). Persisted by [BiometricPreference]; SET-1 surfaces it.
  final bool isEnabled;

  /// Purposes biometrics may never satisfy, whatever the user has enabled.
  ///
  /// Named rather than derived, because the whole risk is somebody later deciding that
  /// "the user already unlocked with Face ID" is good enough for a liveness check.
  static const Set<String> prohibitedPurposes = <String>{
    'identity_verification',
    'liveness_check',
    'notarial_session',
    'document_signing',
  };

  /// Whether biometrics may be used for [purpose].
  static bool isPermittedFor(String purpose) =>
      !prohibitedPurposes.contains(purpose);

  /// Whether the toggle should be shown at all.
  Future<bool> get canBeOffered async =>
      await authenticator.availability() == BiometricAvailability.available;

  /// Unlocks an existing session. Never issues one.
  ///
  /// Returns `false` when disabled, unavailable, or refused — and the caller's fallback
  /// is the ordinary sign-in path, which is why this can never be the only way in.
  Future<bool> unlock({required String reason, required String purpose}) async {
    assert(
      isPermittedFor(purpose),
      'FR-AU-06: biometric unlock is convenience-only and MUST NOT substitute for '
      'notarial identity verification. "$purpose" is one of the purposes it may never '
      'satisfy.',
    );
    if (!isEnabled) return false;
    if (!isPermittedFor(purpose)) return false;
    if (await authenticator.availability() != BiometricAvailability.available) {
      return false;
    }
    return authenticator.authenticate(reason: reason);
  }
}
