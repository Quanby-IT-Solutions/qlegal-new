import 'package:dio/dio.dart';

import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/core/constants/api_constants.dart';

/// Reads a stored file's bytes (`WN-241`).
///
/// **Bytes, not an address.** `/files/{id}` is bearer-guarded, so a URL handed to the
/// operating system arrives without the token and is refused. Whatever is going to open the
/// file has to be given the file.
///
/// Deliberately small and separate from `HttpDocumentSource`, which maps rows: this reads
/// one file and knows nothing about lists, statuses or the three row kinds above it.
class DocumentFileReader {
  const DocumentFileReader(this._dio);

  final Dio _dio;

  /// The same route the delivery downloader uses. One document, two callers, one address.
  static String endpoint(String fileObjectId) =>
      '${ApiConstants.versionedUrl}/files/$fileObjectId';

  Future<List<int>> bytes(String fileObjectId) async {
    final Response<List<int>> response = await _dio.get<List<int>>(
      endpoint(fileObjectId),
      options: Options(responseType: ResponseType.bytes),
    );
    final List<int>? data = response.data;
    // **A zero-byte document is worse than none** — it is the one a user would take to a
    // bank. Nothing is handed on unless there is something to hand.
    if (data == null || data.isEmpty) {
      throw FailureMapper.of(FailureKind.server);
    }
    return data;
  }
}
