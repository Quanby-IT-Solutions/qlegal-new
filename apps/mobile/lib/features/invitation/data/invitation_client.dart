import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/invitation/domain/invitation_resolution.dart';

/// Resolves an invitation token to the document waiting behind it (INV-1, FR-INV-01).
///
/// **No such endpoint exists, and the two that look like it are not it.** The ticket's
/// technical note says to "confirm the /api/v1 invitation-resolution contract early
/// (INT-07)". Confirmed: it is not there.
///
/// | Published route | What it actually resolves |
/// |---|---|
/// | `GET /doconchain-invite/{token}` | A **sub-organisation onboarding** invite — join an org. Returns the org's name and photo. |
/// | `POST /appointments/booking-invite/resolve` | An **ENP booking** link — resolves a notary's token to *that notary*, so a client can book them. Returns the ENP's name and city. |
///
/// Neither answers "you have been invited to sign **this document**", which is what
/// FR-INV-01..06 need and what REQ-1's FR-REQ-03 promises the recipient. See `WN-048`.
///
/// The one adjacent thing that does exist is `GET /appointments/pending-ien-quicksign`,
/// which lists pending signatures **for the authenticated user** — the signed-in half of
/// FR-INV-04. It is keyed to the session, not to a token, so it cannot serve a user opening
/// a link before they have an account, which is the journey the ticket is written for.
///
/// This interface is therefore a **proposal**, not a transcription. Its shape is the one
/// the criteria require, and it is written down so INT-07 has something concrete to
/// confirm or correct.
abstract interface class InvitationClient {
  /// Resolves [token]. **Public** — the invitee may have no account at all, which is the
  /// whole of FR-INV-03.
  ///
  /// Never throws for a bad token: an expired or revoked invitation is an *outcome* the
  /// user is shown, not an error surface (FR-INV-05).
  Future<ResolvedInvitation> resolve(String token);
}

/// The shipped implementation: refuses, and the screen says why.
///
/// **Deliberately not "invalid".** Returning [InvitationOutcome.invalid] would be the
/// convenient answer and would tell the user their link is bad when it may be perfectly
/// good — sending them back to the sender for a replacement that will fail the same way.
class UnavailableInvitationClient implements InvitationClient {
  const UnavailableInvitationClient();

  @override
  Future<ResolvedInvitation> resolve(String token) async =>
      throw FailureMapper.of(FailureKind.unknown);
}
