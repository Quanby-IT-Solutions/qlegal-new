import 'package:dio/dio.dart';
import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/services/api/provider_call_options.dart';

/// ENP document preparation uses the same endpoints as the web meeting.
class EnpSessionDocuments {
  EnpSessionDocuments(this.dio);
  final Dio dio;
  String _document(String meetingId, String documentId) =>
      '${ApiConstants.versionedUrl}/sessions/meetings/$meetingId/documents/$documentId';

  Future<List<Map<String, dynamic>>> documents(String id) async => _list(
    (await dio.get<Object?>(
      '${ApiConstants.versionedUrl}/appointments/$id/attachments',
    )).data,
  );

  /// With [documentId] the server also marks what that document says about each
  /// person, `documentUploaderRequesterOnly` among it.
  Future<List<Map<String, dynamic>>> participants(
    String id, {
    String? documentId,
  }) async => _list(
    (await dio.get<Object?>(
      '${ApiConstants.versionedUrl}/sessions/meetings/$id/signer-participants',
      queryParameters: <String, Object?>{'documentId': ?documentId},
    )).data,
  );

  /// The client's government ID images for the document being looked at.
  Future<Map<String, dynamic>> clientKycId(
    String id,
    String documentId,
  ) async => _map(
    (await dio.get<Object?>(
      '${ApiConstants.versionedUrl}/sessions/meetings/$id/client-kyc-id',
      queryParameters: <String, Object?>{'documentId': documentId},
    )).data,
  );
  Future<List<Map<String, dynamic>>> assignments(String id, String doc) async =>
      _list(
        _map(
          (await dio.get<Object?>(
            '${_document(id, doc)}/signer-assignments',
          )).data,
        )['signers'],
      );
  Future<void> createProject(String id, String doc) async {
    await dio.post<Object?>(
      '${ApiConstants.versionedUrl}/appointments/$id/meeting-documents/$doc/create-project',
      data: <String, Object?>{},
      options: providerCallOptions(),
    );
  }

  String _meetingDocument(String id, String doc) =>
      '${ApiConstants.versionedUrl}/appointments/$id/meeting-documents/$doc';

  /// The notary's fee for one document. A fee of zero needs [remarks].
  Future<void> setFee(
    String id,
    String doc, {
    required int feePhp,
    String? remarks,
  }) async {
    await dio.put<Object?>(
      '${_meetingDocument(id, doc)}/fee',
      data: <String, Object?>{'feePhp': feePhp, 'feeRemarks': ?remarks},
    );
  }

  /// Takes a document with no assigned signers out of the session.
  Future<void> remove(String id, String doc) async {
    await dio.delete<Object?>(_meetingDocument(id, doc));
  }

  Future<void> assign(
    String id,
    String doc,
    List<Map<String, dynamic>> signers,
  ) async {
    await dio.put<Object?>(
      '${_document(id, doc)}/signers',
      data: {'signers': signers},
    );
  }

  static Map<String, dynamic> _map(Object? data) {
    if (data is! Map) throw const FormatException('Invalid session response');
    return Map<String, dynamic>.from(data);
  }

  static List<Map<String, dynamic>> _list(Object? data) {
    if (data is! List) throw const FormatException('Invalid session response');
    return data.map(_map).toList();
  }
}
