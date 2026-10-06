import 'package:dio/dio.dart';
import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/features/session/data/docusign_return.dart';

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
  Future<List<Map<String, dynamic>>> participants(String id) async => _list(
    (await dio.get<Object?>(
      '${ApiConstants.versionedUrl}/sessions/meetings/$id/signer-participants',
    )).data,
  );
  Future<Map<String, dynamic>> signers(String id, String doc) async => _map(
    (await dio.get<Object?>(
      '${_document(id, doc)}/signers',
      queryParameters: {'awaitDoconchainSync': true},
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
    );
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

  Future<String> plotLink(String id, String doc) async {
    final data = _map(
      (await dio.post<Object?>(
        '${_document(id, doc)}/plot-link',
        data: <String, Object?>{},
      )).data,
    );
    return normalizePlotLink(data['plotLink'] as String? ?? '');
  }

  Future<void> confirmPlot(String id, String doc) async {
    final result = _map(
      (await dio.post<Object?>(
        '${_document(id, doc)}/plot-complete',
        data: <String, Object?>{},
      )).data,
    );
    if (result['ok'] != true) {
      throw const FormatException('Plot confirmation failed');
    }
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

/// Sender returns are distinct from recipient signatures. Explicit send only.
bool plotReturnSent(String url) {
  final end = DocusignReturn.parse(url);
  return end != null &&
      Uri.tryParse(url)?.queryParameters['kind'] != 'sign' &&
      end.event == 'send';
}

/// Mirrors the web plot-link normalizer without resolving one-time short links.
String normalizePlotLink(String link) {
  final uri = Uri.tryParse(link.trim());
  if (uri == null ||
      !['https', 'http'].contains(uri.scheme) ||
      uri.host.isEmpty) {
    throw const FormatException('Invalid plot link');
  }
  final host = uri.host.toLowerCase();
  if (uri.path.endsWith('/quicksign/docusign-return') ||
      host == 'link.doconchain.com' ||
      host == 'docusign.com' ||
      host.endsWith('.docusign.com') ||
      host == 'docusign.net' ||
      host.endsWith('.docusign.net')) {
    return uri.toString();
  }
  final query = Map<String, String>.from(uri.queryParameters);
  final pathSession =
      uri.pathSegments.length == 1 &&
      !uri.pathSegments.single.startsWith('plot-mock') &&
      RegExp(r'^[A-Za-z0-9_-]{6,}$').hasMatch(uri.pathSegments.single);
  final tokenSession = [
    'token',
    'api_token',
    'apiToken',
  ].any(query.containsKey);
  if ((!pathSession && !tokenSession) ||
      query['signer_role']?.toLowerCase() == 'viewer') {
    throw const FormatException(
      'Plot link is missing API workspace parameters',
    );
  }
  query.putIfAbsent('page', () => '1');
  query.addAll({'api': 'true', 'user_type': 'ENTERPRISE_API', 'rm': 'true'});
  return uri.replace(queryParameters: query).toString();
}
