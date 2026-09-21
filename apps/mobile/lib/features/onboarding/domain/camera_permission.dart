/// What the OS says about the camera (SEC-10, FR-ON-07 AC 3/4).
enum CameraPermissionStatus {
  /// Never asked. SEC-10 requires this to still be true when ONB-7 opens.
  notRequested,

  /// Granted — ONB-8 may proceed.
  granted,

  /// Refused, and can be asked again.
  denied,

  /// Refused permanently, or restricted by policy. The OS will not prompt again; only
  /// Settings can change it, which is why AC 4 requires a route there.
  permanentlyDenied,
}

/// The platform camera permission, behind an interface.
///
/// An interface for the same reason every other platform edge in this app is one: the
/// denial-recovery path is the part that matters and it must be testable without a device
/// that can deny anything.
abstract interface class CameraPermission {
  Future<CameraPermissionStatus> status();

  /// Prompts. **Only ever called after the consent screen** (SEC-10) — the pre-permission
  /// explanation is what precedes it, and ONB-7 is where that lives.
  Future<CameraPermissionStatus> request();

  /// Opens the OS settings page for this app. AC 4's "one-tap OS-settings route".
  Future<bool> openSettings();
}

/// The shipped implementation until ONB-8 chooses a camera plugin.
///
/// Reports [CameraPermissionStatus.notRequested] and prompts for nothing, so SEC-10 holds
/// by construction: there is no code path in the shipped app that can raise a camera
/// dialog. ONB-8 replaces it, and the pre-permission and recovery screens ONB-7 builds are
/// already waiting for it.
class UnavailableCameraPermission implements CameraPermission {
  const UnavailableCameraPermission();

  @override
  Future<CameraPermissionStatus> status() async =>
      CameraPermissionStatus.notRequested;

  @override
  Future<CameraPermissionStatus> request() async =>
      CameraPermissionStatus.notRequested;

  @override
  Future<bool> openSettings() async => false;
}
