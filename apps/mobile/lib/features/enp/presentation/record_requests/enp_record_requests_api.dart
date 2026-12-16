import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/features/enp/presentation/record_requests/record_request_models.dart';
import 'package:mobile/services/api/api_client.dart';

/// A released/approved document as the server returns it: `{ filename, base64 }`.
class RecordRequestDocument {
  const RecordRequestDocument({required this.filename, required this.base64});

  final String filename;
  final String base64;
}

/// LiveKit join payload for a virtual inspection (`InspectionMeetingJoinSchema`).
class InspectionMeetingJoin {
  const InspectionMeetingJoin({
    required this.token,
    required this.livekitUrl,
    required this.roomName,
    required this.displayName,
    required this.participantRole,
  });

  factory InspectionMeetingJoin.fromJson(Map<String, dynamic> json) =>
      InspectionMeetingJoin(
        token: '${json['token'] ?? ''}',
        livekitUrl: '${json['livekitUrl'] ?? ''}',
        roomName: '${json['roomName'] ?? ''}',
        displayName: '${json['displayName'] ?? ''}',
        participantRole: '${json['participantRole'] ?? ''}',
      );

  final String token;
  final String livekitUrl;
  final String roomName;
  final String displayName;

  /// `principal` or `enp`.
  final String participantRole;
}

/// The notarial record request endpoints the ENP uses (web
/// `notarial-record-requests.contract.ts`). Every action is a `POST` to
/// `/notarial-record-requests/{id}/<action>`; the id is in the path, not the body.
class EnpRecordRequestsApi {
  EnpRecordRequestsApi(this._dio);

  final Dio _dio;

  String get _base => '${ApiConstants.versionedUrl}/notarial-record-requests';

  static Object? _unwrap(Object? body) =>
      body is Map && body.containsKey('data') && body.length <= 2
      ? body['data']
      : body;

  Future<List<RecordRequestSummary>> list() async {
    final Response<Object?> response = await _dio.get<Object?>('$_base/enp');
    final Object? data = _unwrap(response.data);
    final Object? rows = data is Map ? data['items'] ?? data['requests'] : data;
    if (rows is! List) return const <RecordRequestSummary>[];
    return <RecordRequestSummary>[
      for (final Object? row in rows)
        if (row is Map) RecordRequestSummary(Map<String, dynamic>.from(row)),
    ];
  }

  Future<RecordRequestDetail> detail(String id) async {
    final Response<Object?> response = await _dio.get<Object?>('$_base/$id');
    final Object? data = _unwrap(response.data);
    return RecordRequestDetail(
      data is Map ? Map<String, dynamic>.from(data) : <String, dynamic>{},
    );
  }

  /// Runs one stage action and returns the updated request.
  Future<RecordRequestDetail> act(
    String id,
    String action, [
    Map<String, dynamic> body = const <String, dynamic>{},
  ]) async {
    final Response<Object?> response = await _dio.post<Object?>(
      '$_base/$id/$action',
      data: body,
    );
    final Object? data = _unwrap(response.data);
    return RecordRequestDetail(
      data is Map ? Map<String, dynamic>.from(data) : <String, dynamic>{},
    );
  }

  /// `GET /{id}/documents/{document}`: a document attached to the request, as a PDF.
  Future<RecordRequestDocument> document(String id, String document) async {
    final Response<Object?> response = await _dio.get<Object?>(
      '$_base/$id/documents/$document',
    );
    final Object? data = _unwrap(response.data);
    final Map<dynamic, dynamic> map = data is Map ? data : <dynamic, dynamic>{};
    return RecordRequestDocument(
      filename: '${map['filename'] ?? 'document.pdf'}',
      base64: '${map['base64'] ?? ''}',
    );
  }

  /// `POST /{id}/meeting/join`: LiveKit token for a scheduled virtual inspection (RON-157).
  Future<InspectionMeetingJoin> joinInspectionMeeting(String id) async {
    final Response<Object?> response = await _dio.post<Object?>(
      '$_base/$id/meeting/join',
    );
    final Object? data = _unwrap(response.data);
    return InspectionMeetingJoin.fromJson(
      data is Map
          ? Map<String, dynamic>.from(data)
          : <String, dynamic>{},
    );
  }
}

final Provider<EnpRecordRequestsApi> enpRecordRequestsApiProvider =
    Provider<EnpRecordRequestsApi>(
      (Ref ref) => EnpRecordRequestsApi(ref.watch(dioProvider)),
    );

/// The ENP's request list, refreshed by invalidating this provider.
final FutureProvider<List<RecordRequestSummary>> enpRecordRequestsProvider =
    FutureProvider.autoDispose<List<RecordRequestSummary>>(
      (Ref ref) => ref.watch(enpRecordRequestsApiProvider).list(),
    );

final enpRecordRequestDetailProvider = FutureProvider.autoDispose
    .family<RecordRequestDetail, String>(
      (Ref ref, String id) =>
          ref.watch(enpRecordRequestsApiProvider).detail(id),
    );
