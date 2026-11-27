import 'package:dio/dio.dart';

import 'package:mobile/core/auth/auth_client.dart';
import 'package:mobile/core/auth/http_auth_client.dart';
import 'package:mobile/core/auth/session.dart';
import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/onboarding/data/email_registrar.dart';
import 'package:mobile/features/onboarding/domain/registration_details.dart';

/// ONB-5's registrar, creating **the same account the web app creates** (`WN-100`).
///
/// **Better Auth's `sign-up/email`, which is the route `apps/web` uses.** The passwordless
/// route this replaced produced an account with no credential — and the web app offers only
/// `signIn.email` and `signIn.social`, so such an account could not sign in there at all.
/// One product cannot have two kinds of account depending on which client made them.
///
/// Sign-up returns a session, which is what ONB-6 then verifies against: the
/// `/email/verification/*` routes read `session.user.id`, so they only work once the account
/// exists and is signed in — the sequencing AUTH-1 describes.
class HttpEmailRegistrar implements EmailRegistrar {
  const HttpEmailRegistrar({
    required Dio dio,
    required AuthClient authClient,
    required Future<void> Function(Session session) onSession,
    required Future<void> Function() onAccountCreated,
    required Future<void> Function(RegistrationDetails details) onProfileNames,
  }) : _dio = dio,
       _authClient = authClient,
       _onSession = onSession,
       _onAccountCreated = onAccountCreated,
       _onProfileNames = onProfileNames;

  final Dio _dio;
  final AuthClient _authClient;
  final Future<void> Function(Session session) _onSession;
  final Future<void> Function() _onAccountCreated;
  final Future<void> Function(RegistrationDetails details) _onProfileNames;

  static String get signUpEndpoint => ApiConstants.signUp;

  @override
  Future<EmailSubmission> submit(
    RegistrationDetails details,
    String password,
  ) async {
    try {
      final Response<Object?> response = await _dio.post<Object?>(
        signUpEndpoint,
        data: <String, String>{
          // The composed display name, by the web app's own rule.
          'name': details.displayName,
          'email': details.email,
          'password': password,
        },
      );

      // **Read the way sign-in reads it** (`WN-301`): the `bearer()` header when the server
      // has the plugin, else the body token and the cookie. stg-qlegal sends no header, and
      // reading only it turned a made account into QL20 (MQA-13).
      final String? token = HttpAuthClient.issuedToken(response);
      if (token == null) {
        throw FailureMapper.of(FailureKind.server);
      }

      final Session session = await _authClient.exchangeEmailVerification(
        token,
        sessionCookie: HttpAuthClient.issuedCookie(response),
      );
      await _onSession(session);

      // **Both best-effort, exactly as the web app treats them.** The account exists by
      // this point; a profile row that failed to create can be created later, and failing
      // the whole registration over it would strand a user who now has an account they
      // cannot finish making.
      try {
        await _onAccountCreated();
      } on Object {
        // Reported by the caller if it matters; never a reason to fail a made account.
      }
      try {
        await _onProfileNames(details);
      } on Object {
        // The name can be corrected in Settings; losing it is not worth losing the account.
      }

      return const EmailSubmission.accepted();
    } on Object catch (error) {
      // ONB-5 AC 3: a duplicate is a door, not a wall. Better Auth reports it as
      // `USER_ALREADY_EXISTS`, which `DuplicateAccountSignal` is the one place that knows.
      final QFailure? failure = failureOf(error);

      // **The server's own code, not its status.** Verified against the running backend:
      // Better Auth answers an existing address with **422** and
      // `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL`, and 422 maps to `validation` exactly like
      // a malformed address does. Branching on the status would make "you already have an
      // account" indistinguishable from "that email is wrong" — the wall ONB-5 AC 3
      // forbids.
      if (failure != null &&
          DuplicateAccountSignal.matches(errorCode: failure.serverCode)) {
        return EmailSubmission.alreadyRegistered(details.email);
      }
      return EmailSubmission.failed(
        failure ?? FailureMapper.of(FailureKind.unknown),
      );
    }
  }
}
