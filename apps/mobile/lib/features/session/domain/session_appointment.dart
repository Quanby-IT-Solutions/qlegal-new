import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/session/domain/session_path.dart';

/// What the session needs to know about its appointment that the lobby check does not say
/// (CON-8).
///
/// **Read from `GET /appointments/{id}`, not from the lobby check.** The ticket preferred
/// adding `appointmentPurpose` to `LobbyCheckResultSchema`, which is one field on a call the
/// client already makes — but that is a backend change, and nothing reaches staging from
/// this branch until the backend is deployed separately. The appointment read already
/// exists, admits any participant (`assertAppointmentParticipantAccess`), and carries the
/// purpose, the scheduled time and the length (`AppointmentSchema`). A backend ticket asks
/// for the lobby field so this extra read can go later.
///
/// **Unknown reads as a notarisation.** A failed or absent read must never produce a
/// consultation presentation: the notarisation flow is the stricter one (it shows more
/// gates, not fewer), so that is the safe direction to fail in.
class SessionAppointment {
  const SessionAppointment({
    this.purpose = AppointmentPurpose.notarization,
    this.scheduledAt,
    this.durationMinutes,
    this.status,
    this.signerSlots = const <String, DateTime>{},
    this.sessionMode,
    this.clientAppearance,
    this.clientId,
    this.enpId,
  });

  /// What a failed or unreadable read resolves to.
  static const SessionAppointment unknown = SessionAppointment();

  final AppointmentPurpose purpose;
  final DateTime? scheduledAt;
  final int? durationMinutes;
  final String? status;

  /// When each signer is scheduled to sign, by role (`sessionSignerSlots`): `enp`,
  /// `principal` or `witness`. Empty when the booking names no per-signer time.
  final Map<String, DateTime> signerSlots;

  /// `sessionMode` (IEN-1); null when the read did not carry one.
  final SessionMode? sessionMode;

  /// `clientAppearanceMode`: the booking client's hybrid appearance. Null outside hybrid.
  final SignerAppearance? clientAppearance;

  /// The booking client and the notary, for naming the viewer's role and appearance.
  final String? clientId;
  final String? enpId;

  /// The viewer's appearance in a hybrid session: the booking client's own, otherwise
  /// unstated (web: `viewerIsHybridIenBookingClient` compares the viewer with `clientId`).
  SignerAppearance? appearanceOf(String? viewerUserId) =>
      viewerUserId != null && viewerUserId == clientId
      ? clientAppearance
      : null;

  /// Where [viewerUserId] is taken: the one decision every entry to the lobby asks.
  SessionPath pathFor(String? viewerUserId) =>
      sessionPathFor(sessionMode, appearance: appearanceOf(viewerUserId));

  /// The signer role the in-person page opens as: web's `resolveIenSignPathFromLobby`.
  String signerRoleOf(String? viewerUserId) {
    if (viewerUserId != null && viewerUserId == enpId) return 'enp';
    if (viewerUserId != null && viewerUserId == clientId) return 'principal';
    return 'witness';
  }

  /// How long before a signer's slot the in-person sign page opens. The server's own
  /// rule (`ien_sign_schedule_not_open`); the page asks again on the server when it opens.
  static const Duration signingOpensEarly = Duration(minutes: 15);

  /// When [role] may start signing in person, or null when no time is known.
  ///
  /// The signer's own slot first, the appointment's time otherwise -- the order web uses
  /// (`ien-sign-route-entry.tsx`). Null reads as "open": a booking with no time cannot be
  /// locked behind one.
  DateTime? signingOpensAt(String role) {
    final DateTime? at = signerSlots[role] ?? scheduledAt;
    return at?.subtract(signingOpensEarly);
  }

  bool get isConsultation => purpose == AppointmentPurpose.consultation;

  /// When the scheduled window ends: `scheduledAt + durationMinutes`.
  DateTime? get windowClosesAt => switch ((scheduledAt, durationMinutes)) {
    (final DateTime at, final int minutes) => at.add(
      Duration(minutes: minutes),
    ),
    _ => null,
  };

  /// Whether a confirmed consultation may still be started (CON-11).
  ///
  /// **Transcribed from `computeCanStart`** (`apps/backend/src/modules/v1/appointments/lib/
  /// compute-can-start.ts`): a consultation may start any time after it is confirmed until
  /// `scheduledAt + durationMinutes` — there is no lead-minutes rule for it, unlike a
  /// notarisation. The end is exclusive (`t >= endMs` is closed). False for a notarisation:
  /// its window is the server's, read as `canStart`, and is not modelled here.
  bool consultationCanStart(DateTime now) =>
      isConsultation &&
      status == 'confirmed' &&
      windowClosesAt != null &&
      now.isBefore(windowClosesAt!);

  /// Whether a confirmed consultation's window has closed without it being started.
  bool consultationWindowClosed(DateTime now) =>
      isConsultation &&
      status == 'confirmed' &&
      windowClosesAt != null &&
      !now.isBefore(windowClosesAt!);

  /// Parses `AppointmentSchema`; an unrecognised purpose is a notarisation
  /// ([AppointmentPurpose.fromWire]), never an error.
  static SessionAppointment fromJson(Map<String, Object?> json) {
    final Object? scheduled = json['scheduledAt'];
    final Object? minutes = json['durationMinutes'];
    final Object? status = json['status'];
    final Object? slots = json['sessionSignerSlots'];
    final Map<String, DateTime> signerSlots = <String, DateTime>{
      if (slots is List)
        for (final Object? slot in slots)
          if (slot is Map<String, Object?> &&
              slot['role'] is String &&
              slot['scheduledAt'] is String &&
              DateTime.tryParse(slot['scheduledAt']! as String) != null)
            slot['role']! as String: DateTime.parse(
              slot['scheduledAt']! as String,
            ),
    };
    return SessionAppointment(
      signerSlots: signerSlots,
      sessionMode: SessionMode.fromWire(
        json['sessionMode'] is String ? json['sessionMode']! as String : null,
      ),
      clientAppearance: SignerAppearance.fromWire(json['clientAppearanceMode']),
      clientId: json['clientId'] is String ? json['clientId']! as String : null,
      enpId: json['enpId'] is String ? json['enpId']! as String : null,
      purpose: AppointmentPurpose.fromWire(
        json['appointmentPurpose'] is String
            ? json['appointmentPurpose']! as String
            : null,
      ),
      scheduledAt: scheduled is String ? DateTime.tryParse(scheduled) : null,
      durationMinutes: minutes is num ? minutes.toInt() : null,
      status: status is String ? status : null,
    );
  }
}
