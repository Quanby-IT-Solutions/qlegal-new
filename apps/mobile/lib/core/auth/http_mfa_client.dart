import 'package:dio/dio.dart';

import 'package:mobile/core/auth/mfa.dart';
import 'package:mobile/core/auth/mfa_client.dart';
import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';

/// The shipped MFA transport (WIR-7, FR-AU-03).
///
/// AUTH-2's ticket said mobile MFA was a backend gap. **It was not** — all four routes are
/// published and implemented (`WN-038`); what was missing was a client, and before BEN-1 a
/// client could not have authenticated anyway.
class HttpMfaClient implements MfaClient {
  const HttpMfaClient(this._dio);

  final Dio _dio;

  static String get statusEndpoint =>
      '${ApiConstants.versionedUrl}/email/mfa/status';
  static String get requestEndpoint =>
      '${ApiConstants.versionedUrl}/email/mfa/request';
  static String get verifyEndpoint =>
      '${ApiConstants.versionedUrl}/email/mfa/verify';
  static String get preferenceEndpoint =>
      '${ApiConstants.versionedUrl}/email/mfa/preference';

  @override
  Future<MfaStatus> status() async {
    final Map<String, Object?> json = await _get(statusEndpoint);
    return MfaStatus(
      enabled: json['enabled'] == true,
      mfaVerified: json['mfaVerified'] == true,
      expiresAt: _time(json['expiresAt']),
      resendAvailableAt: _time(json['resendAvailableAt']),
    );
  }

  @override
  Future<MfaChallenge> requestCode({bool resend = false}) async {
    // **No body reuses the live code and sends nothing; `{"resend": true}` issues and
    // emails a new one** (`RequestEmailMfaOtpInputSchema`). The server already emailed a
    // code when the session was created, so the screen's first request must stay
    // implicit or the user gets two emails; only the Resend button asks for a new one.
    final Map<String, Object?> json = await _post(
      requestEndpoint,
      data: resend ? <String, bool>{'resend': true} : null,
    );
    final DateTime? expires = _time(json['expiresAt']);
    final DateTime? resendAt = _time(json['resendAvailableAt']);
    if (expires == null || resendAt == null) {
      // A challenge with no clock is one the screen cannot count down or offer a resend
      // for. Reporting it as issued would leave the user watching a timer that never moves.
      throw FailureMapper.of(FailureKind.server);
    }
    return MfaChallenge(expiresAt: expires, resendAvailableAt: resendAt);
  }

  @override
  Future<MfaFailure?> verify(String code) async {
    try {
      await _dio.post<Object?>(
        verifyEndpoint,
        // The server's own field name, from `VerifyEmailMfaOtpInputSchema`.
        data: <String, String>{'otp': code},
      );
      return null;
    } on Object catch (error) {
      final QFailure? failure = failureOf(error);
      // **A wrong code is not an outage.** Most people mistype at least once, so the
      // ordinary path returns a value; only a genuine transport problem is allowed to
      // throw, and the screen tells those two apart.
      if (failure == null) rethrow;
      if (failure.kind == FailureKind.offline ||
          failure.kind == FailureKind.timeout ||
          failure.kind == FailureKind.server) {
        rethrow;
      }
      // **The four failures are not distinguished, and cannot honestly be.**
      //
      // They differ only in the English message the server sends, and reading a response
      // body here would be this client reaching past FND-6's mapping boundary — which
      // FR-GEN-05 forbids and the shell gate refuses. `QFailure.serverCode` carries a
      // machine-readable reason when the server sends one; this route sends none.
      //
      // So every verify failure reports `unrecognised`, which displays as "check the code
      // and try again" — the one piece of advice that is safe whichever of the four
      // actually happened. Telling someone their code expired when it did not sends them
      // to resend and re-enter for nothing.
      //
      // This is `WN-038`'s ask made concrete: a `code` field on the verify error and this
      // becomes a one-line change. Until then the app is vague rather than wrong.
      return MfaFailure.unrecognised;
    }
  }

  @override
  Future<bool> preference() async {
    final Map<String, Object?> json = await _get(preferenceEndpoint);
    return json['enabled'] == true;
  }

  @override
  Future<bool> setPreference({required bool enabled}) async {
    final Map<String, Object?> json = await _post(
      preferenceEndpoint,
      data: <String, bool>{'enabled': enabled},
    );
    // The server's answer, not the value we sent. A toggle that reports what it asked for
    // rather than what happened is one that shows "on" after a refusal.
    return json['enabled'] == true;
  }

  Future<Map<String, Object?>> _get(String url) async {
    final Response<Object?> response = await _dio.get<Object?>(url);
    return _body(response);
  }

  Future<Map<String, Object?>> _post(String url, {Object? data}) async {
    final Response<Object?> response = await _dio.post<Object?>(
      url,
      data: data,
    );
    return _body(response);
  }

  static Map<String, Object?> _body(Response<Object?> response) {
    final Object? body = response.data;
    if (body is! Map<String, Object?>) {
      throw FailureMapper.of(FailureKind.server);
    }
    return body;
  }

  static DateTime? _time(Object? raw) =>
      raw is String ? DateTime.tryParse(raw)?.toUtc() : null;
}
