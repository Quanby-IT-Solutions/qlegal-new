import 'package:mobile/core/auth/session.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';

/// The bearer-token transport AUTH-1 needs from the backend (INT-02, Sec. 3.5).
///
/// **This interface is the specification, expressed as code.** The published `/api/v1`
/// contract has no `Authorization: Bearer` path — verified, not assumed: there is no
/// `addBearerAuth`, no bearer plugin in `packages/auth/src/`, and every inbound
/// `Authorization` match in the backend is an outbound call to a third party. The exact
/// endpoints, bodies and error codes this shape implies are written up in
/// `docs/governance/auth-1-client-interface.md` and issued to the Client's backend team.
///
/// Everything above this interface is built, exercised and tested. Implementing it is one
/// class and one provider override — the same seam OBS-1 uses for its analytics vendor,
/// FND-4 for its chat vendor and FND-6 for its connectivity probe.
abstract interface class AuthClient {
  /// Exchanges credentials for a session.
  ///
  /// The password is a parameter and never a field: it is used for the length of one call
  /// and never stored. FR-AU-08 forbids raw credentials on the device, and "keep it so we
  /// can re-authenticate silently" is precisely the substitute Sec. 3.5 prohibits.
  Future<Session> issue({required String email, required String password});

  /// Exchanges a refresh token for a new session, rotating the refresh token.
  Future<Session> refresh(String refreshToken);

  /// Ends the session server-side (FR-AU-05).
  ///
  /// Clearing only the device leaves a live token on the server, so this must happen —
  /// and must fail loudly rather than silently, because a session the user believes is
  /// closed and is not is worse than an error message.
  Future<void> revoke(String refreshToken, {bool allDevices = false});

  /// Issues a session from a completed email verification (ONB-6, AC 6).
  ///
  /// ONB-6 has no password to present — the user arrived from a link — so verification
  /// must be exchangeable for a session or the sequencing rule that puts AUTH-1 before
  /// ONB-6 has nothing to deliver.
  ///
  /// [sessionCookie] is the cookie the same response set, if any: a backend without the
  /// `bearer()` plugin honours only the cookie (`WN-301`).
  Future<Session> exchangeEmailVerification(
    String verificationToken, {
    String? sessionCookie,
  });

  /// Issues a session from a Google id token (WIR-26).
  ///
  /// The token is minted by the platform SDK for the **web** client id, which is the
  /// audience the server verifies against — see `AppConfig.googleServerClientId`. Better
  /// Auth links it to an existing account with the same address rather than creating a
  /// second one.
  Future<Session> exchangeGoogleIdToken(String idToken);
}

/// Issues a session from a Sign in with Apple identity token (App Store Guideline 4.8).
///
/// **A separate interface, not a method on [AuthClient]**: every existing `AuthClient` fake
/// would have had to grow it. [HttpAuthClient] implements both; callers check with `is`.
abstract interface class AppleTokenExchange {
  /// [nonce] is the raw nonce whose SHA-256 Apple was given.
  Future<Session> exchangeAppleIdToken(String idToken, {required String nonce});

  /// Sends Apple's single-use [authorizationCode] (valid five minutes) to the server, which
  /// exchanges it for the refresh token that deletion revokes. Authenticated as [session].
  /// May throw; the caller treats it as best effort.
  Future<void> sendAppleAuthorizationCode(
    Session session,
    String authorizationCode,
  );
}

/// The shipped client: refuses, in a way the shell can render (INT-02 unavailable).
///
/// Not a stub that returns a fake session — that would be the insecure client-side
/// substitute Sec. 3.5 names, arriving by the back door. Every method fails with a typed
/// [QFailure] whose recovery is a human, because the app genuinely cannot resolve a
/// missing endpoint and no amount of retrying will change that.
///
/// A test asserts this is what ships until the contract lands, so a partial
/// implementation cannot be merged by accident.
class UnavailableAuthClient implements AuthClient, AppleTokenExchange {
  const UnavailableAuthClient();

  Never _unavailable() => throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<Session> issue({
    required String email,
    required String password,
  }) async => _unavailable();

  @override
  Future<Session> refresh(String refreshToken) async => _unavailable();

  @override
  Future<void> revoke(String refreshToken, {bool allDevices = false}) async =>
      _unavailable();

  @override
  Future<Session> exchangeEmailVerification(
    String verificationToken, {
    String? sessionCookie,
  }) async => _unavailable();

  @override
  Future<Session> exchangeGoogleIdToken(String idToken) async => _unavailable();

  @override
  Future<Session> exchangeAppleIdToken(
    String idToken, {
    required String nonce,
  }) async => _unavailable();

  @override
  Future<void> sendAppleAuthorizationCode(
    Session session,
    String authorizationCode,
  ) async => _unavailable();
}
