import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';

/// Whether one document's signers are done (web
/// `isDocumentSigningCompleteForNotarizedPdf`). Declined counts as not signed;
/// otherwise `completed`, or every seat signed (`signedCount == totalCount`).
bool isDocumentSigningCompleteForNotarizedPdf({
  required bool completed,
  required bool declined,
  required int signedCount,
  required int totalCount,
}) {
  if (declined) return false;
  if (completed) return true;
  return totalCount > 0 && signedCount == totalCount;
}

/// Whether every attachment on [appointmentId] is fully signed — the web
/// `useMeetingNotarizedPdfEndSessionGate.allDocumentsSigned` rule used to hide
/// Reschedule (`canEnpRescheduleRenAppointment({ allDocumentsSigned: true })`).
///
/// Empty attachments → false (consultations and pre-upload meetings stay
/// reschedulable). Any failed signer read → false (same as web requiring every
/// signer query to succeed before the gate is true).
Future<bool> appointmentAllDocumentsSigned({
  required EnpAppointmentsClient appointments,
  required IenSigningClient signing,
  required String appointmentId,
}) async {
  final List<Map<String, dynamic>> attachments = await appointments
      .attachments(appointmentId);
  if (attachments.isEmpty) return false;

  final List<String> fileIds = <String>[
    for (final Map<String, dynamic> a in attachments)
      if ('${a['fileObjectId'] ?? ''}'.trim().isNotEmpty)
        '${a['fileObjectId']}'.trim(),
  ];
  if (fileIds.isEmpty || fileIds.length != attachments.length) return false;

  final List<MeetingDocumentSigners> rosters = await Future.wait(
    fileIds.map(
      (String id) => signing.signers(meetingId: appointmentId, documentId: id),
    ),
  );

  return rosters.every(
    (MeetingDocumentSigners s) => isDocumentSigningCompleteForNotarizedPdf(
      completed: s.completed,
      declined: s.declined,
      signedCount: s.signedCount,
      totalCount: s.totalCount,
    ),
  );
}
