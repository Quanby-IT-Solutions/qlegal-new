import 'dart:io';

import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/documents/data/document_uploader.dart';

/// The shipped upload transport (WIR-12, FR-DOC-01..04).
///
/// `POST /files/for-open-upload` takes a single multipart `file` field and returns
/// `{ fileObjectId, mimeType }` — the id, and the type the file was **stored** as. It is **rate-limited per user**, and there is no ranged or chunked
/// variant — which is why [supportsResume] is false and stays false until BEN-5.
class HttpDocumentUploader implements DocumentUploader {
  const HttpDocumentUploader(this._dio);

  final Dio _dio;

  static String get endpoint =>
      '${ApiConstants.versionedUrl}/files/for-open-upload';

  /// **False, and honestly so.** The route is a single multipart POST with no way to
  /// continue a part-sent body, so a retry restarts. DOC-1's upload manager reads this flag
  /// and tells the user "starting again" rather than implying progress was kept — ignoring
  /// an offset silently would be the trap (`WN-042`).
  @override
  bool get supportsResume => false;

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

    final FormData form = FormData.fromMap(<String, Object?>{
      // The server's own field name. `Multipart field \`file\` is required` is a
      // `BadRequestException`, so a wrong key here is a 400 that looks like a rejected
      // document rather than a client bug.
      'file': await MultipartFile.fromFile(
        path,
        filename: path.split(Platform.pathSeparator).last,
        // `DioMediaType` is dio's own re-export, so this needs no extra dependency —
        // adding `http_parser` directly would put a transitive package in the SBOM for one
        // parse call.
        contentType: DioMediaType.parse(mimeType),
      ),
    });

    final Response<Object?> response = await _dio.post<Object?>(
      endpoint,
      data: form,
      // Progress is reported from the transport rather than estimated. A progress bar that
      // advances on a timer is one that sits at 99% while nothing is happening.
      onSendProgress: onProgress,
    );

    final Object? body = response.data;
    final Map<String, Object?>? map = body is Map<String, Object?>
        ? body
        : null;
    final Object? id = map?['fileObjectId'];
    if (id is! String || id.isEmpty) {
      // A 2xx with no id means the document is somewhere the app can never refer to again.
      // Reporting success would leave the user believing it arrived.
      throw FailureMapper.of(FailureKind.server);
    }
    // The **stored** type (`WN-222`) — `application/pdf` for a Word document the server
    // converted, and the Word type for one it could not. Absent on a server deployed before
    // that change, which the card handles by saying nothing rather than guessing.
    final Object? mime = map?['mimeType'];
    return UploadReceipt(
      fileObjectId: id,
      mimeType: mime is String && mime.isNotEmpty ? mime : null,
      hasPriorSignatures: map?['priorSignatures'] is Map,
    );
  }
}
