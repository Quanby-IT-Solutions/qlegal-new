import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';

/// Sends one document to the server (FR-DOC-04).
///
/// Transcribed from `POST /api/v1/files/for-open-upload`: a **multipart** form with a
/// single `file` field, guarded by `QlegalSessionGuard`, rate-limited per user, answering
/// `{ fileObjectId }`.
///
/// **The route cannot resume, and that is the finding of this ticket.** FR-DOC-04 requires
/// an interrupted upload to resume; a single multipart POST has nowhere to resume *from* —
/// a dropped connection means sending every byte again. Resuming needs either a chunked
/// endpoint or a presigned URL against object storage that supports ranged writes, and
/// neither exists. See `WN-042`.
///
/// So the manager above this interface retries **whole** uploads and says so honestly, and
/// the interface carries [supportsResume] rather than pretending. When a resumable
/// endpoint lands, the flag becomes true and the manager's behaviour changes in one place.
abstract interface class DocumentUploader {
  /// Whether an interrupted send can continue from [offsetBytes] rather than restart.
  bool get supportsResume;

  /// Sends [path], reporting progress. Returns what the server made of it.
  ///
  /// [offsetBytes] is honoured only when [supportsResume]; otherwise it is ignored and the
  /// whole file is sent. Ignoring it silently would be the trap — the manager checks the
  /// flag and reports "starting again" rather than "resuming".
  Future<UploadReceipt> send(
    String path, {
    required String mimeType,
    required void Function(int sent, int total) onProgress,
    int offsetBytes = 0,
  });
}

/// What the server answered with (`WN-222`).
///
/// **Two facts, not one.** The id was always enough to carry on with; it was never enough
/// to *tell the user anything*. A `.docx` is converted to PDF server-side before it is
/// stored, so the file the notary opens can be a different format from the one the user
/// picked — and until this type existed, no client had any way to know which. The mime
/// travels beside the id so the upload card can name the document that actually exists.
class UploadReceipt {
  const UploadReceipt({
    required this.fileObjectId,
    this.mimeType,
    this.hasPriorSignatures = false,
  });

  /// Whether the server found digital signatures already on the PDF (`priorSignatures`).
  final bool hasPriorSignatures;

  final String fileObjectId;

  /// The **stored** mime type, as the server reports it after any conversion.
  ///
  /// Nullable, and deliberately so: a build talking to a server deployed before `WN-222`
  /// gets no mime in the reply, and the card then shows the name and the progress it always
  /// did rather than a type it had to invent.
  final String? mimeType;

  @override
  bool operator ==(Object other) =>
      other is UploadReceipt &&
      other.fileObjectId == fileObjectId &&
      other.mimeType == mimeType &&
      other.hasPriorSignatures == hasPriorSignatures;

  @override
  int get hashCode => Object.hash(fileObjectId, mimeType, hasPriorSignatures);
}

/// The shipped implementation: refuses.
///
/// The endpoint exists and its shape is known, but every `/api/v1` route authenticates by
/// cookie and a native client cannot hold one (`R-01`, since AUTH-1). Uploading is not the
/// exception AUTH-3's reset-email turned out to be: this route is explicitly session
/// guarded, because a document has an owner.
class UnavailableDocumentUploader implements DocumentUploader {
  const UnavailableDocumentUploader();

  @override
  bool get supportsResume => false;

  @override
  Future<UploadReceipt> send(
    String path, {
    required String mimeType,
    required void Function(int sent, int total) onProgress,
    int offsetBytes = 0,
  }) async => throw FailureMapper.of(FailureKind.unknown);
}

/// Hands an upload to the OS so it continues while the app is backgrounded
/// (FR-DOC-04, technical note).
///
/// **Nothing is shipped, and no substitute is built.** The technical note asks for
/// "platform background transfer" — `URLSession` background configuration on iOS,
/// `WorkManager` with a foreground service on Android. Dio runs inside the app process:
/// when iOS suspends the app the socket dies, and a Dart-side "background" upload is one
/// the OS stops within seconds of the user switching apps.
///
/// Writing one anyway would be worse than the gap, because it would look like it worked in
/// every test and fail exactly when a user with a slow connection switches to their email
/// to check something — which is the scenario the requirement was written for.
abstract interface class BackgroundTransfer {
  bool get isAvailable;

  /// Enqueues [path] with the OS. Returns a platform task identifier.
  Future<String> enqueue(String path, {required String mimeType});
}

/// The shipped implementation: reports itself unavailable and refuses.
class UnavailableBackgroundTransfer implements BackgroundTransfer {
  const UnavailableBackgroundTransfer();

  @override
  bool get isAvailable => false;

  @override
  Future<String> enqueue(String path, {required String mimeType}) async =>
      throw FailureMapper.of(FailureKind.unknown);
}
