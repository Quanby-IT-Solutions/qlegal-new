import 'package:dio/dio.dart';
import 'package:mobile/core/constants/api_constants.dart';

/// One stored PDF made from a capture's pages (MUL-2).
class CombinedPages {
  const CombinedPages({required this.fileObjectId, this.mimeType});

  final String fileObjectId;
  final String? mimeType;
}

/// Asks the server to join a capture's uploaded pages into one document (MUL-2).
///
/// **On the server, never on the phone.** A photographed deed is one instrument: booked as
/// one document, plotted once, signed once, billed once. The client must not assemble a PDF
/// it will later be asked to attest to, so the pages are uploaded as they are and the
/// server joins them.
abstract interface class PageCombiner {
  /// The combined document, or null when this server has no combine route yet.
  ///
  /// Null is the deployment gap, not a failure: the pages stay as they were, which is what
  /// every build before MUL-2 did. Any other refusal throws.
  Future<CombinedPages?> combine(List<String> fileObjectIds, {String? title});
}

class HttpPageCombiner implements PageCombiner {
  const HttpPageCombiner(this._dio);

  final Dio _dio;

  static String get endpoint => '${ApiConstants.versionedUrl}/files/combine';

  @override
  Future<CombinedPages?> combine(
    List<String> fileObjectIds, {
    String? title,
  }) async {
    final Response<Object?> response;
    try {
      response = await _dio.post<Object?>(
        endpoint,
        data: <String, Object?>{
          'fileObjectIds': fileObjectIds,
          if ((title ?? '').trim().isNotEmpty) 'title': title!.trim(),
        },
      );
    } on DioException catch (error) {
      final int? status = error.response?.statusCode;
      if (status == 404 || status == 405) return null;
      rethrow;
    }
    final Object? body = response.data;
    final Object? id = body is Map ? body['fileObjectId'] : null;
    if (id is! String || id.isEmpty) {
      throw const FormatException('The combined document has no id');
    }
    return CombinedPages(
      fileObjectId: id,
      mimeType: body is Map ? body['mimeType'] as String? : null,
    );
  }
}
