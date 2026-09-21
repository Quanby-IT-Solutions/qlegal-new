import 'package:permission_handler/permission_handler.dart' as ph;

import 'package:mobile/core/shell/draft_store.dart';
import 'package:mobile/features/onboarding/domain/camera_permission.dart';

/// The OS camera permission, for real (ONB-7 AC 3/4, SEC-10, INT-03).
///
/// **[UnavailableCameraPermission] was the only implementation, and nothing consumed it.**
/// ONB-7 built the pre-permission and denial-recovery screens and left the seam refusing
/// until "ONB-8 chooses a camera plugin". ONB-8 then chose one — `hyperkyc_flutter`, which
/// brings its own camera — and the provider's flow raises the OS dialog itself. So the
/// plugin arrived, the screens stayed unreachable, and SEC-10's "explanation before the
/// prompt" was satisfied by nothing: the first camera dialog a user ever saw came from
/// inside HyperVerge's full-screen flow, two taps after the last thing we said to them.
///
/// `permission_handler` is already a dependency for the lobby probes and notifications, so
/// this adds no package. It is deliberately **not** `MediaDeviceProbe`: that seam answers
/// "will a video call work?" and recovers by re-checking, where this one answers "may we
/// photograph an identity document?" and recovers through a pre-prompt. `lobby_probes.dart`
/// says so in its own class comment.
class DeviceCameraPermission implements CameraPermission {
  DeviceCameraPermission(this._store);

  /// Where the "we have asked" flag lives.
  ///
  /// Preferences rather than the vault, matching [DeviceNotificationPermission]: a boolean
  /// saying a dialog was shown identifies nobody, and SEC-02's argument is that the
  /// encrypted vault stays auditable only while it has few doors.
  final SecureKeyValueStore _store;

  /// Whether the system dialog has ever been raised **by us**.
  ///
  /// **Recorded, not inferred, because the platforms disagree** — the same trap
  /// `DeviceNotificationPermission` documents. iOS collapses "never asked" and "refused"
  /// into one `denied`, so a status read alone cannot tell them apart, and guessing is
  /// wrong in both directions: show the pre-prompt to someone whose one iOS prompt is
  /// already spent, or send someone who was never asked straight to a Settings screen with
  /// nothing on it to change. We are the only caller of [request], so we are the only
  /// component that knows.
  static const String _askedKey = 'onboarding.camera_os_prompt_shown';

  Future<bool> get _hasAsked async => await _store.read(_askedKey) == 'true';

  CameraPermissionStatus _map(
    ph.PermissionStatus status, {
    required bool asked,
  }) {
    if (status.isGranted || status.isLimited || status.isProvisional) {
      return CameraPermissionStatus.granted;
    }
    // The OS will not prompt again; only Settings can change it, which is what AC 4's
    // recovery route exists for.
    if (status.isPermanentlyDenied || status.isRestricted) {
      return CameraPermissionStatus.permanentlyDenied;
    }
    return asked
        ? CameraPermissionStatus.denied
        : CameraPermissionStatus.notRequested;
  }

  @override
  Future<CameraPermissionStatus> status() async {
    try {
      return _map(await ph.Permission.camera.status, asked: await _hasAsked);
    } on Object {
      // A platform that cannot answer reads as "never asked", which routes to the
      // pre-permission explanation. That is the safe end: the explanation is harmless to
      // show twice, where skipping it is the thing SEC-10 forbids.
      return CameraPermissionStatus.notRequested;
    }
  }

  @override
  Future<CameraPermissionStatus> request() async {
    try {
      // Written **before** the call, exactly as the notifications seam does and for the
      // same reason: if the dialog is on screen when the user swipes the app away, a flag
      // written afterwards never lands, and we would show the pre-prompt again to someone
      // whose one prompt is already spent.
      await _store.write(_askedKey, 'true');
      return _map(await ph.Permission.camera.request(), asked: true);
    } on Object {
      // Never `granted` on an error: a caller that reads this as permission would hand the
      // user to the KYC provider's camera flow and strand them in it.
      return CameraPermissionStatus.denied;
    }
  }

  @override
  Future<bool> openSettings() async {
    try {
      return await ph.openAppSettings();
    } on Object {
      // False keeps the instruction on screen rather than assuming the user is now looking
      // at Settings.
      return false;
    }
  }
}
