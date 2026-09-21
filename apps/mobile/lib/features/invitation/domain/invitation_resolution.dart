/// What an invitation link resolved to (INV-1, FR-INV-01, FR-INV-05, FR-INV-06).
///
/// **Six outcomes, and five of them are not the happy path.** FR-INV-05 names four failure
/// states and FR-INV-06 a fifth, all of which must reach a plain-language screen with
/// one-tap help. Making them an enum rather than an exception is what stops them
/// collapsing into "something went wrong" — the criterion is explicit that each is
/// explained.
enum InvitationOutcome {
  /// Resolved, and this user may act on it.
  ready,

  /// The token is not one we recognise. **Usually a copy-paste truncation**, not a forged
  /// link, and the copy says so.
  invalid,

  /// Past its life.
  expired,

  /// Already signed. Reassuring rather than an error: the user did what was asked.
  completed,

  /// Withdrawn by the sender.
  revoked,

  /// Addressed to a different account than the one signed in (FR-INV-06).
  emailMismatch;

  /// Whether the invitation can be opened.
  bool get isActionable => this == InvitationOutcome.ready;

  /// Every non-ready outcome offers a human (FR-INV-05, SF-26). Including [completed],
  /// which is not an error but is still a user standing in front of a screen they did not
  /// expect.
  bool get offersSupport => this != InvitationOutcome.ready;
}

/// A resolved invitation (INV-1, FR-INV-04).
class ResolvedInvitation {
  const ResolvedInvitation({
    required this.outcome,
    this.reference,
    this.documentTitle,
    this.senderName,
    this.invitedEmail,
    this.documentId,
    this.appointmentId,
  });

  const ResolvedInvitation.failed(this.outcome)
    : reference = null,
      documentTitle = null,
      senderName = null,
      invitedEmail = null,
      documentId = null,
      appointmentId = null;

  final InvitationOutcome outcome;

  /// The opaque handle the link carried. Never parsed for meaning — see
  /// [InvitationContext], whose comment gives the reason.
  final String? reference;

  final String? documentTitle;
  final String? senderName;

  /// Who the invitation was addressed to. Needed for FR-INV-06, and shown **only** on the
  /// mismatch screen: printing it elsewhere would leak one user's address to whoever
  /// happens to be holding the phone.
  final String? invitedEmail;

  final String? documentId;
  final String? appointmentId;

  /// Whether this invitation belongs to the signed-in account (FR-INV-06).
  ///
  /// **Unknown addresses do not mismatch.** A signed-out user has no address to compare,
  /// and treating that as a mismatch would send every first-time invitee to the wrong
  /// screen — which is precisely the journey FR-INV-03 exists to serve.
  bool matches(String? signedInEmail) {
    if (invitedEmail == null || signedInEmail == null) return true;
    return invitedEmail!.trim().toLowerCase() ==
        signedInEmail.trim().toLowerCase();
  }

  ResolvedInvitation asMismatch() => ResolvedInvitation(
    outcome: InvitationOutcome.emailMismatch,
    reference: reference,
    documentTitle: documentTitle,
    senderName: senderName,
    invitedEmail: invitedEmail,
    documentId: documentId,
    appointmentId: appointmentId,
  );
}

/// Reads an invitation token out of a link (INV-1, FR-INV-01, FR-INV-02).
///
/// **Universal links and the custom scheme, one parser.** iOS delivers
/// `https://qlegal.ph/invite/<token>` when the association file is in place and the app is
/// installed; a mail client that rewrites links, or a device where the association has not
/// propagated, delivers the same URL to the browser instead. Android is the same story with
/// App Links. The parser accepts both that shape and a `qlegal://invite/<token>` fallback,
/// because a link that works only in the ideal case is a link that fails for the user with
/// the unusual mail app — who is exactly the person this flow is for.
class InvitationLink {
  const InvitationLink._();

  static const String host = 'qlegal.ph';
  static const String scheme = 'qlegal';
  static const String path = 'invite';

  /// The token in [uri], or `null` if this is not an invitation link.
  ///
  /// A token shorter than [minimumTokenLength] is rejected as not-an-invitation rather
  /// than sent to the server: the backend's own invite schemas require at least 8 and 16
  /// characters respectively, so a two-character path segment is a different route that
  /// happens to sit under `/invite`.
  static const int minimumTokenLength = 8;

  static String? tokenOf(Uri uri) {
    final bool isUniversal =
        (uri.scheme == 'https' || uri.scheme == 'http') &&
        (uri.host == host || uri.host.endsWith('.$host'));
    final bool isCustom = uri.scheme == scheme;
    if (!isUniversal && !isCustom) return null;

    // `qlegal://invite/<token>` puts `invite` in the host; the https form puts it in the
    // first path segment. Both are handled rather than one, because the two arrive from
    // different places and neither is optional.
    final List<String> segments = <String>[
      if (isCustom && uri.host.isNotEmpty) uri.host,
      ...uri.pathSegments,
    ].where((String s) => s.isNotEmpty).toList();

    if (segments.length < 2 || segments.first != path) return null;
    final String token = segments[1];
    return token.length >= minimumTokenLength ? token : null;
  }
}
