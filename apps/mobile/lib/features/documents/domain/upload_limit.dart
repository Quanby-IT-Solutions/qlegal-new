/// The server's aggregate upload cap for one notarisation request (NPR-1).
///
/// **Transcribed from `document-upload-limit.ts`**, which is where the caps are decided, and
/// nowhere else in the app may restate them.
///
/// **The cap is a client *choice* now, not a purchase.** It used to be a paid tier ladder —
/// 15 MB free, then ₱50 a step to 25 and 50 — read from
/// `GET /document-review-requests/upload-limit/payment-status` and bought with a wallet
/// debit. Both of those endpoints are gone. The client picks 25 or 50 while assembling the
/// request, the choice travels as `uploadLimitMb` on create, and choosing 50 adds
/// [uploadLimitUpgradeQredits] to the *ENP's* quote rather than charging the client pesos.
/// That is why nothing here reads a balance or quotes a price: there is no longer a client
/// payment to get wrong.
library;

/// The cap every request includes.
const int uploadLimitBaseMb = 25;

/// The larger cap the client may choose, which adds [uploadLimitUpgradeQredits] to the quote.
const int uploadLimitMaxMb = 50;

/// The free tier older requests were created under, still stored on them.
///
/// **Normalised up, not enforced.** `normalizeDocumentUploadLimitMb` maps it to
/// [uploadLimitBaseMb], so a request made before the change is read as having today's
/// included cap rather than yesterday's smaller one.
const int legacyUploadLimitMb = 15;

/// What choosing [uploadLimitMaxMb] adds to the ENP's quote — `SESSION_UPLOAD_LIMIT_QREDITS`.
///
/// **Named here only so the copy can say it.** The charge is the server's, applied to the
/// quote the ENP sends; the client never debits it, so this cannot become a fee the app
/// invented.
const int uploadLimitUpgradeQredits = 1;

/// The caps a client may choose, in the order they are offered.
const List<int> uploadLimitChoicesMb = <int>[
  uploadLimitBaseMb,
  uploadLimitMaxMb,
];

/// `bytesForUploadLimitMb` — megabytes are binary here, as the server computes them.
int bytesForUploadLimitMb(int mb) => mb <= 0 ? 0 : mb * 1024 * 1024;

/// `normalizeDocumentUploadLimitMb` — anything that is not the max tier reads as the base.
///
/// **An unrecognised value falls to the base cap, never to "no limit".** A client that
/// assumed the best about a number it does not understand is one that uploads fifty
/// megabytes and is refused by the server after spending the data.
int normalizeUploadLimitMb(int? value) =>
    value == uploadLimitMaxMb ? uploadLimitMaxMb : uploadLimitBaseMb;

/// The cap in bytes to enforce locally for [mb].
int uploadLimitMaxBytes(int? mb) =>
    bytesForUploadLimitMb(normalizeUploadLimitMb(mb));

/// Whether [mb] is a larger cap than [current] — i.e. worth offering as a way past a refusal.
bool uploadLimitRaises(int? current, int mb) =>
    mb > normalizeUploadLimitMb(current);

/// Whether the bytes already chosen still fit under [mb].
///
/// **Guards the way back down.** Switching to the smaller cap with more than 25 MB already
/// attached would leave the request over a limit the server enforces on create, so the
/// choice is refused while the files are there rather than at submit.
bool uploadLimitFits({required int totalBytes, required int mb}) =>
    totalBytes <= uploadLimitMaxBytes(mb);
