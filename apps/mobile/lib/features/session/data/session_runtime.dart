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
  /// Stores the acknowledgement and returns proof that it was stored.
  ///
  /// **A value, not `void`.** WIR-17 makes the receipt the only key that starts recording,
  /// so an acknowledgement that was shown but never stored cannot be passed off as one
  /// that was. A boolean set by the screen would be exactly that mistake.
  Future<DisclosureReceipt> record({
    required String appointmentId,
    required DateTime acknowledgedAt,
    required String noticeVersion,
  });
}

/// Proof that a recording disclosure was acknowledged **and stored** (SEC-08).
///
/// Constructible only from this library, so nothing outside it can manufacture one — which
/// is what makes "recorded before recording proceeds" a property of the types rather than
/// of a caller's discipline.
class DisclosureReceipt {
  const DisclosureReceipt._({
    required this.appointmentId,
    required this.acknowledgedAt,
    required this.noticeVersion,
  });

  /// For an implementation that has genuinely stored the acknowledgement.
  factory DisclosureReceipt.stored({
    required String appointmentId,
    required DateTime acknowledgedAt,
    required String noticeVersion,
  }) => DisclosureReceipt._(
    appointmentId: appointmentId,
    acknowledgedAt: acknowledgedAt,
    noticeVersion: noticeVersion,
  );

  final String appointmentId;
  final DateTime acknowledgedAt;

  /// Which wording was agreed to. A consent to a notice nobody can identify is not
  /// auditable, which is the whole point of recording it (SEC-08).
  final String noticeVersion;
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
  Future<DisclosureReceipt> record({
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

  /// Messages typed in the session (`WN-205`).
  ///
  /// **A separate stream, because [SessionEvent] carries no payload.** It is an enum of
  /// things that happened; a message is a thing that happened *and* has words in it.
  /// Widening the enum to carry a body would make every existing listener handle a case
  /// that means nothing to it.
  Stream<SessionMessage> get chat;

  /// The appointment id of each document the booking client shared into a session
  /// (`appointments:meeting-document-added`, CON-10).
  ///
  /// **A separate stream for the same reason as [chat]:** [SessionEvent] carries no payload,
  /// and the receiver must tell its own appointment from another's, so the id travels.
  Stream<String> get documentAdded;

  /// A REN meeting's booked end moved (`session:meeting-time-block`, FLOW-4): the notary
  /// added a block. Carries ids, since this socket hears about other appointments too.
  Stream<MeetingTimeBlock> get meetingTimeBlocks;

  Future<void> connect(String roomName);
  Future<void> disconnect();
}

/// One in-session message (`SessionChatMessageSchema`).
class SessionMessage {
  const SessionMessage({
    required this.id,
    required this.senderId,
    required this.senderName,
    required this.body,
    required this.sentAt,
  });

  final String id;
  final String senderId;
  final String senderName;
  final String body;
  final DateTime sentAt;

  static SessionMessage? fromJson(Map<String, Object?> json) {
    final Object? id = json['id'];
    final Object? body = json['body'];
    if (id is! String || id.isEmpty) return null;
    if (body is! String || body.isEmpty) return null;
    return SessionMessage(
      id: id,
      senderId: json['senderUserId'] as String? ?? '',
      senderName: json['senderName'] as String? ?? '',
      body: body,
      // Falls back to the epoch rather than to "now": a message with an unreadable time
      // sorted as the newest would put itself above messages that came after it.
      sentAt:
          DateTime.tryParse(json['createdAt'] as String? ?? '') ??
          DateTime.fromMillisecondsSinceEpoch(0),
    );
  }
}

/// What the realtime channel reports.
enum SessionEvent {
  notaryJoined,
  notaryDropped,
  selfDropped,
  reconnected,
  sessionEnded,

  /// `session:recording-notice` said a recording started, or stopped.
  recordingStarted,
  recordingStopped,

  /// Something about signing moved (`WN-218`).
  ///
  /// **Carries no detail on purpose.** Whose turn it is, whether a signature landed and
  /// whether the notarial book has opened are all answers the server owns, and it answers
  /// them on routes the screen already calls. An event carrying its own copy of that state
  /// would be a second source of truth, stale by construction and racing the read that
  /// follows it — the shape `WN-206` and `WN-207` each cost a round on. This is a nudge to
  /// go and ask, and nothing more.
  ///
  /// Emitted for both `session:meeting-signing-updated` (the document order changed) and
  /// `session:enb-signing` (the book phase changed). They are one event here because the
  /// response to either is identical.
  signingChanged,
}

/// The shipped implementation: an empty stream, and connecting refuses.
class UnavailableSessionEvents implements SessionEvents {
  const UnavailableSessionEvents();

  @override
  Stream<SessionEvent> get events => const Stream<SessionEvent>.empty();

  @override
  Stream<SessionMessage> get chat => const Stream<SessionMessage>.empty();

  @override
  Stream<String> get documentAdded => const Stream<String>.empty();

  @override
  Stream<MeetingTimeBlock> get meetingTimeBlocks =>
      const Stream<MeetingTimeBlock>.empty();

  @override
  Future<void> connect(String roomName) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<void> disconnect() async {}
}

/// A REN meeting's new booked end, from `session:meeting-time-block` (FLOW-4).
class MeetingTimeBlock {
  const MeetingTimeBlock({
    required this.meetingEndsAt,
    this.appointmentId,
    this.sessionRoomId,
  });

  final DateTime meetingEndsAt;
  final String? appointmentId;
  final String? sessionRoomId;

  /// Null when the payload carries no readable end: there is nothing to move the clock to.
  static MeetingTimeBlock? fromJson(Object? data) {
    if (data is! Map) return null;
    final DateTime? endsAt = DateTime.tryParse(
      data['meetingEndsAt'] as String? ?? '',
    );
    if (endsAt == null) return null;
    final Object? appointmentId = data['appointmentId'];
    final Object? sessionRoomId = data['sessionRoomId'];
    return MeetingTimeBlock(
      meetingEndsAt: endsAt,
      appointmentId: appointmentId is String ? appointmentId : null,
      sessionRoomId: sessionRoomId is String ? sessionRoomId : null,
    );
  }

  /// Whether this is about the given session, by either id, as web matches it.
  bool isFor({String? appointmentId, String? sessionRoomId}) =>
      (sessionRoomId != null && this.sessionRoomId == sessionRoomId) ||
      (appointmentId != null && this.appointmentId == appointmentId);
}
