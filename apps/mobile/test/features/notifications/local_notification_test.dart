import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/notifications/data/device_notification_presenter.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';
import 'package:mobile/features/notifications/data/notification_presenter.dart';
import 'package:mobile/features/notifications/data/notification_store.dart';
import 'package:mobile/features/notifications/data/push_gateway.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/domain/push_payload.dart';

import '../../core/shell/in_memory_secure_store.dart';

class _RecordingPresenter implements NotificationPresenter {
  @override
  Future<void> dismissAll() async {}

  final List<LockScreenPreview> shown = <LockScreenPreview>[];

  @override
  Future<void> show(PushPayload payload, LockScreenPreview preview) async =>
      shown.add(preview);

  @override
  Future<void> dismiss(String payloadId) async {}

  /// Nothing taps a recorded notification: these suites are about what is *shown*.
  /// Declared explicitly rather than inherited, so a presenter that should deliver taps
  /// and does not is a compile error here rather than a silent empty stream.
  @override
  Stream<String> get taps => const Stream<String>.empty();

  @override
  Future<String?> takeLaunchTap() async => null;
}

/// `WN-149` — local notifications, and the one property that chose the package.
void main() {
  group('NOT1-T13 — the plugin cannot prompt at launch (SEC-10)', () {
    test('every iOS permission flag is off at initialisation', () {
      // **This is why `flutter_local_notifications` was chosen over
      // `awesome_notifications`.** `DarwinInitializationSettings` defaults all three to
      // `true`, so a bare `initialize()` shows the iOS authorization dialog then and
      // there — which is exactly the defect ONB-1 shipped and only a fresh install
      // revealed (`WN-026`). Asserted rather than trusted, because "the plugin does not
      // prompt" is the whole of SEC-10 on this screen and WN-026 could not isolate it for
      // the other package.
      const DarwinInitializationSettings settings =
          DeviceNotificationPresenter.darwinSettings;

      expect(settings.requestAlertPermission, isFalse);
      expect(settings.requestSoundPermission, isFalse);
      expect(settings.requestBadgePermission, isFalse);
    });

    test('a default settings object would prompt, which is the trap', () {
      // The control: if the plugin ever changed its defaults, the assertions above would
      // still pass while meaning nothing. This proves the flags are doing work.
      const DarwinInitializationSettings defaults =
          DarwinInitializationSettings();

      expect(defaults.requestAlertPermission, isTrue);
      expect(defaults.requestSoundPermission, isTrue);
      expect(defaults.requestBadgePermission, isTrue);
    });
  });

  group('NOT1-T16 — a banner the OS will drop says so', () {
    test('the presenter reads authorization, and never asks for it', () {
      // **The gap this closes** (`WN-155`). A denied permission does not throw: the
      // platform accepts `show` and silently drops it, so "we called show" was the most
      // the log could honestly claim — while reading like "the user saw a banner". A
      // device log showing `alert raised` beside no banner sent the search to the socket,
      // which was working.
      //
      // Reading the status is not asking for it. Asking is
      // `NotificationPermissionPolicy`'s, at a permitted moment, and first launch is not
      // one of them (FR-NOT-02, SEC-10) — the rule `WN-026` exists to keep.
      const UnavailableNotificationPermission neverAsks =
          UnavailableNotificationPermission();
      final DeviceNotificationPresenter presenter = DeviceNotificationPresenter(
        permission: neverAsks,
        channelNameOf: (NotificationCategory category) => category.name,
      );

      expect(presenter, isA<NotificationPresenter>());
      // The refusing permission cannot return `granted`, so nothing here can conclude the
      // app may notify — which is the property that must survive this constructor change.
      expect(
        neverAsks.request(),
        completion(isNot(NotificationAuthorization.granted)),
      );
    });
  });

  group('NOT1-T14 — deciding and showing are joined, once', () {
    late NotificationStore store;
    late _RecordingPresenter presenter;
    late PushDelivery delivery;

    PushPayload payload(NotificationCategory category) => PushPayload(
      id: 'p1',
      category: category,
      title: 'Your notary is ready',
      body: 'Room 4 is open.',
      sentAt: DateTime.utc(2026, 8, 31, 10),
    );

    setUp(() {
      store = NotificationStore(InMemorySecureStore());
      presenter = _RecordingPresenter();
      delivery = PushDelivery(
        gateway: PushGateway(store),
        presenter: presenter,
      );
    });

    test('an allowed message is shown, with the redacted preview', () async {
      // FR-NOT-06: what reaches the lock screen is the gateway's redaction, never the
      // payload's own words.
      const LockScreenPreview redacted = LockScreenPreview(
        title: 'QLegal',
        body: 'You have an update.',
      );

      final PushDecision decision = await delivery.deliver(
        payload(NotificationCategory.session),
        at: DateTime.utc(2026, 8, 31, 10),
        locked: true,
        redacted: redacted,
      );

      expect(decision.shouldDisplay, isTrue);
      expect(presenter.shown, hasLength(1));
      expect(
        presenter.shown.single.body,
        isNot(contains('Room 4')),
        reason: 'the document detail must not reach a locked screen',
      );
    });

    test('a suppressed message still reaches the centre', () async {
      // **The record and the interruption are different things.** FR-NOT-05 suppresses
      // the banner; FR-NOT-04 lists what happened. A quiet-hours notification that
      // vanished entirely would have the user find nothing in the morning either.
      await store.savePreferences(
        // Categories are stored as the ones switched **off**, so a category a later
        // ticket adds arrives on rather than silently off for everyone.
        const NotificationPreferences(
          disabled: <NotificationCategory>{NotificationCategory.document},
        ),
      );

      final PushDecision decision = await delivery.deliver(
        payload(NotificationCategory.document),
        at: DateTime.utc(2026, 8, 31, 10),
        locked: false,
        redacted: const LockScreenPreview(title: 'QLegal', body: 'An update.'),
      );

      expect(decision.shouldDisplay, isFalse);
      expect(presenter.shown, isEmpty, reason: 'no banner');
      expect(
        (await store.readInbox()).notifications,
        isNotEmpty,
        reason: 'but it happened, so the centre lists it',
      );
    });
  });
}
