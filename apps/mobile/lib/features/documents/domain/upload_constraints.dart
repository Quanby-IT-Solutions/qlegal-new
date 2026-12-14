/// Why a chosen file cannot be uploaded (FR-DOC-03).
enum UploadRejection {
  /// The type is not one the server accepts.
  unsupportedType,

  /// Larger than the limit.
  tooLarge,

  /// A password-protected PDF, which the server cannot open (`PDF_ENCRYPTED`).
  encryptedPdf,

  /// A legacy `.doc`, which is not the same format as `.docx`.
  ///
  /// **Its own reason, because the general refusal gives wrong advice.** "Try a PDF, a Word
  /// document, or a photo instead" is what a user who just chose a Word document reads as
  /// nonsense. `.doc` is an OLE compound binary that nothing in this stack can open —
  /// `mammoth` reads `.docx` only, and the browser client rejects it too — so the useful
  /// sentence names the one action that works: save it again as `.docx` or PDF.
  legacyWordDocument,

  /// Zero bytes — a failed export, or a file the picker could not read.
  ///
  /// Its own reason because "0 bytes" is not "too large" and telling the user to try a
  /// smaller file would send them to fix the wrong thing.
  empty,

  /// The files together exceed the request's aggregate cap (NPR-1).
  ///
  /// **Its own reason because it has its own remedy.** [tooLarge] is one file the server
  /// will never accept; this is a set of files the server *would* accept on a larger tier,
  /// which the client may buy. Telling someone to find a smaller file when they could raise
  /// the cap sends them to fix the wrong thing.
  aggregateTooLarge,
}

/// What may be uploaded, and how the limit is stated (FR-DOC-03, AC 3).
///
/// **Types are transcribed from the server, not guessed.**
/// `apps/backend/src/modules/v1/files/file-buckets.ts` — `assertMimeAllowedForBucket`,
/// bucket `qlegal-documents` — accepts PDF, DOCX and any `image/*`. That is exactly the
/// mock's "PDF, Word, or images", so the client can say it truthfully.
///
/// **The size limit is not.** Annex E open item **#8** owns the client-facing values, and
/// the proposed mock's "Files up to 25 MB" is a mock. The server's effective ceiling on
/// this route is `SESSION_RECORDING_MAX_BYTES` — **4 GB** — because `multerOptions` in
/// `files.controller.ts` applies the session-recording bucket's limit to every upload
/// route. Four gigabytes is not a product limit for a client photographing a document on
/// Philippine mobile data; it is the absence of one. See `WN-042`.
///
/// **Since then the server does enforce one, at the other end** (found on the CON-21 device
/// pass, 2026-10-06): a booking attachment is a signable document, refused over 25 MB
/// (`SIGNABLE_DOCUMENT_MAX_BYTES`, `assertFileSizeForPurpose`) when the upload is
/// assembled, after the server has tried compressing it. The phone still states no number
/// and checks nothing before sending, on purpose: a large photographed scan can compress
/// under the limit and be accepted. It reads the server's `413` as [UploadRejection.tooLarge]
/// instead (`UploadTask.refusal`).
///
/// So [maxBytes] is nullable and the screen states a limit **only when one is
/// configured** — never a Developer guess, because a stated limit is a promise about what
/// will work.
class UploadConstraints {
  const UploadConstraints({
    this.maxBytes,
    this.aggregateMaxBytes,
    this.attachedBytes = 0,
  });

  /// Open item #8 unanswered: no size is stated and none is enforced client-side. The
  /// server still rejects at its own ceiling, which is the honest fallback.
  const UploadConstraints.undecided()
    : maxBytes = null,
      aggregateMaxBytes = null,
      attachedBytes = 0;

  final int? maxBytes;

  /// The request's **aggregate** cap, from the server (NPR-1).
  ///
  /// **Separate from [maxBytes], because they are different questions.** Open item #8 still
  /// owns the per-file ceiling and is still unanswered. This one the server does answer —
  /// `GET /document-review-requests/upload-limit/payment-status` reports it, it is what the
  /// create route enforces, and it is the one the client may pay to raise. Null while the
  /// status has not been read, which refuses nothing.
  final int? aggregateMaxBytes;

  /// What the request's other documents already count against [aggregateMaxBytes]
  /// (MUL-3). The cap is the request's, so a second document gets what the first left.
  final int attachedBytes;

  bool get statesALimit => maxBytes != null;

  /// The MIME types `qlegal-documents` accepts, exactly.
  static const Set<String> exactTypes = <String>{
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    // VD-28: Office documents, converted to PDF by the server (Gotenberg).
    ...officeTypes,
  };

  /// Office documents other than `.docx` (VD-28): legacy Word, OpenDocument, RTF, plain
  /// text, spreadsheets and presentations.
  static const Set<String> officeTypes = <String>{
    legacyWordType,
    'application/vnd.oasis.opendocument.text',
    'application/rtf',
    'text/rtf',
    'text/plain',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.oasis.opendocument.spreadsheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.oasis.opendocument.presentation',
  };

  /// Word 97–2003. Named so it can be refused with advice rather than a shrug.
  static const String legacyWordType = 'application/msword';

  /// Any `image/*`, per `isImageMime`.
  static const String imagePrefix = 'image/';

  static bool acceptsType(String mimeType) {
    final String mime = mimeType.trim().toLowerCase();
    return exactTypes.contains(mime) || mime.startsWith(imagePrefix);
  }

  /// Checks a file **before any upload is attempted** (AC 3).
  ///
  /// Order matters: an empty file is reported as empty even if its type is also wrong,
  /// because "this file is empty" is the actionable half — a user whose scanner produced a
  /// 0-byte PDF is not helped by being told PDFs are fine.
  UploadRejection? reject({required String mimeType, required int sizeBytes}) {
    if (sizeBytes <= 0) return UploadRejection.empty;
    if (!acceptsType(mimeType)) {
      // Checked before the general refusal: a `.doc` is unsupported *and* has advice of its
      // own, and the specific sentence is the useful one.
      return UploadRejection.unsupportedType;
    }
    final int? limit = maxBytes;
    if (limit != null && sizeBytes > limit) return UploadRejection.tooLarge;
    return null;
  }

  /// Checks the whole set against the request's aggregate cap (NPR-1).
  ///
  /// **The set, not each file.** The server caps the request, so three files of six
  /// megabytes each pass [reject] one at a time and are refused together — which is
  /// exactly the case the paid upgrade exists for, and exactly the one a per-file check
  /// cannot see.
  UploadRejection? rejectTotal(int totalBytes) {
    final int? limit = aggregateMaxBytes;
    if (limit == null || attachedBytes + totalBytes <= limit) return null;
    return UploadRejection.aggregateTooLarge;
  }
}
