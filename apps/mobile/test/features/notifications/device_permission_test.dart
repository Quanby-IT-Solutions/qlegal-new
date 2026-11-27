import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/notifications/data/device_notification_permission.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// `WN-141` — NOT-1's permission seam, made real.
void main() {
  late InMemorySecureStore store;
  late DeviceNotificationPermission permission;

  setUp(() {
    store = InMemorySecureStore();
    permission = DeviceNotificationPermission(store);
  });

  group('NOT1-T10 — "never asked" is recorded, not inferred', () {
    test('a fresh install has not shown the OS prompt', () async {
      // The platforms disagree about how to report it: iOS collapses not-determined and
      // refused into one `denied`, and Android 13 reports `denied` both before the first
      // ask and between asks. We are the only caller of `request`, so we are the one
      // component that knows — and the enum's `notDetermined` is load-bearing, because it
      // is the only state from which the prompt may still appear.
      expect(await store.read('notifications.os_prompt_shown'), isNull);
    });

    test('asking is recorded before the dialog, not after', () async {
      // A flag written after the call never lands if the user dismisses the app while the
      // system dialog is on screen — and we would then offer our pre-prompt again to
      // somebody whose one prompt is already spent.
      await permission.request();

      expect(
        await store.read('notifications.os_prompt_shown'),
        'true',
        reason: 'the ask must survive the process not surviving',
      );
    });
  });

  group('NOT1-T11 — a platform that cannot answer never says yes', () {
    test('status is unknown, never granted, with no platform behind it', () async {
      // In a test binding there is no plugin. `unknown` is what the policy already treats
      // as "do not ask"; the one answer that must never be invented here is `granted`,
      // because that is the one that would let the app believe it may send.
      final NotificationAuthorization status = await permission.status();

      expect(status, isNot(NotificationAuthorization.granted));
      expect(status, NotificationAuthorization.unknown);
    });

    test('request cannot return granted without a platform', () async {
      expect(
        await permission.request(),
        isNot(NotificationAuthorization.granted),
      );
    });

    test('openSettings reports failure rather than pretending', () async {
      expect(await permission.openSettings(), isFalse);
    });
  });

  group(
    'NOT1-T12 — the refusing implementation is still the no-plugin answer',
    () {
      test('it reports unknown and never prompts', () async {
        // Kept in the tree and kept tested: it is what a build without the plugin must do,
        // and `WN-026` is why that case has a name at all.
        const UnavailableNotificationPermission none =
            UnavailableNotificationPermission();

        expect(await none.status(), NotificationAuthorization.unknown);
        expect(await none.request(), NotificationAuthorization.unknown);
        expect(await none.openSettings(), isFalse);
      });
    },
  );
}
