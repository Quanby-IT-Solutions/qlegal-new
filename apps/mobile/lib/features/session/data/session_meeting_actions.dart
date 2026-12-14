import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/api/provider_call_options.dart';

/// The meeting's extension, payment, recording and document writes that web's meeting
/// page offers. Every write is a POST, PUT or DELETE the server authorises; none is
/// retried by the transport.
class SessionMeetingActions {
  const SessionMeetingActions(this._readDio);

  /// Read on first use, so drawing the room needs no transport.
  final Dio Function() _readDio;
  Dio get _dio => _readDio();

  static String _appointment(String id) =>
      '${ApiConstants.versionedUrl}/appointments/$id';
  static String get _block =>
      '${ApiConstants.versionedUrl}/sessions/meeting-time-block';

  static Map<String, Object?> _map(Object? body) {
    final Object? inner = body is Map && body['data'] is Map
        ? body['data']
        : body;
    return inner is Map
        ? Map<String, Object?>.from(inner)
        : const <String, Object?>{};
  }

  Future<Map<String, Object?>> _post(
    String url,
    Map<String, Object?> data,
  ) async => _map(
    (await _dio.post<Object?>(
      url,
      data: data,
      options: providerCallOptions(),
    )).data,
  );

  /// Whether another block can be asked for or decided, and where a request stands.
  Future<Map<String, Object?>> extensionChoice(String id) async =>
      _map((await _dio.get<Object?>('$_block/unfinished-choice/$id')).data);

  Future<void> requestExtension(String id, String idempotencyKey) => _post(
    '$_block/client-request',
    <String, Object?>{'appointmentId': id, 'idempotencyKey': idempotencyKey},
  );

  Future<void> rejectExtension(String id) => _post(
    '$_block/client-request/reject',
    <String, Object?>{'appointmentId': id},
  );

  Future<void> approveExtension(String id) => _post(
    '$_block/unfinished-choice/extend',
    <String, Object?>{'appointmentId': id},
  );

  Future<void> coverByEnp(
    String id, {
    required String reason,
    required String idempotencyKey,
  }) => _post('$_block/enp-fault', <String, Object?>{
    'appointmentId': id,
    'reason': reason,
    'idempotencyKey': idempotencyKey,
  });

  Future<Map<String, Object?>> payment(String id) async => _map(
    (await _dio.get<Object?>('${_appointment(id)}/meeting-payment')).data,
  );

  /// Creates or refreshes the checkout.
  Future<Map<String, Object?>> startPayment(String id) =>
      _post('${_appointment(id)}/meeting-payment', const <String, Object?>{});

  Future<List<Map<String, Object?>>> recordings(String id) async {
    final Object? body = (await _dio.get<Object?>(
      '${_appointment(id)}/meeting-recordings',
    )).data;
    final Object? list = body is Map ? body['data'] : body;
    return <Map<String, Object?>>[
      if (list is List)
        for (final Object? row in list)
          if (row is Map) Map<String, Object?>.from(row),
    ];
  }

  Future<void> deleteRecording(String id, String fileObjectId) async {
    await _dio.delete<Object?>(
      '${_appointment(id)}/meeting-recordings/$fileObjectId',
    );
  }
}

final Provider<SessionMeetingActions> sessionMeetingActionsProvider =
    Provider<SessionMeetingActions>(
      (Ref ref) => SessionMeetingActions(() => ref.read(dioProvider)),
    );

/// The server's own sentence for a refusal, or a plain one. Raw transport errors are
/// never shown.
String sessionActionError(Object error) {
  if (error is DioException) {
    final int status = error.response?.statusCode ?? 0;
    final Object? body = error.response?.data;
    if (status >= 400 && status < 500 && body is Map) {
      final Object? nested = body['error'];
      final Object? message = nested is Map
          ? nested['message']
          : body['message'];
      if (message is String &&
          message.trim().isNotEmpty &&
          message.length <= 500) {
        return message.trim();
      }
    }
  }
  return 'Could not complete that. Try again.';
}
