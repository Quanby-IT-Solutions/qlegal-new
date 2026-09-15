import 'package:dio/dio.dart';

import 'package:mobile/core/auth/auth_client.dart';
import 'package:mobile/core/auth/http_auth_client.dart';
import 'package:mobile/core/auth/session.dart';
import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/onboarding/data/email_verifier.dart';

/// ONB-6's verifier for a user who does not have a session yet (BEN-6).
///
/// **The existing [EmailVerifier] transport cannot serve this screen.** Its three routes
/// all read `session.user.id`, so they verify a *signed-in* user's address — which is the
/// web app's case, not onboarding's. A user arriving from Annex A screen 5 has no session;
/// acquiring one is what this screen is for.
///
/// This is the other half of AUTH-1's "email verification issues a session": the code is
/// checked and a session comes back in the same call.
class OtpEmailVerifier implements EmailVerifier {
  OtpEmailVerifier({
    required Dio dio,
    required String email,
    required AuthClient authClient,
    required Future<void> Function(Session session) onSession,
  }) : _dio = dio,
       _email = email,
       _authClient = authClient,
       _onSession = onSession;

  final Dio _dio;
  final String _email;
  final AuthClient _authClient;
  final Future<void> Function(Session session) _onSession;

  static String get sendEndpoint =>
      '${ApiConstants.versionedUrl}/auth/email-otp/send-verification-otp';
  static String get signInEndpoint =>
      '${ApiConstants.versionedUrl}/auth/sign-in/email-otp';

  /// How long a code lives, matching `expiresIn: 300` in the auth config.
  ///
  /// **Held here because the send route does not return it.** The session-bound transport
  /// reports `expiresAt` from its own table; this one is Better Auth's plugin, which
  /// answers with an acknowledgement. Restating the server's constant is the honest option
  /// — the alternative is a countdown that claims to know something it was never told.
  static const Duration codeLifetime = Duration(minutes: 5);

  /// When the code this verifier last sent stops working.
  ///
  /// **Held because [status] is polled, and a poll must not erase it.** The screen replaces
  /// its whole status from every poll, and `EmailVerificationStatus.isExpiredAt` treats a
  /// null expiry and a past one as the same thing. So answering "I know nothing" every five
  /// seconds told a user their brand-new code had expired, and kept the banner up while
  /// they typed a code that still worked.
  DateTime? _expiresAt;

  @override
  Future<EmailVerificationStatus> requestCode() async {
    await _dio.post<Object?>(
      sendEndpoint,
      data: <String, String>{'email': _email, 'type': 'sign-in'},
    );
    final DateTime now = DateTime.now();
    _expiresAt = now.add(codeLifetime);
    return EmailVerificationStatus(
      isVerified: false,
      expiresAt: _expiresAt,
      // The server's own limiter is the authority on when a resend is allowed, and it
      // answers 429 when it is not. Reporting "now" lets the user ask; it does not promise
      // the ask will succeed.
      resendAvailableAt: now,
    );
  }

  @override
  Future<bool> submitCode(String code) async {
    try {
      final Response<Object?> response = await _dio.post<Object?>(
        signInEndpoint,
        data: <String, String>{'email': _email, 'otp': code.trim()},
      );

      // **From the header, not the body.** That is where `bearer()` puts it, and a client
      // reading the body works in a test and fails against the real server (`WN-072`).
      final String? token = response.headers
          .value(HttpAuthClient.tokenHeader)
          ?.trim();
      if (token == null || token.isEmpty) {
        // A 2xx with no token is not a session. Advancing on it would leave the app
        // believing it is signed in with every later request failing unexplained.
        throw FailureMapper.of(FailureKind.server);
      }

      final Session session = await _authClient.exchangeEmailVerification(
        token,
      );
      await _onSession(session);
      return true;
    } on Object catch (error) {
      final QFailure? failure = failureOf(error);
      // A wrong code is `false`, not an exception — mistyping is an ordinary thing a
      // person does, and routing it to the error surface would give a fat-fingered digit
      // the same weight as an outage. A genuine outage still throws, exactly as the
      // session-bound transport does.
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
    // **There is nothing to poll.** Status is session-bound, and this user has no session
    // until the code is accepted. ONB-6 AC 2 — "verification on another device advances
    // the app" — is therefore not served here; a code typed on another device cannot
    // advance this one, and reporting "not yet" is the truthful answer rather than a
    // silent failure. Recorded in `WN-089`.
    //
    // **But "not yet verified" is not "nothing is known".** Returning a bare status here
    // erased the expiry [requestCode] had just established, and the screen read that as
    // expired — see [_expiresAt].
    return EmailVerificationStatus(isVerified: false, expiresAt: _expiresAt);
  }
}
