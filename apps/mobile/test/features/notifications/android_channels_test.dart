import 'dart:io';

import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/notifications/data/device_notification_presenter.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';

/// Records every channel the presenter creates.
class _FakeAndroid implements AndroidFlutterLocalNotificationsPlugin {
  final List<AndroidNotificationChannel> channels =
      <AndroidNotificationChannel>[];

  @override
  Future<void> createNotificationChannel(
    AndroidNotificationChannel notificationChannel,
  ) async => channels.add(notificationChannel);

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

/// A plugin that initialises and resolves to [android]; nothing else is exercised.
class _FakePlugin implements FlutterLocalNotificationsPlugin {
  _FakePlugin(this.android);
  final _FakeAndroid android;

  @override
  Future<bool?> initialize({
    required InitializationSettings settings,
    DidReceiveNotificationResponseCallback? onDidReceiveNotificationResponse,
    DidReceiveBackgroundNotificationResponseCallback?
    onDidReceiveBackgroundNotificationResponse,
  }) async => true;

  @override
  T? resolvePlatformSpecificImplementation<
    T extends FlutterLocalNotificationsPlatform
  >() => T == AndroidFlutterLocalNotificationsPlugin ? android as T : null;

  @override
  Future<void> cancel({required int id, String? tag}) async {}

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

/// NTF-15 — Android platform hygiene.
void main() {
  test(
    'NTF15-T01 all five channels are created up front, with the app\'s own names',
    () async {
      final AppL10n l10n = lookupAppL10n(AppLocale.english);
      final _FakeAndroid android = _FakeAndroid();
      final DeviceNotificationPresenter presenter = DeviceNotificationPresenter(
        permission: const UnavailableNotificationPermission(),
        channelNameOf: (NotificationCategory category) =>
            category.labelOf(l10n),
        plugin: _FakePlugin(android),
      );
      addTearDown(presenter.dispose);

      // Any first use: clearing a banner is the one with no other side effects.
      await presenter.dismiss('anything');

      expect(
        android.channels.map((AndroidNotificationChannel c) => c.id),
        <String>[
          for (final NotificationCategory category
              in NotificationCategory.values)
            'qlegal.${category.name}',
        ],
        reason: 'the ids are what a user\'s silenced channel is remembered by',
      );
      expect(android.channels.map((AndroidNotificationChannel c) => c.name), <
        String
      >[
        for (final NotificationCategory category in NotificationCategory.values)
          category.labelOf(l10n),
      ]);
      expect(android.channels, hasLength(5));
      expect(
        android.channels.every(
          (AndroidNotificationChannel c) => c.importance == Importance.high,
        ),
        isTrue,
      );

      // Once per process, not once per call.
      await presenter.dismiss('again');
      expect(android.channels, hasLength(5));
    },
  );

  test('NTF15-T02 the manifest declares only the permissions the app uses', () {
    final String manifest = File(
      'android/app/src/main/AndroidManifest.xml',
    ).readAsStringSync();
    final Set<String> declared = RegExp(
      r'<uses-permission\s+android:name="android\.permission\.([A-Z_]+)"',
    ).allMatches(manifest).map((RegExpMatch m) => m.group(1)!).toSet();

    expect(declared, <String>{
      'POST_NOTIFICATIONS',
      'CAMERA',
      'RECORD_AUDIO',
      'WAKE_LOCK',
      'FOREGROUND_SERVICE',
      'FOREGROUND_SERVICE_MEDIA_PROJECTION',
      // WIR-16 / `WN-282` — the lobby's jurisdiction check. Both, because the decision is
      // which country, and a user who grants only approximate location can still answer
      // it. Asked for in the lobby and nowhere else.
      'ACCESS_FINE_LOCATION',
      'ACCESS_COARSE_LOCATION',
      'USE_BIOMETRIC',
      'VIBRATE',
    });
    expect(declared, isNot(contains('SCHEDULE_EXACT_ALARM')));
    expect(declared, isNot(contains('RECEIVE_BOOT_COMPLETED')));
    expect(
      manifest.contains('Awesome Notifications:'),
      isFalse,
      reason: 'no permission is attributed to the removed plugin',
    );
  });

  test(
    'the release build keeps the notification icon the presenter names as a string',
    () {
      // Release resource shrinking removes a drawable nothing references at compile
      // time; this one is named only in DeviceNotificationPresenter.androidSettings, and
      // without it initialize() fails and no notification can exist in a release build.
      expect(
        DeviceNotificationPresenter.androidSettings.defaultIcon,
        '@drawable/ic_stat_notify',
      );
      final String keep = File(
        'android/app/src/main/res/raw/keep.xml',
      ).readAsStringSync();
      expect(keep, contains('tools:keep="@drawable/ic_stat_notify"'));
    },
  );
}
