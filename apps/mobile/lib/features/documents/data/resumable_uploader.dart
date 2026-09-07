import 'dart:io';

import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/documents/data/document_uploader.dart';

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
class ResumableDocumentUploader implements DocumentUploader {
  const ResumableDocumentUploader(this._dio);

  final Dio _dio;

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

  @override
  bool get supportsResume => true;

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

    final int total = await file.length();
    final String uploadId = await _begin(path, mimeType, total);

    // Always asked, never assumed: the server knows what it actually holds, and a resume
    // that trusted the client's tally would skip a chunk that never landed.
    int sent = await _receivedBytes(uploadId);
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

    return _complete(uploadId);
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
    final Response<Object?> response = await _dio.post<Object?>(
      completeEndpoint(uploadId),
    );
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
    );
  }
}
