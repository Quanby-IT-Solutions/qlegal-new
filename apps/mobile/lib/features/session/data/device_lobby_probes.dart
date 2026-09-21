import 'package:battery_plus/battery_plus.dart';
import 'package:permission_handler/permission_handler.dart' as ph;
import 'package:wakelock_plus/wakelock_plus.dart';

import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/data/session_runtime.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';

/// Camera and microphone, via the permission layer (VID-1, FR-VID-01, `WN-143`).
///
/// **Permission is not the same question as "does the camera work"**, and this only answers
/// the one it can. A granted permission on a device whose camera is held by another app
/// still fails at join time; the honest report is `passed` for "nothing is stopping us"
/// rather than a promise. What it must never do is report `passed` when permission is
/// refused, because that is the case the lobby exists to catch.
class DeviceMediaDeviceProbe implements MediaDeviceProbe {
  const DeviceMediaDeviceProbe();

  Future<CheckResult> _probe(
    ReadinessCheck check,
    ph.Permission permission,
  ) async {
    try {
      final ph.PermissionStatus status = await permission.status;
      if (status.isGranted || status.isLimited || status.isProvisional) {
        return CheckResult.passed(check);
      }
      if (status.isPermanentlyDenied || status.isRestricted) {
        return CheckResult(
          check: check,
          state: CheckState.failed,
          failure: CheckFailure.permissionDenied,
        );
      }
      // Not yet asked. **Not a failure**: the lobby asks for these in its own flow, and
      // reporting `failed` here would show a fix-it line for something the user has not
      // been given the chance to allow.
      return CheckResult.unknown(check);
    } on Object {
      return CheckResult.unknown(check);
    }
  }

  @override
  Future<CheckResult> camera() =>
      _probe(ReadinessCheck.camera, ph.Permission.camera);

  @override
  Future<CheckResult> microphone() =>
      _probe(ReadinessCheck.microphone, ph.Permission.microphone);

  @override
  Future<bool> openSettings() async {
    try {
      return await ph.openAppSettings();
    } on Object {
      return false;
    }
  }
}

/// Battery level, for the pre-session warning (VID-1, FR-VID-01, `WN-143`).
class DeviceBatteryProbe implements BatteryProbe {
  DeviceBatteryProbe({Battery? battery}) : _battery = battery ?? Battery();

  final Battery _battery;

  /// Below this, a ten-minute session is a real risk.
  ///
  /// Chosen rather than derived: the seam it replaces says "a ten-minute video call on a
  /// phone at 8% ends mid-session", and 20% is the conventional low-battery line both
  /// platforms already warn at — so the app agrees with the phone the user is holding
  /// instead of introducing a second opinion.
  static const int lowPercent = 20;

  @override
  Future<CheckResult> level() async {
    try {
      // **Charging passes at any level.** A phone on a charger at 5% will not die
      // mid-session, and warning about it is the false alarm that teaches people to
      // ignore the real one.
      final BatteryState state = await _battery.batteryState;
      if (state == BatteryState.charging || state == BatteryState.full) {
        return const CheckResult.passed(ReadinessCheck.battery);
      }

      final int percent = await _battery.batteryLevel;
      return percent >= lowPercent
          ? const CheckResult.passed(ReadinessCheck.battery)
          : const CheckResult(
              check: ReadinessCheck.battery,
              state: CheckState.failed,
              failure: CheckFailure.batteryLow,
            );
    } on Object {
      return const CheckResult.unknown(ReadinessCheck.battery);
    }
  }
}

/// Keeps the screen awake for a notarial session (VID-2, FR-VID-08, `WN-143`).
///
/// **Silent on failure, like the seam it replaces.** A session whose screen dims is a
/// nuisance; a session that refuses to start because a wake lock could not be taken is a
/// notarisation that did not happen. The wake lock is a comfort, not a precondition.
class DeviceWakeLock implements WakeLock {
  const DeviceWakeLock();

  @override
  Future<void> acquire() async {
    try {
      await WakelockPlus.enable();
    } on Object {
      // Deliberately swallowed — see the class note.
    }
  }

  @override
  Future<void> release() async {
    try {
      await WakelockPlus.disable();
    } on Object {
      // Deliberately swallowed. **Especially here**: a throw while releasing would leave
      // the screen pinned awake for the rest of the app's life, which is worse than the
      // problem it reports.
    }
  }
}
