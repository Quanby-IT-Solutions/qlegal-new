import 'package:mobile/features/documents/domain/document_type.dart';
import 'package:mobile/features/documents/domain/upload_constraints.dart';

/// Where an upload has got to (FR-DOC-04, NFR-OFF-02).
enum UploadState {
  /// Accepted and waiting for a turn.
  queued,

  /// Bytes are moving.
  uploading,

  /// Stopped because the connection went. **Not a failure** — nothing is wrong and
  /// nothing needs the user's attention, so this state must never be shown as an error.
  waitingForConnection,

  /// Stopped for a reason retrying might fix. The user is offered one tap (AC 4).
  failed,

  /// Done.
  completed,
}

/// One document on its way to the server (FR-DOC-04).
class UploadTask {
  const UploadTask({
    required this.id,
    required this.displayName,
    required this.totalBytes,
    this.sentBytes = 0,
    this.state = UploadState.queued,
    this.attempts = 0,
    this.capturePageCount,
    this.remoteId,
    this.storedMimeType,
    this.sentMimeType,
    this.refusal,
    this.hasPriorSignatures = false,
  });

  /// The stored PDF already carried digital signatures (`priorSignatures` on the upload
  /// reply); it was kept as it was.
  final bool hasPriorSignatures;

  final String id;

  /// What the user called it — shown in the queue so a failure names the document rather
  /// than an identifier.
  final String displayName;

  final int totalBytes;
  final int sentBytes;
  final UploadState state;

  /// How many times sending has been attempted. Used to stop retrying forever, and to
  /// decide when to offer help rather than another retry (FND-4, SF-29).
  final int attempts;

  /// Set when this upload came from a camera capture.
  ///
  /// **The count, not the pages.** AC 4 says a multi-page capture is never restarted, and
  /// the way to guarantee that is for the upload layer to hold no reference it could
  /// clear — see [CaptureSession]. It keeps the number so the queue can say "12 pages"
  /// without being able to touch them.
  final int? capturePageCount;

  /// The server's `fileObjectId`, once it answers.
  final String? remoteId;

  /// The mime type the server **stored** the document as (`WN-222`).
  ///
  /// **Not the type that was sent.** A Word document is converted to PDF server-side, so
  /// this is the one field that distinguishes the document the notary will open from the
  /// one the picker handed over. Null until the upload completes — and null after it, on a
  /// server that does not report the type yet.
  final String? storedMimeType;

  /// The type this file was **sent** as — what the picker reported.
  ///
  /// Kept as the fallback for [documentType]. It is known the moment the upload starts and
  /// never depends on the server answering, which is what stops the type line disappearing
  /// against a deployment that does not report one.
  final String? sentMimeType;

  /// The type to show, or null when there is nothing truthful to say.
  ///
  /// **The stored type wins, and the sent type is the fallback.** For a PDF or a photo the
  /// two always agree — the server converts neither — so the fallback is exact for the
  /// documents users actually upload most. For a Word document they can disagree: a server
  /// that converted it but does not report the result would be described by the format the
  /// user chose rather than the one that was stored. That is the honest limit of what the
  /// client knows without being told, and it is better than the alternative this replaced,
  /// which was to show nothing at all.
  DocumentType? get documentType =>
      DocumentType.fromMime(storedMimeType) ??
      DocumentType.fromMime(sentMimeType);

  /// The mime to carry onwards — the server's if it gave one, otherwise what was sent.
  String? get effectiveMimeType => storedMimeType ?? sentMimeType;

  /// 0.0–1.0. Returns 0 rather than NaN for a zero-byte total, which the constraints
  /// reject anyway but which must not produce a broken progress bar if one slips through.
  double get progress =>
      totalBytes <= 0 ? 0 : (sentBytes / totalBytes).clamp(0, 1).toDouble();

  bool get isTerminal => state == UploadState.completed;

  /// Whether the user should be offered a retry (AC 4).
  ///
  /// **Not while waiting for a connection.** A retry button during an outage is a button
  /// that fails when tapped, and the manager resumes on its own the moment the connection
  /// returns — so offering one there would teach the user that the app needs poking.
  ///
  /// **Not for a refused document either** (CON-21). When the server has refused the file
  /// itself, sending it again gets the same answer, so the card says why instead.
  bool get offersRetry => state == UploadState.failed && refusal == null;

  /// Why the server refused this document, when it did (CON-21).
  ///
  /// Set for a `413` from assembly: a booking attachment over the server's per-file limit
  /// (`SIGNABLE_DOCUMENT_MAX_BYTES`), measured after the server's own compression.
  final UploadRejection? refusal;

  UploadTask copyWith({
    int? sentBytes,
    UploadState? state,
    int? attempts,
    String? remoteId,
    String? storedMimeType,
    String? sentMimeType,
    UploadRejection? refusal,
    bool? hasPriorSignatures,
  }) => UploadTask(
    id: id,
    displayName: displayName,
    totalBytes: totalBytes,
    sentBytes: sentBytes ?? this.sentBytes,
    state: state ?? this.state,
    attempts: attempts ?? this.attempts,
    capturePageCount: capturePageCount,
    remoteId: remoteId ?? this.remoteId,
    storedMimeType: storedMimeType ?? this.storedMimeType,
    sentMimeType: sentMimeType ?? this.sentMimeType,
    refusal: refusal ?? this.refusal,
    hasPriorSignatures: hasPriorSignatures ?? this.hasPriorSignatures,
  );

  @override
  bool operator ==(Object other) =>
      other is UploadTask &&
      other.id == id &&
      other.sentBytes == sentBytes &&
      other.state == state &&
      other.attempts == attempts &&
      other.remoteId == remoteId &&
      other.storedMimeType == storedMimeType &&
      other.sentMimeType == sentMimeType &&
      other.refusal == refusal &&
      other.hasPriorSignatures == hasPriorSignatures;

  @override
  int get hashCode => Object.hash(
    id,
    sentBytes,
    state,
    attempts,
    remoteId,
    storedMimeType,
    sentMimeType,
    refusal,
    hasPriorSignatures,
  );
}
