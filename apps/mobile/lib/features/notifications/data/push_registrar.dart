import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';

/// The device's push registration (NOT-1, FR-NOT-01, INT-08).
///
/// **Two calls, not one.** FR-NOT-01 requires the token lifecycle to include
/// *de-registration on sign-out*, and a seam with only `register` is a seam whose
/// de-registration is somebody's good intention. [deregister] is part of the contract and
/// is wired into AUTH-1's `SignOutPurge`, so signing out cannot silently leave the device
/// receiving another person's notifications on a shared phone.
abstract interface class PushRegistrar {
  /// Obtains a token from FCM/APNs and hands it to the backend.
  ///
  /// Returns the token so the caller can persist it — de-registration needs to name the
  /// token being retired, and after sign-out the plugin may no longer be able to produce
  /// it.
  Future<String> register();

  /// Retires [token] on the backend and deletes it on the device.
  Future<void> deregister(String token);

  /// Called when the platform rotates the token (FR-NOT-01's "token lifecycle").
  Future<void> refresh(String token);
}

/// The shipped implementation: **refuses**.
///
/// `FCM_*` and `APNS_*` are unset — the ticket's own technical note calls the missing
/// configuration a week-1 coordination item, and Sec. 3.5 names backend event emission as
/// a gap. No push transport exists, so this cannot register a device.
///
/// It throws rather than returning a fake token. A no-op registrar would make every caller
/// believe the device is registered, and the failure would surface as "I never got the
/// notification" months later, from a user, in production. Risk R-24.
class UnavailablePushRegistrar implements PushRegistrar {
  const UnavailablePushRegistrar();

  @override
  Future<String> register() async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<void> deregister(String token) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<void> refresh(String token) async =>
      throw FailureMapper.of(FailureKind.unknown);
}
