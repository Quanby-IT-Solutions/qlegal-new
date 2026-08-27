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
  });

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
  bool get offersRetry => state == UploadState.failed;

  UploadTask copyWith({
    int? sentBytes,
    UploadState? state,
    int? attempts,
    String? remoteId,
  }) => UploadTask(
    id: id,
    displayName: displayName,
    totalBytes: totalBytes,
    sentBytes: sentBytes ?? this.sentBytes,
    state: state ?? this.state,
    attempts: attempts ?? this.attempts,
    capturePageCount: capturePageCount,
    remoteId: remoteId ?? this.remoteId,
  );

  @override
  bool operator ==(Object other) =>
      other is UploadTask &&
      other.id == id &&
      other.sentBytes == sentBytes &&
      other.state == state &&
      other.attempts == attempts &&
      other.remoteId == remoteId;

  @override
  int get hashCode => Object.hash(id, sentBytes, state, attempts, remoteId);
}
