import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';

/// Why the in-person gate is not open yet (`PresenceBlockedReasonEnum`,
/// `session-presence.schema.ts`).
enum PresenceBlockedReason {
  /// This party has not been captured yet.
  selfNotCaptured,

  /// This party's capture is older than the freshness window.
  selfStale,

  /// The notary has not set the signing location yet.
  counterpartAbsent,

  /// The notary's signing location has expired.
  counterpartStale,

  /// This party is outside the radius around the notary.
  tooFar,

  /// Today's liveness check is missing.
  livenessMissing,

  /// No verified location on file.
  locationMissing,

  /// The fix was too loose to rule on.
  gpsAccuracyLow,

  /// A reason this build has never seen. Treated as blocked, never as open.
  other;

  static PresenceBlockedReason? fromWire(Object? raw) => switch (raw) {
    null => null,
    'self_not_captured' => PresenceBlockedReason.selfNotCaptured,
    'self_stale' => PresenceBlockedReason.selfStale,
    'counterpart_absent' => PresenceBlockedReason.counterpartAbsent,
    'counterpart_stale' => PresenceBlockedReason.counterpartStale,
    'too_far' => PresenceBlockedReason.tooFar,
    'liveness_missing' => PresenceBlockedReason.livenessMissing,
    'location_missing' => PresenceBlockedReason.locationMissing,
    'gps_accuracy_low' => PresenceBlockedReason.gpsAccuracyLow,
    _ => PresenceBlockedReason.other,
  };
}

/// The mutual presence gate, as the server last computed it
/// (`PresenceStatusResultSchema` / `PresenceCaptureResultSchema`).
@immutable
class PresenceStatus {
  const PresenceStatus({
    required this.gateOpen,
    required this.blockedReason,
    this.distanceMeters,
    this.radiusMeters,
    this.captured,
  });

  /// Both parties are present and inside the radius. The only field that opens signing.
  final bool gateOpen;

  final PresenceBlockedReason? blockedReason;

  /// How far this party is from the notary's anchor, when the server measured it.
  final int? distanceMeters;

  /// The allowed radius (`SESSION_PROXIMITY_MAX_M`, 50 m by default). Read from the
  /// server, never assumed.
  final int? radiusMeters;

  /// Only on a capture response: whether this call stored a capture.
  final bool? captured;

  /// Unreadable reads as closed: a gate that cannot be read has not opened.
  static PresenceStatus fromJson(Map<String, Object?> json) {
    int? whole(Object? v) => v is num ? v.round() : null;
    return PresenceStatus(
      gateOpen: json['gateOpen'] == true,
      blockedReason: PresenceBlockedReason.fromWire(json['blockedReason']),
      distanceMeters: whole(json['distanceMeters']),
      radiusMeters: whole(json['radiusMeters']),
      captured: json['captured'] is bool ? json['captured'] as bool : null,
    );
  }
}

/// The in-person presence gate (`/sessions/presence/*`).
abstract interface class PresenceClient {
  /// Persists this party's verified fix and computes proximity to the notary.
  ///
  /// Throws what the shell made of a refusal (FND-6), which is how a missing liveness pass
  /// or an unverified location reaches the screen in approved copy.
  Future<PresenceStatus> capture({
    required String appointmentId,
    required double latitude,
    required double longitude,
    double? accuracyMeters,
  });

  /// Where the gate stands now.
  Future<PresenceStatus> status(String appointmentId);
}

/// The shipped client.
class HttpPresenceClient implements PresenceClient {
  const HttpPresenceClient(this._dio);

  final Dio _dio;

  /// `POST /sessions/presence/capture`.
  static String get captureEndpoint =>
      '${ApiConstants.versionedUrl}/sessions/presence/capture';

  /// `GET /sessions/presence/status`.
  static String get statusEndpoint =>
      '${ApiConstants.versionedUrl}/sessions/presence/status';

  @override
  Future<PresenceStatus> capture({
    required String appointmentId,
    required double latitude,
    required double longitude,
    double? accuracyMeters,
  }) async {
    final Response<Object?> response = await _dio.post<Object?>(
      captureEndpoint,
      data: <String, Object?>{
        'appointmentId': appointmentId,
        'latitude': latitude,
        'longitude': longitude,
        'accuracyMeters': ?accuracyMeters,
      },
    );
    return _read(response.data);
  }

  @override
  Future<PresenceStatus> status(String appointmentId) async {
    final Response<Object?> response = await _dio.get<Object?>(
      statusEndpoint,
      queryParameters: <String, Object?>{'appointmentId': appointmentId},
    );
    return _read(response.data);
  }

  static PresenceStatus _read(Object? body) {
    if (body is! Map<String, Object?>) {
      throw FailureMapper.of(FailureKind.server);
    }
    final Object? inner = body['data'];
    return PresenceStatus.fromJson(
      inner is Map<String, Object?> ? inner : body,
    );
  }
}

/// Used where the gate must not be asked: refuses.
class UnavailablePresenceClient implements PresenceClient {
  const UnavailablePresenceClient();

  @override
  Future<PresenceStatus> capture({
    required String appointmentId,
    required double latitude,
    required double longitude,
    double? accuracyMeters,
  }) async => throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<PresenceStatus> status(String appointmentId) async =>
      throw FailureMapper.of(FailureKind.unknown);
}
