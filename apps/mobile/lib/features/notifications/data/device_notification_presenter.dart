import 'dart:async';

import 'package:flutter_local_notifications/flutter_local_notifications.dart';

import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';
import 'package:mobile/features/notifications/data/notification_presenter.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/domain/push_payload.dart';

/// The device's own notification, via `flutter_local_notifications` (NOT-1, `WN-149`).
class DeviceNotificationPresenter implements NotificationPresenter {
  DeviceNotificationPresenter({
    required NotificationPermission permission,
    required String Function(NotificationCategory category) channelNameOf,
    FlutterLocalNotificationsPlugin? plugin,
  }) : _permission = permission,
       _channelNameOf = channelNameOf,
       _plugin = plugin ?? FlutterLocalNotificationsPlugin();

  /// The name Android's settings show for a category's channel (NTF-15): the same words
  /// as the app's own switch, in the app's language, rather than `document`.
  final String Function(NotificationCategory category) _channelNameOf;

  /// The Android channel id for [category]. Stable across releases: a channel the user
  /// has silenced is remembered by this id, and renaming it would quietly un-silence it.
  static String channelIdOf(NotificationCategory category) =>
      'qlegal.${category.name}';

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

  /// Broadcast: the router listens, and so may a test, without either excluding the other.
  final StreamController<String> _taps = StreamController<String>.broadcast();

  /// Claimed once. A second reader would re-navigate a user who has since gone elsewhere.
  bool _launchTapTaken = false;

  @override
  Stream<String> get taps => _taps.stream;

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

  /// **A dedicated monochrome icon, not the launcher icon** (`WN-157`).
  ///
  /// Android draws a notification's small icon from its **alpha channel alone** — every
  /// visible pixel is forced white and only the silhouette survives. Pointing it at
  /// `@mipmap/ic_launcher`, as this did, renders the full-colour mark as a solid white
  /// blob. `ic_stat_notify` is the same mark reduced to its silhouette, which is what the
  /// platform is going to draw either way.
  static const AndroidInitializationSettings androidSettings =
      AndroidInitializationSettings('@drawable/ic_stat_notify');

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
      // **The half this layer never had.** Without it a tap did nothing but raise the app:
      // the OS delivered the response, no one was listening, and `PendingDeepLink` — built
      // for exactly this — had no writer. Foreground and background taps arrive here;
      // terminated launches do not, and are read by [takeLaunchTap].
      onDidReceiveNotificationResponse: (NotificationResponse response) {
        final String? raw = response.payload;
        if (raw != null && raw.isNotEmpty && !_taps.isClosed) _taps.add(raw);
      },
    );
    await _createChannels();
    _ready = true;
  }

  /// Every category's channel, created together the first time this layer is used
  /// (NTF-15), so Android's settings list all five, under the app's own names, before
  /// the first notification of each kind ever arrives. Creating a channel never prompts.
  /// Null off Android, where there are no channels.
  ///
  /// Android lets an app rename a channel it created but never change what the user set
  /// on it, so this cannot override a channel the user has silenced. The app does not
  /// read that state back into its own switches either: the user's preference in the
  /// app is theirs, and is never rewritten from what the OS reports.
  Future<void> _createChannels() async {
    final AndroidFlutterLocalNotificationsPlugin? android = _plugin
        .resolvePlatformSpecificImplementation<
          AndroidFlutterLocalNotificationsPlugin
        >();
    if (android == null) return;
    for (final NotificationCategory category in NotificationCategory.values) {
      await android.createNotificationChannel(
        AndroidNotificationChannel(
          channelIdOf(category),
          _channelNameOf(category),
          importance: Importance.high,
        ),
      );
    }
  }

  /// One channel per category, so the OS-level controls match the app's own (FR-NOT-05).
  ///
  /// A single channel would let a user silence "your notary is ready" by silencing a
  /// document update, in Android's settings where this app cannot see it happen.
  AndroidNotificationDetails _androidFor(
    NotificationCategory category,
  ) => AndroidNotificationDetails(
    channelIdOf(category),
    _channelNameOf(category),
    importance: Importance.high,
    priority: Priority.high,
    // The one colour Android lets a notification carry: it tints the small icon and the
    // app name in the shade. FND-1's token, so the shade matches the app rather than
    // approximating it (`WN-157`).
    color: AppPalette.royalBlue,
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
        // Carries the route as well as the id: a terminated launch is resolved before
        // any store exists to look one up in (`PushPayload.tapPayload`).
        payload: payload.tapPayload,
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

  @override
  Future<void> dismissAll() async {
    try {
      await _ensureReady();
      await _plugin.cancelAll();
    } on Object {
      // As above.
    }
  }

  /// **Initialising to ask this is safe, and that is not an accident** (SEC-10, `WN-026`).
  ///
  /// `getNotificationAppLaunchDetails` needs the plugin initialised, and the rule is that
  /// nothing may touch this layer at startup because initialising used to mean prompting.
  /// It does not here: every flag in [darwinSettings] is false and a test asserts it, so
  /// `initialize` shows no dialog. This is still called from the app rather than from
  /// `main.dart`, so the rule holds by construction as well as in effect.
  @override
  Future<String?> takeLaunchTap() async {
    if (_launchTapTaken) return null;
    _launchTapTaken = true;
    try {
      await _ensureReady();
      final NotificationAppLaunchDetails? details = await _plugin
          .getNotificationAppLaunchDetails();
      if (details?.didNotificationLaunchApp != true) return null;
      final String? raw = details?.notificationResponse?.payload;
      return (raw == null || raw.isEmpty) ? null : raw;
    } on Object catch (error) {
      QDiagnostics.debugPrint(
        '[messages] could not read the launch tap: $error',
      );
      return null;
    }
  }

  /// Closes the tap sink. The presenter is app-lived, so this runs at provider disposal.
  void dispose() => _taps.close();
}
