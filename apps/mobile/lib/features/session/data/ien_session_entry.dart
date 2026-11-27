import 'package:mobile/features/documents/domain/session_entry.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/data/qsign_pages.dart';

/// Why a pure in-person appointment could not be opened, or the page that opens it.
///
/// **A sealed result rather than a nullable address** (NPR-3): an appointment with no
/// booked document has something different to say than one that is ready.
sealed class IenEntryResult {
  const IenEntryResult();
}

/// The QSIGN signing page for this appointment's document, ready to open.
final class IenEntryReady extends IenEntryResult {
  const IenEntryReady(this.page);

  final Uri page;
}

/// The appointment has no booked document to sign yet.
final class IenEntryNoDocument extends IenEntryResult {
  const IenEntryNoDocument();
}

/// Opens a pure in-person appointment, which has no meeting (NPR-3).
class IenSessionEntry {
  const IenSessionEntry({
    required IenSigningReader reader,
    required QsignPages pages,
  }) : _reader = reader,
       _pages = pages;

  final IenSigningReader _reader;
  final QsignPages _pages;

  /// Resolves the QSIGN signing page for [appointmentId].
  ///
  /// The document is the **server's**: the appointment names its booked document. The
  /// role defaults to the principal because that is who is reading this screen; the
  /// session notary passes `enp` (IEN-8). Neither is invented here. The acknowledgement
  /// and presence gate stay in front of the page, on the in-app IEN screen.
  Future<IenEntryResult> open(
    String appointmentId, {
    String role = 'principal',
  }) async {
    final AppointmentSigning appointment = await _reader.read(appointmentId);
    final String? documentFileId = appointment.documentFileId;
    if (documentFileId == null || documentFileId.isEmpty) {
      return const IenEntryNoDocument();
    }
    return IenEntryReady(
      _pages.sign(
        appointmentId: appointmentId,
        documentFileId: documentFileId,
        role: QsignSignRole.from(role),
      ),
    );
  }

  /// Whether [entry] is this class's business at all.
  ///
  /// Kept beside the resolver so a caller cannot route a video session here by mistake —
  /// the substitution NPR-3 exists to stop runs in both directions.
  static bool handles(SessionEntry entry) =>
      entry == SessionEntry.inPersonSigning;
}
