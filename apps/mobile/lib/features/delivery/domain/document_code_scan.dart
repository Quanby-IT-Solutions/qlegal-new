/// Reading a document code out of whatever the QR on a sealed PDF actually contains
/// (`WN-254`).
///
/// **The QR is the affordance; the code is the payload.** Web's own verification copy says
/// so — "the code printed in the sealed PDF or embedded in the QR" — and the server agrees:
/// `POST /verify/document` takes `code`, and `qrCode` is a declared alias for the same
/// field. So a scan does not need a different route, a different verdict or a different
/// screen. It needs the code out of the payload.
///
/// **What a QR actually holds is not guaranteed to be the bare code.** A vault QR may
/// encode the code alone, or a verification link with the code in a query parameter, or a
/// link with the code as the last path segment. All three are the same document, and a
/// scanner that only understood one of them would tell a user holding a genuine
/// instrument that their document could not be read.
///
/// Nothing here is guessed from prose: the parameter names are the ones the HTTP
/// controller reads (`code`, `qrCode`, `qr_code`), in that order.
library;

import 'package:mobile/features/delivery/domain/enp_commission_status.dart';

/// The path a commission-verification link ends on.
///
/// `build-doconchain-document-stamp.ts` builds the seal's `quanby_url` as
/// `<public app url>/verify/enp-commission?commission=<no>&roll=<no>`, and
/// `verify-enp-commission.http.controller.ts` reads exactly those two parameter names.
const String kCommissionVerifyPath = 'verify/enp-commission';

/// The commission a scanned payload refers to, or null when it refers to none.
///
/// **Both numbers or nothing.** The endpoint refuses either alone, so a link carrying one
/// is not a commission reference — it is the verification page with nothing filled in, and
/// the honest answer is to let the user type the pair rather than spend a rate-limited
/// request proving the obvious.
EnpCommissionRef? enpCommissionFromScan(String? payload) {
  final String raw = (payload ?? '').trim();
  if (raw.isEmpty || raw.length > kMaxScanPayloadLength) return null;

  final Uri? uri = Uri.tryParse(raw);
  if (uri == null) return null;
  if (uri.scheme != 'http' && uri.scheme != 'https') return null;
  if (!_isCommissionLink(uri)) return null;

  final String commission = (uri.queryParameters['commission'] ?? '').trim();
  final String roll = (uri.queryParameters['roll'] ?? '').trim();
  if (commission.isEmpty || roll.isEmpty) return null;
  return EnpCommissionRef(commissionNo: commission, rollNo: roll);
}

/// Whether this link is the commission-verification page, whatever host it is on.
///
/// Matched on the path rather than the origin: the stamp's base comes from
/// `DOCONCHAIN_COMMISSION_QR_PUBLIC_URL` or `PUBLIC_APP_URL`, which differ per deployment —
/// a build that only recognised production would refuse every QR on a document sealed by
/// staging, and the app has no business deciding a genuine seal is unreadable because of
/// which host notarised it.
bool _isCommissionLink(Uri uri) {
  final String path = uri.path.toLowerCase();
  return path == '/$kCommissionVerifyPath' ||
      path == kCommissionVerifyPath ||
      path.endsWith('/$kCommissionVerifyPath') ||
      path.endsWith('/$kCommissionVerifyPath/');
}

/// The path an independent ENP's client-invite link ends on.
///
/// The ENP generates this QR from their own dashboard — web's
/// `enp-client-invite-sidebar-qr.tsx` — and a client scans it to send documents straight to
/// that notary. Web answers it at `/join/enp/<token>`, which resolves through
/// `GET /enp-client-invite/{token}`.
const String kEnpClientInvitePath = 'join/enp';

/// The invite token in a scanned payload, or null when there is none.
///
/// **The same trap as the commission link, one route over.** `/join/enp/<token>` carries no
/// `code` parameter either, so the document reader's last-path-segment fallback took the
/// *token* for a vault code and sent it to `POST /verify/document` — answering an invite
/// from a notary with "this document could not be verified".
String? enpClientInviteTokenFromScan(String? payload) {
  final String raw = (payload ?? '').trim();
  if (raw.isEmpty || raw.length > kMaxScanPayloadLength) return null;

  final Uri? uri = Uri.tryParse(raw);
  if (uri == null) return null;
  if (uri.scheme != 'http' && uri.scheme != 'https') return null;

  final List<String> segments = uri.pathSegments
      .where((String s) => s.trim().isNotEmpty)
      .toList();
  if (segments.length < 3) return null;
  // The last three, so a deployment serving the app under a path prefix still resolves.
  final List<String> tail = segments.sublist(segments.length - 3);
  if (tail[0].toLowerCase() != 'join' || tail[1].toLowerCase() != 'enp') {
    return null;
  }

  final String token = tail[2].trim();
  // `EnpClientInviteTokenParamSchema` is `min(8).max(200)`. Checked here so an obviously
  // malformed link never becomes a request, and never becomes a rate-limit strike.
  if (token.length < 8 || token.length > 200) return null;
  return token;
}

/// The query parameters a verification link may carry the code in.
///
/// Taken from `verify.http.controller.ts`, which reads
/// `body.code ?? body.qrCode ?? body.qr_code` — the same three names, in the same
/// precedence, so a link built by any of them resolves the way the server would read it.
const List<String> kDocumentCodeQueryKeys = <String>[
  'code',
  'qrCode',
  'qr_code',
];

/// The longest payload worth treating as a code.
///
/// A vault code is short. Something longer is a URL we failed to parse, a vCard, or a
/// different QR entirely — and sending it would spend a round trip to be told it is not a
/// document.
const int kMaxDocumentCodeLength = 200;

/// The same ceiling, named for the payload rather than the code it may hold.
const int kMaxScanPayloadLength = kMaxDocumentCodeLength;

/// Extracts the document code from a scanned payload, or null when there is none.
///
/// Returns null rather than the raw payload for anything that cannot be a code: an empty
/// scan, a payload past [kMaxDocumentCodeLength], or a link with no code anywhere in it.
/// **Null is a state the caller must handle** — "that QR is not a QLegal document" is a
/// sentence a person can act on, and sending the payload anyway would answer it with a
/// verification failure, which says something much worse about their document.
String? documentCodeFromScan(String? payload) {
  final String raw = (payload ?? '').trim();
  if (raw.isEmpty || raw.length > kMaxDocumentCodeLength) return null;

  final Uri? uri = Uri.tryParse(raw);
  // Only a real web link is unpacked. `Uri.tryParse` accepts almost anything — a bare code
  // parses as a relative URI with one path segment — so the scheme is what decides whether
  // this payload is a link at all, rather than the parse succeeding.
  final bool isLink =
      uri != null && (uri.scheme == 'http' || uri.scheme == 'https');
  if (!isLink) return raw;

  // **A commission link is a different check, not a badly-formed document code.**
  // The seal's QR is `…/verify/enp-commission?commission=…&roll=…`, which carries none of
  // the keys above — so the last-path-segment fallback below read the literal string
  // `enp-commission` and handed it to `POST /verify/document` as a vault code. A client who
  // scanned the QR printed on a genuine instrument was told their document could not be
  // verified, which is the precise harm the null-rather-than-guess rule above exists to
  // prevent. `enpCommissionFromScan` is what reads these.
  if (_isCommissionLink(uri)) return null;

  // **And an invite from a notary is not a document either.** Same shape, same fallback,
  // same wrong answer: the token became the "code", and a client who scanned a notary's
  // invite was told the document behind it could not be verified.
  if (enpClientInviteTokenFromScan(raw) != null) return null;

  for (final String key in kDocumentCodeQueryKeys) {
    final String value = (uri.queryParameters[key] ?? '').trim();
    if (value.isNotEmpty) return value;
  }

  // No parameter, so the link itself may be the reference — `…/verify/document/ABC123`.
  // The last non-empty segment, because a trailing slash is not a code.
  for (final String segment in uri.pathSegments.reversed) {
    final String value = segment.trim();
    if (value.isNotEmpty) return value;
  }

  // A link with no code in it. Not the same as an unreadable QR, and not a code.
  return null;
}
