import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/onboarding/data/email_verifier.dart';

/// The merged-backend email-verification transport (WIR-8, FR-ON-05, FR-ON-06).
///
/// Reachable once signup has already adopted the Better Auth session. The routes verify the
/// email address attached to that current session, which is how the web app and merged
/// backend model email verification.
class HttpEmailVerifier implements EmailVerifier {
  const HttpEmailVerifier(this._dio);

  final Dio _dio;

  static String get statusEndpoint =>
      '${ApiConstants.versionedUrl}/email/verification/status';
  static String get requestEndpoint =>
      '${ApiConstants.versionedUrl}/email/verification/request';
  static String get verifyEndpoint =>
      '${ApiConstants.versionedUrl}/email/verification/verify';

  @override
  Future<EmailVerificationStatus> requestCode() async {
    final Map<String, Object?> json = await _post(requestEndpoint);
    // The request route promises both times (they are non-nullable in its schema); status
    // does not. Read the same way regardless, so a schema change degrades to "unknown"
    // rather than to a crash.
    return EmailVerificationStatus(
      isVerified: false,
      expiresAt: _time(json['expiresAt']),
      resendAvailableAt: _time(json['resendAvailableAt']),
    );
  }

  @override
  Future<bool> submitCode(String code) async {
    try {
      await _dio.post<Object?>(
        verifyEndpoint,
        // The server's own field name, from `VerifyEmailOtpInputSchema`.
        data: <String, String>{'otp': code},
      );
      return true;
    } on Object catch (error) {
      final QFailure? failure = failureOf(error);
      // **A wrong code is `false`, not an exception.** Mistyping is an ordinary thing a
      // person does; routing it through the error surface would give a fat-fingered digit
      // the same treatment as a server outage. A genuine outage still throws, and the
      // screen tells the two apart.
      if (failure == null) rethrow;
      if (failure.kind == FailureKind.offline ||
          failure.kind == FailureKind.timeout ||
          failure.kind == FailureKind.server) {
        rethrow;
      }
      return false;
    }
  }

  @override
  Future<EmailVerificationStatus> status() async {
    final Map<String, Object?> json = await _get(statusEndpoint);
    return EmailVerificationStatus(
      // The server's field is `emailVerified`; the client's is `isVerified`. Transcribed,
      // not assumed — a mismatched key here would report every user as unverified forever.
      isVerified: json['emailVerified'] == true,
      expiresAt: _time(json['expiresAt']),
      resendAvailableAt: _time(json['resendAvailableAt']),
    );
  }

  Future<Map<String, Object?>> _get(String url) async =>
      _body(await _dio.get<Object?>(url));

  Future<Map<String, Object?>> _post(String url) async =>
      _body(await _dio.post<Object?>(url));

  static Map<String, Object?> _body(Response<Object?> response) {
    final Object? body = response.data;
    if (body is! Map<String, Object?>) {
      throw FailureMapper.of(FailureKind.server);
    }
    return body;
  }

  /// Never invents a time. A screen that counts down from a guessed expiry tells the user
  /// their code died while it was still good, or keeps offering one that is already dead.
  static DateTime? _time(Object? raw) =>
      raw is String ? DateTime.tryParse(raw)?.toUtc() : null;
}
