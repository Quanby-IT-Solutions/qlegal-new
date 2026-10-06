import 'package:mobile/features/request/domain/appointment_purpose.dart';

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
  });

  /// What a failed or unreadable read resolves to.
  static const SessionAppointment unknown = SessionAppointment();

  final AppointmentPurpose purpose;
  final DateTime? scheduledAt;
  final int? durationMinutes;
  final String? status;

  bool get isConsultation => purpose == AppointmentPurpose.consultation;

  /// Parses `AppointmentSchema`; an unrecognised purpose is a notarisation
  /// ([AppointmentPurpose.fromWire]), never an error.
  static SessionAppointment fromJson(Map<String, Object?> json) {
    final Object? scheduled = json['scheduledAt'];
    final Object? minutes = json['durationMinutes'];
    final Object? status = json['status'];
    return SessionAppointment(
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
