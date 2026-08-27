/// Why a chosen file cannot be uploaded (FR-DOC-03).
enum UploadRejection {
  /// The type is not one the server accepts.
  unsupportedType,

  /// Larger than the limit.
  tooLarge,

  /// Zero bytes — a failed export, or a file the picker could not read.
  ///
  /// Its own reason because "0 bytes" is not "too large" and telling the user to try a
  /// smaller file would send them to fix the wrong thing.
  empty,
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
/// So [maxBytes] is nullable and the screen states a limit **only when one is
/// configured** — never a Developer guess, because a stated limit is a promise about what
/// will work.
class UploadConstraints {
  const UploadConstraints({this.maxBytes});

  /// Open item #8 unanswered: no size is stated and none is enforced client-side. The
  /// server still rejects at its own ceiling, which is the honest fallback.
  const UploadConstraints.undecided() : maxBytes = null;

  final int? maxBytes;

  bool get statesALimit => maxBytes != null;

  /// The MIME types `qlegal-documents` accepts, exactly.
  static const Set<String> exactTypes = <String>{
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  };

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
    if (!acceptsType(mimeType)) return UploadRejection.unsupportedType;
    final int? limit = maxBytes;
    if (limit != null && sizeBytes > limit) return UploadRejection.tooLarge;
    return null;
  }
}
