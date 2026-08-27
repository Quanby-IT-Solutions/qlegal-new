import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';

/// Keeps the screen awake for the duration of a session (VID-2, FR-VID-08).
///
/// **A seam rather than a plugin call, because the release matters as much as the
/// acquire.** A wake lock that outlives the session drains a phone in a pocket, and the
/// place that forgets to release it is always an early-return path. One object with two
/// methods makes the pairing reviewable.
abstract interface class WakeLock {
  Future<void> acquire();
  Future<void> release();
}

/// The shipped implementation: does nothing, and does not pretend otherwise.
///
/// No plugin is wired. **Deliberately silent rather than throwing**: a screen that dims is
/// a degraded session, not a failed one, and taking down a notarial act because the wake
/// lock is unavailable would be the cure being worse than the disease.
class UnavailableWakeLock implements WakeLock {
  const UnavailableWakeLock();

  @override
  Future<void> acquire() async {}

  @override
  Future<void> release() async {}
}

/// Records the recording disclosure acknowledgement (VID-2, FR-VID-09, SEC-08).
///
/// **The same shape ONB-7's consent uses**: purpose, timestamp, notice version. SEC-08
/// requires all three, and a session recording is consent under RA 10173 exactly as
/// identity verification is — so it is recorded the same way rather than as a boolean
/// somebody once set.
abstract interface class RecordingDisclosureRecorder {
  Future<void> record({
    required String appointmentId,
    required DateTime acknowledgedAt,
    required String noticeVersion,
  });
}

/// The shipped implementation: refuses.
///
/// **Refuses rather than no-ops, unlike the wake lock, and the difference is the point.**
/// A missing wake lock degrades a session; a consent that was never recorded is a
/// compliance gap that looks identical to one that was. If it cannot be stored, the app
/// must not proceed as though it had been.
class UnavailableRecordingDisclosureRecorder
    implements RecordingDisclosureRecorder {
  const UnavailableRecordingDisclosureRecorder();

  @override
  Future<void> record({
    required String appointmentId,
    required DateTime acknowledgedAt,
    required String noticeVersion,
  }) async => throw FailureMapper.of(FailureKind.unknown);
}

/// The realtime session channel (VID-2, INT-05).
///
/// The technical note names the Socket.IO `/events` namespace. **No client is wired**, and
/// no substitute is built: polling for session state would show a user a notary who left
/// two minutes ago, which in a legal proceeding is worse than showing nothing.
abstract interface class SessionEvents {
  /// Session-state changes: the other party joining or dropping, the notary ending it.
  Stream<SessionEvent> get events;

  Future<void> connect(String roomName);
  Future<void> disconnect();
}

/// What the realtime channel reports.
enum SessionEvent {
  notaryJoined,
  notaryDropped,
  selfDropped,
  reconnected,
  sessionEnded,
  signatureRequested,
}

/// The shipped implementation: an empty stream, and connecting refuses.
class UnavailableSessionEvents implements SessionEvents {
  const UnavailableSessionEvents();

  @override
  Stream<SessionEvent> get events => const Stream<SessionEvent>.empty();

  @override
  Future<void> connect(String roomName) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<void> disconnect() async {}
}
