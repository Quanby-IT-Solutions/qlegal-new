import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/features/enp/data/enp_ien_seal.dart';
import 'package:mobile/features/enp/data/enp_ien_session.dart';

/// The role a sign link is for. The wire value is the `role` query parameter.
enum IenLinkRole {
  principal('principal'),
  witness('witness'),
  enp('enp');

  const IenLinkRole(this.wire);
  final String wire;
}

/// One person's sign link, for the per-signer handoff (IEN-7, PAL-139).
class IenSignerLink {
  const IenSignerLink({
    required this.key,
    required this.name,
    required this.role,
    required this.url,
    this.signed = false,
    this.locked = false,
  });

  final String key;
  final String name;
  final IenLinkRole role;

  /// The exact URL the QR encodes and the Copy button copies.
  final String url;

  /// They have already signed this document: no QR is needed.
  final bool signed;

  /// A witness whose turn has not come: the web holds their QR until every client has
  /// signed (`waitingOnPrincipal`).
  final bool locked;
}

/// `buildIenRoleSignUrl` on the web card (`ien-review-document-card.tsx`):
/// `{origin}/appointments/{appointmentId}/ien-sign?documentFileId=…&role=…`.
String ienRoleSignUrl({
  required String origin,
  required String appointmentId,
  required String documentFileId,
  required IenLinkRole role,
}) {
  final base = origin.endsWith('/')
      ? origin.substring(0, origin.length - 1)
      : origin;
  final query = Uri(
    queryParameters: {'documentFileId': documentFileId, 'role': role.wire},
  ).query;
  return '$base/appointments/${Uri.encodeComponent(appointmentId)}/ien-sign?$query';
}

/// The origin the links point at. The server builds the links on the web app's origin and
/// the app is not told that origin, so it is read off a link the server returned. With no
/// send result in hand (the notary came back later) it falls back to the API origin, which
/// is the web origin on the staging hosts that serve both, and is the one assumption here
/// the server does not confirm.
String ienLinkOrigin(IenSendResult? result) {
  for (final candidate in [result?.clientSignUrl, result?.enpSignUrl]) {
    final uri = Uri.tryParse(candidate ?? '');
    if (uri != null && uri.hasScheme && uri.host.isNotEmpty) {
      return uri.origin;
    }
  }
  return Uri.parse(ApiConstants.baseUrl).origin;
}

/// Builds the handoff list the way the web card does: every client (all on the principal
/// link), then extra notaries, then witnesses (their own server link when it gave one).
/// The session notary has no QR; they sign on this phone.
///
/// A pre-signed document arrives signed, so every row's `signedAt` is set before anyone
/// has checked in; there the QR stays up until the card stops showing the handoff
/// (every party has confirmed the statement).
List<IenSignerLink> ienSignerLinks(
  IenProject project, {
  required String sessionEnpEmail,
  IenSendResult? result,
}) {
  final appointmentId = result?.appointmentId.isNotEmpty == true
      ? result!.appointmentId
      : project.appointmentId ?? '';
  final documentFileId = result?.documentFileId.isNotEmpty == true
      ? result!.documentFileId
      : project.documentFileId ?? '';
  if (appointmentId.isEmpty || documentFileId.isEmpty) return const [];

  final origin = ienLinkOrigin(result);
  String built(IenLinkRole role) => ienRoleSignUrl(
    origin: origin,
    appointmentId: appointmentId,
    documentFileId: documentFileId,
    role: role,
  );

  List<IenSignatory> byRole(String role) =>
      project.signatories.where((s) => s.role == role).toList()
        ..sort((a, b) => a.order.compareTo(b.order));
  bool isSigned(IenSignatory s) =>
      !project.isPreSigned && (s.signedAt ?? '').isNotEmpty;
  String name(IenSignatory s) => s.name.trim().isNotEmpty ? s.name : s.email;

  final principals = byRole('principal');
  final principalsSigned = principals.every(isSigned);
  final ownEmail = sessionEnpEmail.trim().toLowerCase();
  final principalUrl = (result?.clientSignUrl ?? '').isNotEmpty
      ? result!.clientSignUrl
      : built(IenLinkRole.principal);

  return [
    for (final s in principals)
      IenSignerLink(
        key: 'principal-${s.email}-${s.order}',
        name: name(s),
        role: IenLinkRole.principal,
        url: principalUrl,
        signed: isSigned(s),
      ),
    for (final s in byRole('notary'))
      if (s.email.trim().toLowerCase() != ownEmail)
        IenSignerLink(
          key: 'enp-${s.email}-${s.order}',
          name: name(s),
          role: IenLinkRole.enp,
          url: built(IenLinkRole.enp),
          signed: isSigned(s),
        ),
    for (final s in byRole('witness'))
      IenSignerLink(
        key: 'witness-${s.email}-${s.order}',
        name: name(s),
        role: IenLinkRole.witness,
        url:
            result?.witnessLinks[s.email.trim().toLowerCase()] ??
            built(IenLinkRole.witness),
        signed: isSigned(s),
        locked: !isSigned(s) && !principalsSigned,
      ),
  ];
}

/// `buildEnbSignPageUrl` on the web: `{origin}/appointments/{appointmentId}/enb-sign`. One
/// link serves every party; the page itself shows each signer their own entries.
String ienBookSignUrl({required String origin, required String appointmentId}) {
  final base = origin.endsWith('/')
      ? origin.substring(0, origin.length - 1)
      : origin;
  return '$base/appointments/${Uri.encodeComponent(appointmentId)}/enb-sign';
}

/// The notarial-book handoff list: one entry per party that has book entries, each with the
/// `enb-sign` link, in the order the server listed them. A witness waits until every
/// principal has signed the book (the web's "Waiting for principals to sign the notarial
/// book first"). Signed parties stay in the list so the notary sees them done.
List<IenSignerLink> ienBookLinks(
  List<EnpBookParticipant> participants, {
  required String origin,
  required String appointmentId,
}) {
  final url = ienBookSignUrl(origin: origin, appointmentId: appointmentId);
  final principalsSigned = participants
      .where((p) => p.role == 'principal')
      .every((p) => p.signed);
  return [
    for (final p in participants)
      IenSignerLink(
        key: 'book-${p.key}',
        name: p.name.isNotEmpty ? p.name : p.key,
        role: p.role == 'witness' ? IenLinkRole.witness : IenLinkRole.principal,
        url: url,
        signed: p.signed,
        locked: p.role == 'witness' && !p.signed && !principalsSigned,
      ),
  ];
}
