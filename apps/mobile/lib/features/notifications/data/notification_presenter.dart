import 'package:mobile/features/notifications/data/push_gateway.dart';
import 'package:mobile/features/notifications/domain/push_payload.dart';

/// Raises an actual notification on the device (NOT-1, FR-NOT-03, `WN-149`).
///
/// **Separate from `PushGateway`, which decides.** The gateway answers *may this be shown,
/// and what may it say* — category preferences, quiet hours, lock-screen redaction — and
/// holds no Flutter import at all, because a terminated-state push is handled in a
/// background isolate with no `BuildContext`. This is the half that talks to the OS, and
/// keeping them apart is what lets every rule in FR-NOT-05 and FR-NOT-06 be tested without
/// a device.
abstract interface class NotificationPresenter {
  /// Shows [preview] for [payload]. The caller has already asked the gateway whether it may.
  Future<void> show(PushPayload payload, LockScreenPreview preview);

  /// Removes anything already showing for this payload — a message read elsewhere should
  /// not still be waiting on the lock screen.
  Future<void> dismiss(String payloadId);

  /// Removes every notification this app is showing. Called by the sign-out purge, so a
  /// shared handset shows the next account nothing from the previous one (FR-AU-05).
  Future<void> dismissAll();

  /// Payload strings of notifications the user tapped while the app was running
  /// (FR-NOT-03, `AC-F-05` foreground and background).
  ///
  /// **A stream rather than a callback** because the taps outlive any one screen: the user
  /// may be anywhere, or nowhere, when one arrives.
  Stream<String> get taps;

  /// The tap that launched the app from terminated, claimed once (`AC-F-05` terminated).
  ///
  /// Separate from [taps] because the platform does not deliver it as an event: it is
  /// state the app must go and ask for, and only the first asker may have it.
  Future<String?> takeLaunchTap();
}

/// The shipped implementation until a plugin is wired: does nothing, and says so.
///
/// **Silent rather than throwing.** A notification that cannot be raised is a missed
/// convenience; a throw would propagate into whatever produced the event — a socket
/// message, a background push — and turn a missing banner into a failed operation.
class UnavailableNotificationPresenter implements NotificationPresenter {
  const UnavailableNotificationPresenter();

  @override
  Future<void> show(PushPayload payload, LockScreenPreview preview) async {}

  @override
  Future<void> dismiss(String payloadId) async {}

  @override
  Future<void> dismissAll() async {}

  @override
  Stream<String> get taps => const Stream<String>.empty();

  @override
  Future<String?> takeLaunchTap() async => null;
}

/// Decides, then shows (`WN-149`).
///
/// `PushGateway` has had no caller since it was written: it could rule on a message and
/// nothing acted on the ruling. This is the join — the one place that asks whether a
/// message may be shown and then shows it, so the answer and the action cannot drift.
class PushDelivery {
  const PushDelivery({required this.gateway, required this.presenter});

  final PushGateway gateway;
  final NotificationPresenter presenter;

  /// Returns the decision, so a caller can record *why* nothing appeared.
  Future<PushDecision> deliver(
    PushPayload payload, {
    required DateTime at,
    required bool locked,
    required LockScreenPreview redacted,
  }) async {
    final PushDecision decision = await gateway.receive(
      payload,
      at: at,
      locked: locked,
      redacted: redacted,
    );

    // **The inbox is written either way, and the banner is not.** A notification suppressed
    // by quiet hours or a category the user turned off still belongs in the centre — it
    // happened, and FR-NOT-04 lists what happened. What FR-NOT-05 suppresses is the
    // interruption, not the record.
    if (decision.shouldDisplay) {
      await presenter.show(payload, decision.preview);
    }
    return decision;
  }
}
