import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/api/provider_call_options.dart';

/// `StartSessionRecordingResultSchema`, keeping the reason word: `finalizing` is retried
/// and `failed` gives the next reconnect another try.
class RecordingStart {
  const RecordingStart({required this.active, this.reason});

  final bool active;
  final String? reason;

  bool get canTryAgain =>
      !active && (reason == 'failed' || reason == 'finalizing');
}

/// How long to wait, and how often to ask, while the previous recording part is still
/// wrapping up (web's `start-recording-retry.ts`).
const Duration recordingRetryDelay = Duration(seconds: 3);
const int recordingMaxAttempts = 5;

/// The live REN meeting's writes: recording, pause and resume, the notary covering an
/// extension, and the two no-show cancellations.
class RenMeetingClient {
  /// [dio] is asked for on each call, so holding a client costs a screen nothing.
  const RenMeetingClient(this._readDio);

  final Dio Function() _readDio;
  Dio get _dio => _readDio();

  static String _session(String roomId) =>
      '${ApiConstants.versionedUrl}/sessions/$roomId';

  /// Starts the server recording, only for an appointment whose booking asked for one
  /// (`SessionAppointment.shouldAutoRecord`), as web does after it connects.
  Future<RecordingStart> startRecording(String roomId) async {
    final Object? body = (await _dio.post<Object?>(
      '${_session(roomId)}/recording/start',
    )).data;
    if (body is! Map) return const RecordingStart(active: false);
    final Object? reason = body['reason'];
    return RecordingStart(
      active: body['recordingActive'] == true,
      reason: reason is String ? reason : null,
    );
  }

  /// The notary left: the server freezes the countdown.
  Future<void> pause(String roomId) async {
    await _dio.post<Object?>('${_session(roomId)}/meeting/pause');
  }

  /// The notary is back. Returns the meeting's end with the paused time added, when the
  /// server states one.
  Future<DateTime?> resume(String roomId) async {
    final Object? body = (await _dio.post<Object?>(
      '${_session(roomId)}/meeting/resume',
    )).data;
    final Object? ends = body is Map ? body['meetingEndsAt'] : null;
    return ends is String ? DateTime.tryParse(ends) : null;
  }

  /// Drops the client's unpaid ₱50 wait and grants the block at the notary's cost.
  Future<DateTime?> coverExtension(
    String appointmentId, {
    required String reason,
    required String idempotencyKey,
  }) async {
    final Object? body = (await _dio.post<Object?>(
      '${ApiConstants.versionedUrl}/sessions/meeting-time-block/switch-to-enp-fault',
      data: <String, Object?>{
        'appointmentId': appointmentId,
        'reason': reason,
        'idempotencyKey': idempotencyKey,
      },
      options: providerCallOptions(),
    )).data;
    final Object? ends = body is Map ? body['meetingEndsAt'] : null;
    return ends is String ? DateTime.tryParse(ends) : null;
  }

  Future<void> cancelNoShow(
    String appointmentId, {
    required bool clientMissing,
  }) async {
    await _dio.post<Object?>(
      '${ApiConstants.versionedUrl}/appointments/$appointmentId/'
      '${clientMissing ? 'client-no-show' : 'enp-no-show'}',
      data: <String, Object?>{},
      options: providerCallOptions(),
    );
  }
}

final Provider<RenMeetingClient> renMeetingClientProvider =
    Provider<RenMeetingClient>(
      (Ref ref) => RenMeetingClient(() => ref.read(dioProvider)),
    );
