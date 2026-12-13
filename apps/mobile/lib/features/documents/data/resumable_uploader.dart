import 'dart:io';

import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/documents/data/document_uploader.dart';
import 'package:mobile/features/documents/data/http_document_uploader.dart';

/// The resumable upload transport (BEN-5, FR-DOC-03, NFR-OFF-02).
///
/// DOC-1's upload manager has always passed an offset and always had it ignored, because
/// `POST /files/for-open-upload` is a single multipart POST with no way to continue a
/// part-sent body (`WN-042`). BEN-5 adds the missing route set, so [supportsResume] is
/// finally true and the offset is finally honoured.
///
/// **The server's count is authoritative, never this client's.** Before sending anything on
/// a resume, the app asks how much arrived. A client that trusted its own tally would
/// continue past a chunk that never landed, and the assembled file would be quietly wrong.
///
/// **And it has to ask the right session, which is what [_live] is for** (QA-DOC-1 AC3).
/// `send` began by calling [_begin] unconditionally, on every attempt. `begin` on the
/// server always `INSERT`s — it has no lookup by filename, mime or size — so a retry minted
/// a brand-new session, asked *that* how much had arrived, was told zero, and sent the
/// document from the start. Every byte of a 28 MB scan, twice, on mobile data, while the
/// progress card dropped back to 0%. The offset arithmetic below was all correct and never
/// had a non-zero number to work with.
///
/// `BEN5-T03` claimed to cover this and could not: its fake server answers a non-zero
/// `receivedBytes` for a session the client created one line earlier, which is the one
/// thing the real server will never do. `DOC1-T08` drives a server that behaves like the
/// deployed one and counts the bytes it accepts.
class ResumableDocumentUploader implements DocumentUploader {
  ResumableDocumentUploader(this._dio, {DocumentUploader? whenUnsupported})
    : _plain = whenUnsupported ?? HttpDocumentUploader(_dio);

  final Dio _dio;

  /// The single-shot route, for a server that has no resumable one (`WN-292`).
  final DocumentUploader _plain;

  /// Whether this server answered `404` when asked to begin an upload.
  ///
  /// **A 404 here is a fact about the server, not a failure to retry.** BEN-5's
  /// `POST /files/uploads` does not exist on every deployment — staging was pointed at a
  /// build without it and every document the user chose failed three times against a route
  /// that was never going to appear, with `POST /files/for-open-upload` sitting there
  /// answering. Asked once per run: the answer cannot change under a running app, and
  /// probing per file would spend a round trip on every upload to learn the same thing.
  bool _resumableIsMissing = false;

  /// Upload sessions this transport has begun and not yet completed, by file.
  ///
  /// **Transport state, held in the transport.** The session id is not something the
  /// queue or the domain has any use for; it is the name of a half-sent body on the other
  /// end of this connection, and it lives exactly as long as that. The provider is
  /// `keepAlive`, so one instance serves the whole app and a task that leaves the screen
  /// it started on keeps its session.
  ///
  /// Keyed by path **and** size: a file that changed underneath us is a different upload,
  /// and continuing the old session would assemble a document nobody chose.
  ///
  /// Not persisted, deliberately. This answers "the network dropped and came back", which
  /// is what AC3 asks for. An app the OS kills mid-upload needs platform background
  /// transfer, which `BackgroundTransfer` documents as unbuilt rather than faked.
  final Map<String, String> _live = <String, String>{};

  static String get sessionsEndpoint =>
      '${ApiConstants.versionedUrl}/files/uploads';
  static String sessionEndpoint(String uploadId) =>
      '$sessionsEndpoint/$uploadId';
  static String completeEndpoint(String uploadId) =>
      '${sessionEndpoint(uploadId)}/complete';

  /// How much is sent per request.
  ///
  /// Well under the server's 16 MB chunk limit, and small enough that a failure on a bad
  /// connection loses a few seconds rather than a few minutes — which is the whole point
  /// of chunking.
  static const int chunkBytes = 1024 * 1024;

  /// The header the offset travels in.
  static const String offsetHeader = 'Upload-Offset';

  /// **False once the fallback is in play, and honestly so.** `UploadManager` reads this
  /// to decide whether a retry carries on from an offset or starts again, and a single
  /// multipart POST cannot continue a part-sent body.
  @override
  bool get supportsResume => !_resumableIsMissing;

  @override
  Future<UploadReceipt> send(
    String path, {
    required String mimeType,
    required void Function(int sent, int total) onProgress,
    int offsetBytes = 0,
  }) async {
    final File file = File(path);
    if (!file.existsSync()) {
      // Android reclaims camera temp files, so the file a queued upload names may be gone
      // by the time it runs. A missing file is a real, ordinary state — not a crash.
      throw FailureMapper.of(FailureKind.notFound);
    }

    if (_resumableIsMissing) {
      return _plain.send(
        path,
        mimeType: mimeType,
        onProgress: onProgress,
        offsetBytes: offsetBytes,
      );
    }

    final int total = await file.length();
    final String key = '$path:$total';

    // **Reuse the session before beginning one.** This is the difference between resuming
    // and restarting: `_begin` cannot find an existing upload, so an attempt that calls it
    // has already thrown away everything the last attempt sent.
    String? held = _live[key];
    int? resumedFrom;
    if (held != null) {
      try {
        resumedFrom = await _receivedBytes(held);
      } on Object catch (error) {
        // **Only the server gets to say the session is gone.** Asking can fail for two
        // completely different reasons and they need opposite answers: a `404` means the
        // fragment really is not there any more — purged by the abandoned-upload cron —
        // and beginning again is correct. Anything else means the question did not get
        // through, and throwing the session away on *that* discards every byte the last
        // attempt landed.
        //
        // Watched happening on a real phone: a chunk timed out with 13 MB stored, the
        // status request that followed timed out too, and treating it as "gone" restarted
        // a 28 MB upload from zero on mobile data.
        if (failureOf(error)?.kind != FailureKind.notFound) rethrow;
        QDiagnostics.debugPrint(
          '[upload] the server no longer holds this upload; beginning a new one '
          '(`WN-221`)',
        );
        _live.remove(key);
        held = null;
      }
    }

    final String uploadId;
    try {
      uploadId = held ?? await _begin(path, mimeType, total);
    } on Object catch (error) {
      // The server has no resumable uploads. Not a retry, not a rejected document: a
      // different route does the same job, and this one is the only one some deployments
      // have.
      // `FailureMapper`, not `failureOf`: the mapped failure is what the interceptor
      // attaches, and the raw `DioException` is what arrives when this transport is used
      // without one. Both mean the same 404.
      if (FailureMapper.map(error).kind != FailureKind.notFound ||
          held != null) {
        rethrow;
      }
      QDiagnostics.debugPrint(
        '[upload] this server has no resumable uploads; sending in one piece instead '
        '(`WN-292`)',
      );
      _resumableIsMissing = true;
      return _plain.send(
        path,
        mimeType: mimeType,
        onProgress: onProgress,
        offsetBytes: 0,
      );
    }
    _live[key] = uploadId;

    // Always asked, never assumed: the server knows what it actually holds, and a resume
    // that trusted the client's tally would skip a chunk that never landed. On a resume
    // that question has just been answered, above, by the session that was kept.
    int sent = resumedFrom ?? await _receivedBytes(uploadId);
    onProgress(sent, total);

    final RandomAccessFile handle = await file.open();
    try {
      while (sent < total) {
        await handle.setPosition(sent);
        final int size = sent + chunkBytes > total ? total - sent : chunkBytes;
        final List<int> chunk = await handle.read(size);
        if (chunk.isEmpty) {
          // The file shrank underneath us. Reporting success would upload a document that
          // is not the one the user chose.
          throw FailureMapper.of(FailureKind.conflict);
        }
        sent = await _append(uploadId, sent, chunk);
        onProgress(sent, total);
      }
    } finally {
      await handle.close();
    }

    final UploadReceipt receipt = await _complete(uploadId);
    // Sent and assembled. Holding the id past this point would have the next upload of the
    // same file resume a session the server has already closed.
    _live.remove(key);
    return receipt;
  }

  Future<String> _begin(String path, String mimeType, int total) async {
    final Response<Object?> response = await _dio.post<Object?>(
      sessionsEndpoint,
      data: <String, Object?>{
        'filename': path.split(Platform.pathSeparator).last,
        'mimeType': mimeType,
        'totalBytes': total,
      },
    );
    final Object? body = response.data;
    final Object? id = body is Map<String, Object?> ? body['uploadId'] : null;
    // No id means there is nowhere to send the bytes. Sending them anyway would be a
    // progress bar over nothing.
    if (id is! String || id.isEmpty) {
      QDiagnostics.debugPrint(
        '[upload] begin returned no uploadId — cannot start (`WN-221`)',
      );
      throw FailureMapper.of(FailureKind.server);
    }
    return id;
  }

  Future<int> _receivedBytes(String uploadId) async {
    final Response<Object?> response = await _dio.get<Object?>(
      sessionEndpoint(uploadId),
    );
    return _bytesFrom(response.data);
  }

  Future<int> _append(String uploadId, int offset, List<int> chunk) async {
    final Response<Object?> response = await _dio.patch<Object?>(
      sessionEndpoint(uploadId),
      data: Stream<List<int>>.value(chunk),
      options: Options(
        headers: <String, Object?>{
          offsetHeader: offset,
          Headers.contentTypeHeader: 'application/octet-stream',
          Headers.contentLengthHeader: chunk.length,
        },
      ),
    );
    final int received = _bytesFrom(response.data);
    if (received <= offset) {
      // The server accepted the request but is no further on. Continuing would loop
      // forever against a server that is not storing anything.
      QDiagnostics.debugPrint(
        '[upload] chunk accepted but the server did not advance: '
        'sent at offset $offset, server holds $received (`WN-221`)',
      );
      throw FailureMapper.of(FailureKind.server);
    }
    return received;
  }

  static int _bytesFrom(Object? body) {
    final Object? received = body is Map<String, Object?>
        ? body['receivedBytes']
        : null;
    if (received is int) return received;
    if (received is num) return received.toInt();
    // An unreadable offset is not zero. Restarting from zero on a bad reply would send the
    // whole document again, which is the outcome this ticket exists to prevent.
    QDiagnostics.debugPrint(
      '[upload] no readable `receivedBytes` in the reply (`WN-221`)',
    );
    throw FailureMapper.of(FailureKind.server);
  }

  Future<UploadReceipt> _complete(String uploadId) async {
    // **What the server answered, when it refuses the last step** (`WN-221`).
    //
    // Completion is where every byte has already arrived and the document still does not
    // exist, so it is the failure the user pays most for — and the one the queue's log
    // could say least about. `FailureMapper` folds every status it does not name into
    // `unknown`, which reaches the log as `QL90` and identifies nothing: a refused
    // assembly, a closed connection and a status nobody mapped all read the same. The
    // status and the Dio type are what tell them apart.
    final Response<Object?> response;
    try {
      response = await _dio.post<Object?>(completeEndpoint(uploadId));
    } on DioException catch (error) {
      QDiagnostics.debugPrint(
        '[upload] complete refused: type=${error.type.name} '
        'status=${error.response?.statusCode ?? 'none'} '
        'cause=${error.error?.runtimeType ?? 'none'}',
      );
      rethrow;
    }
    final Object? body = response.data;
    final Map<String, Object?>? map = body is Map<String, Object?>
        ? body
        : null;
    final Object? id = map?['fileObjectId'];
    if (id is! String || id.isEmpty) {
      // A 2xx with no id means the document is somewhere the app can never refer to again.
      QDiagnostics.debugPrint(
        '[upload] complete returned no fileObjectId (`WN-221`)',
      );
      throw FailureMapper.of(FailureKind.server);
    }
    // The type the assembled file was **stored** as, which is the one thing that says
    // whether the Word document the user chose reached the notary as a PDF (`WN-222`).
    // Missing on an older server: reported as unknown, never assumed to be what was sent.
    final Object? mime = map?['mimeType'];
    return UploadReceipt(
      fileObjectId: id,
      mimeType: mime is String && mime.isNotEmpty ? mime : null,
      hasPriorSignatures: map?['priorSignatures'] is Map,
    );
  }
}
