import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/notifications/data/device_notification_permission.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// NTF-21 — "Open settings" goes to the app's notification settings, not its general
/// page. On Android the general page is App info, one tap short of the switch the notice
/// is there to reach.
void main() {
  late List<String> opened;

  DeviceNotificationPermission permission({
    required Future<bool?> Function() notificationSettings,
  }) => DeviceNotificationPermission(
    InMemorySecureStore(),
    openNotificationSettings: () {
      opened.add('notifications');
      return notificationSettings();
    },
    openAppSettings: () async {
      opened.add('app');
      return true;
    },
  );

  setUp(() => opened = <String>[]);

  test('opens the notification settings page when the OS has one', () async {
    final bool result = await permission(
      notificationSettings: () async => true,
    ).openSettings();

    expect(result, isTrue);
    expect(opened, <String>['notifications']);
  });

  test('falls back to the app page when the OS could not open it', () async {
    final bool result = await permission(
      notificationSettings: () async => false,
    ).openSettings();

    expect(result, isTrue);
    expect(opened, <String>['notifications', 'app']);
  });

  test('falls back when the plugin throws', () async {
    final bool result = await permission(
      notificationSettings: () async => throw StateError('no plugin'),
    ).openSettings();

    expect(result, isTrue);
    expect(opened, <String>['notifications', 'app']);
  });
}
