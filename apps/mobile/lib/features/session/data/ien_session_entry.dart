import 'package:mobile/features/documents/domain/session_entry.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';

/// Why a pure in-person appointment could not be opened, or the link that opens it.
///
/// **A sealed result rather than a nullable URL** (NPR-3). "No link" has three different
/// causes here — the appointment carries no document, the acknowledgement has not been
/// recorded, or the server refused — and they have three different things to say to the
/// client. Collapsing them into `String?` is how a client gets told "something went wrong"
/// about a session that is working exactly as designed.
sealed class IenEntryResult {
  const IenEntryResult();
}

/// The authorized signing page, ready to open.
final class IenEntryReady extends IenEntryResult {
  const IenEntryReady(this.signUrl);

  final String signUrl;
}

/// The appointment has no booked document to sign yet.
final class IenEntryNoDocument extends IenEntryResult {
  const IenEntryNoDocument();
}

/// The server is withholding the link until the signer acknowledges the statement.
///
/// Not a failure: `resolveIenSignUrl` answers `signDocumentUrl: null` with
/// `attestationRequired` until the acknowledgement is recorded, and that is the flow
/// working.
final class IenEntryNeedsAcknowledgement extends IenEntryResult {
  const IenEntryNeedsAcknowledgement();
}

/// Opening a **pure in-person** appointment, which has no meeting and no room (NPR-3).
///
/// **The path mobile had no way to take.** Every other IEN call is meeting-scoped, which is
/// right for a remote session and wrong for an in-person one: IEN creates no LiveKit room
/// and no meeting id. With no appointment-level entry, every live row went to the video
/// lobby — so a client whose notary was waiting in an office sat in an empty video call.
///
/// Web routes the same branch through `/appointments/{id}/ien-sign`, resolving the document
/// and the signer role from the appointment. This is that, for the phone.
class IenSessionEntry {
  const IenSessionEntry({
    required IenSigningReader reader,
    required IenSigningClient signing,
  }) : _reader = reader,
       _signing = signing;

  final IenSigningReader _reader;
  final IenSigningClient _signing;

  /// Resolves the signing page for [appointmentId].
  ///
  /// The document is the **server's**: the appointment names its booked document. The role
  /// defaults to the principal because that is who is reading this screen; the session
  /// notary passes `enp` (IEN-8), since asking for the principal's link as the notary is
  /// refused. Neither is invented here.
  Future<IenEntryResult> open(
    String appointmentId, {
    String role = 'principal',
  }) async {
    final AppointmentSigning appointment = await _reader.read(appointmentId);
    final String? documentFileId = appointment.documentFileId;
    if (documentFileId == null || documentFileId.isEmpty) {
      return const IenEntryNoDocument();
    }

    final SigningStep step = await _signing.appointmentSignUrl(
      appointmentId: appointmentId,
      documentFileId: documentFileId,
      role: role,
    );
    if (step.canOpen) return IenEntryReady(step.signUrl!);
    // **Acknowledgement first, and say so.** The server withholds the URL until the
    // statement is confirmed; reporting that as a failure would tell the client something
    // is broken about a step that has not happened yet.
    return const IenEntryNeedsAcknowledgement();
  }

  /// Whether [entry] is this class's business at all.
  ///
  /// Kept beside the resolver so a caller cannot route a video session here by mistake —
  /// the substitution NPR-3 exists to stop runs in both directions.
  static bool handles(SessionEntry entry) =>
      entry == SessionEntry.inPersonSigning;
}
