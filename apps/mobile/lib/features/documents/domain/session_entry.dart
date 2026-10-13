import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/signing_plan.dart';
import 'package:mobile/features/session/domain/session_path.dart';

/// Where a live appointment actually takes the client (NPR-3).
///
/// **The branch mobile did not have.** Every `sessionLive` row opened the LiveKit lobby,
/// including a pure in-person notarisation that has no room to open. Web has always split
/// these: `sessionUsesVideoMeeting` sends remote and hybrid to the meeting, and
/// `sessionIsInPersonOnly` sends IEN to `/ien-sign`. Substituting one route for the other
/// is not a degraded experience — it is a client standing in an empty video room while
/// their notary waits in an office.
enum SessionEntry {
  /// Remote or hybrid: liveness, lobby readiness, then a LiveKit room.
  videoLobby,

  /// Pure in-person: no room, no lobby. The authorized IEN signing path, with the
  /// document and the signer role the server assigned.
  inPersonSigning,

  /// The server has not said which, so neither is opened.
  ///
  /// **Not a default to the lobby.** An unknown mode that guessed "video" is how a client
  /// reaches a room that was never created; the honest answer is to say the app cannot
  /// tell yet and refresh.
  unknown,
}

/// Which appointment a live row should actually open, and how (NPR-3).
///
/// A multi-signer REN can be one meeting everybody attends or several meetings one each,
/// and the difference is invisible from the row: both arrive as one booking with a parent
/// id and a list of children. The contract decides it —
/// `shouldSplitRenIntoChildMeetings` — and this is that rule, applied once so the list, the
/// lobby and any later detail surface cannot disagree about which room the client belongs
/// in.
class AppointmentEntry {
  const AppointmentEntry({
    required this.appointmentId,
    required this.entry,
    this.isParentShell = false,
  });

  /// The id to join. For a split REN this is the **child** meeting whose signer slot is
  /// this client's, never the parent.
  final String appointmentId;

  final SessionEntry entry;

  /// Whether the id above names a billing/registry parent rather than a room.
  ///
  /// **A parent shell is never joined.** It exists to carry the booking and the registry
  /// entry for a split REN; it has no meeting behind it, and opening it as though it did
  /// produces a join that cannot succeed.
  final bool isParentShell;

  /// Whether the client may be taken somewhere by this row at all.
  bool get isJoinable => entry != SessionEntry.unknown && !isParentShell;

  /// Resolves the branch from what the server said.
  ///
  /// [childAppointmentIds] is the parent's list of children; [selfAppointmentId] is the
  /// child the server says belongs to this client, where it named one. When the schedules
  /// are shared there is one meeting and the parent **is** the room, which is why a shared
  /// REN collapses to a single entry rather than one per signer.
  static AppointmentEntry resolve({
    required String appointmentId,
    required SessionMode? sessionMode,
    SigningPlan plan = const SigningPlan.unstated(),
    List<String> childAppointmentIds = const <String>[],
    String? selfAppointmentId,
    SignerAppearance? appearance,
  }) {
    // IEN-1: the same decision as the lobby and the notifications. A hybrid session whose
    // viewer appears in person used to read as video here.
    final SessionEntry entry = switch (sessionPathFor(
      sessionMode,
      appearance: appearance,
    )) {
      SessionPath.unknown => SessionEntry.unknown,
      SessionPath.videoLobby => SessionEntry.videoLobby,
      SessionPath.inPerson => SessionEntry.inPersonSigning,
    };

    // In-person never splits into child meetings: there is no room to split. The signing
    // path is the appointment's own.
    if (entry != SessionEntry.videoLobby) {
      return AppointmentEntry(appointmentId: appointmentId, entry: entry);
    }

    // **Shared schedule: one meeting.** `areSignerSchedulesShared` — the parent carries it,
    // and listing one entry per signer would show the same room three times.
    if (!plan.hasSplitSchedules) {
      return AppointmentEntry(appointmentId: appointmentId, entry: entry);
    }

    // **Split schedule: the client's own child.** The server names it where it can; where
    // it cannot, this is a parent shell and must not be joined as if it were a room.
    final String? child = (selfAppointmentId ?? '').isNotEmpty
        ? selfAppointmentId
        : null;
    if (child != null) {
      return AppointmentEntry(appointmentId: child, entry: entry);
    }
    return AppointmentEntry(
      appointmentId: appointmentId,
      entry: entry,
      // A split parent with no resolved child is a shell. Refusing here is what stops the
      // client joining the billing record; the surface re-reads instead of falling back.
      isParentShell: childAppointmentIds.isNotEmpty || plan.hasSplitSchedules,
    );
  }
}
