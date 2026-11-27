import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';

/// Where a per-appointment liveness check has got to (`WN-191`).
///
/// **Per appointment, not per user.** `lobbyCheck` looks for a row in
/// `liveness_validations` matching this user *and this appointment* with `status: 'pass'`.
/// A user who passed liveness for last week's notarisation is not admitted to today's, and
/// that is deliberate: the check exists to prove the person in front of the camera right
/// now is the account holder.
class SessionLiveness {
  const SessionLiveness({required this.isVerified, this.wasRefused = false});

  /// Nothing is known yet, and **that is not a pass**.
  const SessionLiveness.unknown() : isVerified = false, wasRefused = false;

  final bool isVerified;

  /// The provider ran and said no — a different sentence from "not done yet", because the
  /// user has already tried and needs to know it failed rather than that it is pending.
  final bool wasRefused;

  static SessionLiveness fromJson(Map<String, Object?> json) {
    final Object? decision = json['decision'];
    final bool approved =
        decision is Map<String, Object?> && decision['isApproved'] == true;
    return SessionLiveness(
      // Anything unreadable reads as NOT verified. The failure that matters here is
      // admitting someone whose check never passed.
      isVerified: json['isVerified'] == true,
      wasRefused: decision is Map<String, Object?> && !approved,
    );
  }
}

/// What starting the hosted check produced.
class LivenessStart {
  const LivenessStart({
    required this.transactionId,
    this.redirectUrl,
    this.alreadyVerified = false,
  });

  final String transactionId;

  /// Null when the server recorded a pass without opening the provider.
  final String? redirectUrl;
  final bool alreadyVerified;

  bool get canOpen => (redirectUrl ?? '').isNotEmpty;

  static LivenessStart fromJson(Map<String, Object?> json) => LivenessStart(
    transactionId: json['transactionId'] as String? ?? '',
    redirectUrl: json['redirectUrl'] as String?,
    alreadyVerified: json['alreadyVerified'] == true,
  );
}

/// The three calls behind the lobby's identity check (VID-1, FR-VID-01).
abstract interface class SessionLivenessClient {
  Future<SessionLiveness> status(String appointmentId);
  Future<LivenessStart> start(String appointmentId);
  Future<SessionLiveness> complete(String appointmentId, String transactionId);
}

/// The shipped client.
///
/// **The same hosted-redirect shape as the quote payment** (`WN-186`): the provider owns
/// the capture, the app opens it in the browser and asks the server what happened
/// afterwards. Nothing about the selfie passes through this app, which is the point — a
/// liveness check the client could influence would not be one.
class HttpSessionLivenessClient implements SessionLivenessClient {
  const HttpSessionLivenessClient(this._dio);

  final Dio _dio;

  static String get statusEndpoint =>
      '${ApiConstants.versionedUrl}/sessions/liveness/status';
  static String get startEndpoint =>
      '${ApiConstants.versionedUrl}/sessions/liveness/start';
  static String get completeEndpoint =>
      '${ApiConstants.versionedUrl}/sessions/liveness/complete';

  @override
  Future<SessionLiveness> status(String appointmentId) async {
    final Response<Object?> response = await _dio.get<Object?>(
      statusEndpoint,
      queryParameters: <String, Object?>{'appointmentId': appointmentId},
    );
    final Object? body = response.data;
    if (body is! Map<String, Object?>) return const SessionLiveness.unknown();
    return SessionLiveness.fromJson(body);
  }

  @override
  Future<LivenessStart> start(String appointmentId) async {
    final Response<Object?> response = await _dio.post<Object?>(
      startEndpoint,
      data: <String, Object?>{'appointmentId': appointmentId},
    );
    final Object? body = response.data;
    if (body is! Map<String, Object?>) {
      return const LivenessStart(transactionId: '');
    }
    return LivenessStart.fromJson(body);
  }

  @override
  Future<SessionLiveness> complete(
    String appointmentId,
    String transactionId,
  ) async {
    final Response<Object?> response = await _dio.post<Object?>(
      completeEndpoint,
      data: <String, Object?>{
        'appointmentId': appointmentId,
        'transactionId': transactionId,
      },
    );
    final Object? body = response.data;
    if (body is! Map<String, Object?>) return const SessionLiveness.unknown();
    // `complete` answers with its own shape — a status and a decision, no `isVerified`.
    final Object? decision = body['decision'];
    final bool approved =
        decision is Map<String, Object?> && decision['isApproved'] == true;
    return SessionLiveness(
      isVerified: body['status'] == 'VERIFIED',
      wasRefused:
          body['status'] == 'REJECTED' || (decision != null && !approved),
    );
  }
}

/// Used where liveness must not be asked for.
///
/// Reports unknown rather than throwing: the lobby treats unknown as "not passed and not
/// blocked", which is the honest answer when nothing was asked.
class UnavailableSessionLivenessClient implements SessionLivenessClient {
  const UnavailableSessionLivenessClient();

  @override
  Future<SessionLiveness> status(String _) async =>
      const SessionLiveness.unknown();

  @override
  Future<LivenessStart> start(String _) async =>
      const LivenessStart(transactionId: '');

  @override
  Future<SessionLiveness> complete(
    String appointmentId,
    String transactionId,
  ) async => const SessionLiveness.unknown();
}
