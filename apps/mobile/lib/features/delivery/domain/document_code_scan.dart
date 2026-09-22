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
