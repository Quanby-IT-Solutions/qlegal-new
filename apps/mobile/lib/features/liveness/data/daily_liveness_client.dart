import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/features/session/data/http_session_liveness.dart';

/// The once-per-day selfie check (`/sessions/liveness/daily/*`).
///
/// **Not the same check as the lobby's, and not interchangeable with it.** Both run the
/// same HyperVerge workflow and answer in the same shapes, which is why the models here are
/// [SessionLiveness] and [LivenessStart] rather than copies — but they write different
/// tables, and the backend reads them for different callers:
///
/// * `daily_liveness_validations`, keyed on the user and the **Asia/Manila calendar date**.
///   `lobbyCheck` requires a pass here for an authenticated party (`mode: "daily"`), and
///   `hasLivenessPass` accepts it for IEN presence.
/// * `liveness_validations`, keyed on the user and the **appointment**. Only guests joining
///   on an invite token are checked against it (`mode: "appointment"`).
///
/// Mobile never sends a `guestInviteToken`, so every join from a phone takes the
/// authenticated-party branch — which means the daily pass is the only one that admits, and
/// the per-appointment check [SessionLivenessClient] runs could never satisfy the gate. A
/// user completed a selfie, the lobby row turned green, and the gate still refused with
/// "Complete today's liveness check on your Profile before joining." pointing at a screen
/// that did not exist here. Web moved its lobby to this pair (`DailyLivenessSessionGate`);
/// this is the same move.
abstract interface class DailyLivenessClient {
  /// Whether today's check has passed, for today's Manila date.
  ///
  /// Takes no appointment: that is the whole difference. One pass covers every meeting the
  /// user joins that day.
  Future<SessionLiveness> status();

  /// Opens the hosted workflow.
  ///
  /// **Sends no `returnPath`, deliberately.** The contract takes one, but the server
  /// prefixes it with the *web* app's base URL and the provider redirects a browser there —
  /// a path into this app would resolve to nothing. Omitting it takes the server's default
  /// (`/profile?focus=liveness`), which is a real page for whoever is looking at the
  /// browser, while the app finishes the attempt itself through [complete] on resume.
  ///
  /// Throws when identity is not verified: the server answers `PRECONDITION_FAILED` with
  /// "Complete identity verification on your Profile first, then run today's liveness
  /// check." — a different refusal from a failed check, and one with its own remedy.
  Future<LivenessStart> start();

  /// Asks the server what the provider decided for [transactionId].
  Future<SessionLiveness> complete(String transactionId);
}

/// The shipped client.
class HttpDailyLivenessClient implements DailyLivenessClient {
  const HttpDailyLivenessClient(this._dio);

  final Dio _dio;

  static String get statusEndpoint =>
      '${ApiConstants.versionedUrl}/sessions/liveness/daily/status';
  static String get startEndpoint =>
      '${ApiConstants.versionedUrl}/sessions/liveness/daily/start';
  static String get completeEndpoint =>
      '${ApiConstants.versionedUrl}/sessions/liveness/daily/complete';

  @override
  Future<SessionLiveness> status() async {
    final Response<Object?> response = await _dio.get<Object?>(statusEndpoint);
    final Object? body = response.data;
    if (body is! Map<String, Object?>) return const SessionLiveness.unknown();
    return SessionLiveness.fromJson(body);
  }

  @override
  Future<LivenessStart> start() async {
    final Response<Object?> response = await _dio.post<Object?>(
      startEndpoint,
      data: const <String, Object?>{},
    );
    final Object? body = response.data;
    if (body is! Map<String, Object?>) {
      return const LivenessStart(transactionId: '');
    }
    return LivenessStart.fromJson(body);
  }

  @override
  Future<SessionLiveness> complete(String transactionId) async {
    final Response<Object?> response = await _dio.post<Object?>(
      completeEndpoint,
      data: <String, Object?>{'transactionId': transactionId},
    );
    final Object? body = response.data;
    if (body is! Map<String, Object?>) return const SessionLiveness.unknown();
    // `complete` answers with a status and a decision rather than `isVerified`, the same
    // shape the per-appointment complete returns (`CompleteSessionLivenessResponseSchema`).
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

/// Used where the daily check must not be asked for.
///
/// Reports unknown rather than throwing, matching
/// [UnavailableSessionLivenessClient]: nothing was asked, so nothing passed and nothing is
/// blocked.
class UnavailableDailyLivenessClient implements DailyLivenessClient {
  const UnavailableDailyLivenessClient();

  @override
  Future<SessionLiveness> status() async => const SessionLiveness.unknown();

  @override
  Future<LivenessStart> start() async => const LivenessStart(transactionId: '');

  @override
  Future<SessionLiveness> complete(String transactionId) async =>
      const SessionLiveness.unknown();
}
