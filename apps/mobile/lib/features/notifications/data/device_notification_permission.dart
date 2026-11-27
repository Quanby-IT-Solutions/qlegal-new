import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:permission_handler/permission_handler.dart' as ph;

import 'package:mobile/core/shell/draft_store.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';

/// The OS permission, for real (NOT-1, FR-NOT-02, SEC-10, `WN-141`).
///
/// **`permission_handler` has no constructor to misuse**, which is why it is this package
/// and not another. `WN-026` records what went wrong last time: `awesome_notifications` was
/// removed at ONB-1 because merely *registering* it prompted for iOS authorization — its
/// constructor syncs the app badge and a badge needs that permission — putting a system
/// dialog over a blank first-launch screen, which SEC-10 and ONB-1's third criterion both
/// forbid. This package exposes static calls that do nothing until one is made, so the
/// "never on first launch" rule is a property of the API rather than of everyone's restraint.
///
/// The moment is still `NotificationPermissionPolicy`'s to decide; this only obeys.
class DeviceNotificationPermission implements NotificationPermission {
  DeviceNotificationPermission(
    this._store, {
    Future<bool?> Function()? openNotificationSettings,
    Future<bool> Function()? openAppSettings,
  }) : _openNotificationSettings =
           openNotificationSettings ??
           FlutterLocalNotificationsPlugin().openAppNotificationSettings,
       _openAppSettings = openAppSettings ?? ph.openAppSettings;

  final SecureKeyValueStore _store;

  /// The app's own notification settings (NTF-21): Android's app notification page,
  /// iOS 15.4+'s Notifications page for the app. The plugin falls back to the app page
  /// itself where the OS has no such screen, and reports false when nothing opened.
  final Future<bool?> Function() _openNotificationSettings;

  /// The app's general settings page, for when the notification page could not open.
  final Future<bool> Function() _openAppSettings;

  /// Whether the system dialog has ever been shown **by us**.
  ///
  /// **Recorded rather than inferred, because the platforms disagree.** The enum's
  /// `notDetermined` means "never asked — the prompt may still appear", and neither
  /// platform reports that cleanly through this package: iOS collapses not-determined and
  /// refused into one `denied`, and Android 13 reports `denied` both before the first ask
  /// and between asks. Guessing either way is wrong somewhere — showing our pre-prompt to
  /// someone whose prompt is spent, or never asking someone who was never asked. We are
  /// the only caller of `request`, so we are the one component that actually knows.
  static const String _askedKey = 'notifications.os_prompt_shown';

  Future<bool> get _hasAsked async => await _store.read(_askedKey) == 'true';

  NotificationAuthorization _map(
    ph.PermissionStatus status, {
    required bool asked,
  }) {
    if (status.isGranted || status.isProvisional || status.isLimited) {
      return NotificationAuthorization.granted;
    }
    // Unrecoverable in-app on both platforms: the one prompt has been spent.
    if (status.isPermanentlyDenied || status.isRestricted) {
      return NotificationAuthorization.denied;
    }
    return asked
        ? NotificationAuthorization.denied
        : NotificationAuthorization.notDetermined;
  }

  @override
  Future<NotificationAuthorization> status() async {
    try {
      return _map(
        await ph.Permission.notification.status,
        asked: await _hasAsked,
      );
    } on Object {
      // A platform that cannot answer is `unknown`, which the policy already treats as
      // "do not ask" — never as permission to send.
      return NotificationAuthorization.unknown;
    }
  }

  @override
  Future<NotificationAuthorization> request() async {
    try {
      // Written **before** the call, not after. If the prompt is shown and the process is
      // killed while it is on screen — which is exactly what a user does by dismissing the
      // app — a flag written afterwards never lands, and we would offer the pre-prompt
      // again to someone who has already spent their one prompt.
      await _store.write(_askedKey, 'true');
      return _map(await ph.Permission.notification.request(), asked: true);
    } on Object {
      return NotificationAuthorization.unknown;
    }
  }

  @override
  Future<bool> openSettings() async {
    // NTF-21: the general app page is App info on Android, one tap short of the switch
    // the blocked notice exists to reach. Try the notification page first.
    try {
      if (await _openNotificationSettings() ?? false) return true;
    } on Object {
      // Fall through to the app page: a settings shortcut is not worth an error.
    }
    try {
      return await _openAppSettings();
    } on Object {
      return false;
    }
  }
}
