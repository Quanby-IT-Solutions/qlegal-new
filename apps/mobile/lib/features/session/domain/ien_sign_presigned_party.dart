import 'package:mobile/features/session/data/ien_signing_client.dart';

/// Whether the viewer of the in-person sign page is a pre-signed party of this document:
/// they signed the uploaded PDF before the session, so they only attest (and later sign
/// the notarial book). Everyone else on a pre-signed document still signs.
///
/// Port of web's `ienSignViewerIsPreSignedParty` (`ien-sign-presigned-party.ts`):
///
/// - A roster viewer (the server's `isViewer`).
/// - The booking client who uploaded the document and is not on the roster yet.
/// - A principal whose row the server already marked signed, even without the viewer flag.
///
/// [signingMode] is `live` or `pre_signed`; [assigned] is the viewer's roster row.
bool ienSignViewerIsPreSignedParty({
  required String role,
  required String signingMode,
  required DocumentSigner? assigned,
  required bool isUnassignedPreSignedUploader,
}) {
  if (role == 'enp' || signingMode != 'pre_signed') return false;
  if (isUnassignedPreSignedUploader) return true;
  if (assigned == null) return false;
  if (assigned.isViewer) return true;
  return role == 'principal' && assigned.turn == SignerTurn.signed;
}
