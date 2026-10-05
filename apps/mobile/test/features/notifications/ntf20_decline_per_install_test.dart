import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/features/notifications/data/notification_permission.dart';
import 'package:mobile/features/notifications/data/notification_store.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

import '../../core/shell/in_memory_secure_store.dart';

class _NotAsked implements NotificationPermission {
  @override
  Future<NotificationAuthorization> status() async =>
      NotificationAuthorization.notDetermined;

  @override
  Future<NotificationAuthorization> request() async =>
      NotificationAuthorization.granted;

  @override
  Future<bool> openSettings() async => true;
}

/// NTF-20 — "Not now" belongs to this install. On iOS the secure store is the Keychain,
/// which outlives deleting the app, so a reinstall used to inherit the answer and never
/// offer notifications again.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  Future<ProviderContainer> containerWith(
    InMemorySecureStore vault,
    Map<String, Object> prefsValues,
  ) async {
    SharedPreferences.setMockInitialValues(prefsValues);
    final SharedPreferences prefs = await SharedPreferences.getInstance();
    final ProviderContainer c = ProviderContainer(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(prefs),
        notificationStorageProvider.overrideWithValue(vault),
        notificationPermissionProvider.overrideWithValue(_NotAsked()),
      ],
    );
    addTearDown(c.dispose);
    return c;
  }

  test(
    'a "Not now" left in the Keychain by a deleted install is not inherited',
    () async {
      // What a reinstall looks like on iOS: the Keychain still says declined, the app's own
      // preferences are new and empty.
      final InMemorySecureStore vault = InMemorySecureStore();
      await NotificationStore(vault).declinePrePrompt();
      final ProviderContainer c = await containerWith(
        vault,
        <String, Object>{},
      );

      final policy = await c.read(notificationPrePromptStateProvider.future);

      expect(policy.hasDeclinedPrePrompt, isFalse);
    },
  );

  test(
    '"Not now" in this install is still remembered on the next launch',
    () async {
      final InMemorySecureStore vault = InMemorySecureStore();
      final ProviderContainer first = await containerWith(
        vault,
        <String, Object>{},
      );
      await first.read(notificationPrePromptStateProvider.future);
      await first.read(notificationPrePromptStateProvider.notifier).decline();
      final SharedPreferences prefs = await SharedPreferences.getInstance();
      final Map<String, Object> kept = <String, Object>{
        for (final String key in prefs.getKeys()) key: prefs.get(key)!,
      };

      // A relaunch: same Keychain, same preferences.
      final ProviderContainer next = await containerWith(vault, kept);
      final policy = await next.read(notificationPrePromptStateProvider.future);

      expect(policy.hasDeclinedPrePrompt, isTrue);
    },
  );
}
