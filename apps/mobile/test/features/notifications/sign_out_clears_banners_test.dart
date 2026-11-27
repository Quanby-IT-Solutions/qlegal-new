import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/notifications/data/http_push_devices.dart';
import 'package:mobile/features/notifications/data/notification_presenter.dart';
import 'package:mobile/features/notifications/data/push_registrar.dart';
import 'package:mobile/features/notifications/domain/push_payload.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';

import '../../core/shell/in_memory_secure_store.dart';

class _RecordingPresenter implements NotificationPresenter {
  int cleared = 0;

  @override
  Future<void> show(PushPayload payload, LockScreenPreview preview) async {}

  @override
  Future<void> dismiss(String payloadId) async {}

  @override
  Future<void> dismissAll() async => cleared++;

  @override
  Stream<String> get taps => const Stream<String>.empty();

  @override
  Future<String?> takeLaunchTap() async => null;
}

/// NTF-19 row 26 — after sign-out the next person on a shared handset sees no banner for
/// the previous account. The purge cleared the inbox and left the OS notifications
/// showing, so "You have a new message" stayed in the shade of a signed-out device, and
/// tapping it opened the previous account's conversation path.
void main() {
  test('the sign-out purge clears every banner the app is showing', () async {
    final _RecordingPresenter presenter = _RecordingPresenter();
    final ProviderContainer c = ProviderContainer(
      overrides: [
        notificationStorageProvider.overrideWithValue(InMemorySecureStore()),
        pushTokenSourceProvider.overrideWithValue(
          const UnavailablePushTokenSource(),
        ),
        pushRegistrarProvider.overrideWithValue(
          const UnavailablePushRegistrar(),
        ),
        notificationPresenterProvider.overrideWithValue(presenter),
      ],
    );
    addTearDown(c.dispose);

    await c.read(pushRegistrationProvider.future);
    await c.read(pushRegistrationProvider.notifier).deregister();

    expect(presenter.cleared, 1);
  });
}
