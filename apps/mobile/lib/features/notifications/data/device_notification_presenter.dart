import 'package:flutter_local_notifications/flutter_local_notifications.dart';

import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';
import 'package:mobile/features/notifications/data/notification_presenter.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/domain/push_payload.dart';

/// The device's own notification, via `flutter_local_notifications` (NOT-1, `WN-149`).
class DeviceNotificationPresenter implements NotificationPresenter {
  DeviceNotificationPresenter({
    required NotificationPermission permission,
    FlutterLocalNotificationsPlugin? plugin,
  }) : _permission = permission,
       _plugin = plugin ?? FlutterLocalNotificationsPlugin();

  /// Read only to **report** — never to decide (`WN-155`).
  ///
  /// Asking is `NotificationPermissionPolicy`'s, at a permitted moment. This presenter must
  /// not prompt and does not; it reads the status so a banner that will be dropped says so.
  /// **A denied permission does not throw**: the platform accepts `show` and silently drops
  /// it, so without this the only honest report is "we called show", which is what
  /// `[messages] alert raised` was actually saying while reading like "the user saw it".
  final NotificationPermission _permission;

  final FlutterLocalNotificationsPlugin _plugin;
  bool _ready = false;

  /// **Every permission flag is false, and that is the whole point** (SEC-10, `WN-026`).
  ///
  /// `DarwinInitializationSettings` defaults all three to `true`, so a bare `initialize()`
  /// shows the iOS authorization dialog then and there. That is exactly the defect ONB-1
  /// shipped and only a fresh install revealed: a system prompt over a blank first launch.
  /// Asking is `NotificationPermission`'s job, at a moment `NotificationPermissionPolicy`
  /// permits — and first launch is not one of them.
  ///
  /// Exposed as a constant so a test can assert it rather than trust it, which is the
  /// difference that decided this package over `awesome_notifications`.
  static const DarwinInitializationSettings darwinSettings =
      DarwinInitializationSettings(
        requestAlertPermission: false,
        requestSoundPermission: false,
        requestBadgePermission: false,
      );

  /// Android needs an icon that exists in the app's own resources.
  static const AndroidInitializationSettings androidSettings =
      AndroidInitializationSettings('@mipmap/ic_launcher');

  /// Initialised on first use, not at startup.
  ///
  /// Nothing in `main.dart` may touch this layer — that is the rule `WN-026` was written
  /// to establish, and a lazy `initialize()` keeps it true by construction rather than by
  /// everyone remembering where not to call it.
  Future<void> _ensureReady() async {
    if (_ready) return;
    await _plugin.initialize(
      settings: const InitializationSettings(
        android: androidSettings,
        iOS: darwinSettings,
        macOS: darwinSettings,
      ),
    );
    _ready = true;
  }

  /// One channel per category, so the OS-level controls match the app's own (FR-NOT-05).
  ///
  /// A single channel would let a user silence "your notary is ready" by silencing a
  /// document update, in Android's settings where this app cannot see it happen.
  AndroidNotificationDetails _androidFor(
    NotificationCategory category,
  ) => AndroidNotificationDetails(
    'qlegal.${category.name}',
    category.name,
    importance: Importance.high,
    priority: Priority.high,
    // FR-NOT-06: the banner carries the redacted preview, and nothing else. No big
    // text, no inbox style — both would expand to show more than the lock screen may.
    styleInformation: null,
  );

  @override
  Future<void> show(PushPayload payload, LockScreenPreview preview) async {
    try {
      await _ensureReady();

      final NotificationAuthorization auth = await _permission.status();
      if (auth != NotificationAuthorization.granted) {
        QDiagnostics.debugPrint(
          '[messages] the OS will drop this — notifications are ${auth.name}. '
          'Open the notifications tab and allow, which is the only route to the system '
          'dialog (FR-NOT-02).',
        );
      }

      await _plugin.show(
        id: payload.id.hashCode,
        title: preview.title,
        body: preview.body,
        notificationDetails: NotificationDetails(
          android: _androidFor(payload.category),
          iOS: const DarwinNotificationDetails(),
        ),
        payload: payload.id,
      );
      QDiagnostics.debugPrint('[messages] handed to the OS');
    } on Object catch (error) {
      // Still silent to the caller — a missing banner must not fail whatever produced the
      // event — but no longer silent to the log.
      QDiagnostics.debugPrint('[messages] could not present: $error');
    }
  }

  @override
  Future<void> dismiss(String payloadId) async {
    try {
      await _ensureReady();
      await _plugin.cancel(id: payloadId.hashCode);
    } on Object {
      // As above.
    }
  }
}
