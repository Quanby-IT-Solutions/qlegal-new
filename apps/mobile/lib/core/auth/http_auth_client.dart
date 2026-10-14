import 'package:dio/dio.dart';

import 'package:mobile/core/auth/auth_client.dart';
import 'package:mobile/core/auth/session.dart';
import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';

/// Whether a failure is the backend asking for an OTP rather than refusing outright
/// (WIR-6, `WN-038`).
///
/// `EmailVerifiedGuard` is a **global** Nest guard, so an MFA-enabled user gets
/// `403 MFA required` on most `/api/v1/*` routes until they verify — that 403 reaches every
/// authenticated screen, not just sign-in. Treating it as an ordinary "you may not do that"
/// would sign the user out of an account they are perfectly entitled to use.
///
/// The predicate lives here, in the auth layer, rather than on `QFailure`: `serverCode` is
/// FND-6's generic carrier and must not learn what MFA is.
bool isMfaRequired(Object? error) {
  final QFailure? failure = failureOf(error);
  return failure != null &&
      failure.kind == FailureKind.forbidden &&
      // Case-insensitively: the code is our guess in lower case and Better Auth answers in
      // upper (`INVALID_EMAIL_OR_PASSWORD`, `USER_ALREADY_EXISTS_...`), so an exact compare
      // would miss the very code it is watching for (`WN-123`).
      failure.serverCode?.toLowerCase() == mfaRequiredCode.toLowerCase();
}

/// The code the backend would send on the MFA 403.
///
/// **The server does not send it today.** Its MFA 403 is a plain
/// `{"error":{"code":"ForbiddenException","message":"MFA required"}}`, so `isMfaRequired`
/// stays false and the interceptor is dormant; the challenge is raised instead by
/// `checkMfaStatus` (`GET /email/mfa/status`) when a session starts. The check is kept so
/// that a server which does send the code is handled without an app change, and treating
/// any other 403 as an ordinary refusal is the safe direction.
const String mfaRequiredCode = 'mfa_required';

/// The shipped auth transport (WIR-6, FR-AU-01..05, INT-02).
///
/// **Reachable because of BEN-1.** Better Auth is mounted at `/api/v1/auth/*` and, since the
/// `bearer()` plugin was registered, returns the session token in the **`set-auth-token`**
/// response header and accepts it back as `Authorization: Bearer`. Before that, none of this
/// could work from a phone at all — `R-01`.
class HttpAuthClient implements AuthClient {
  const HttpAuthClient(this._dio);

  final Dio _dio;

  /// The header Better Auth's bearer plugin uses to hand a native client its token.
  static const String tokenHeader = 'set-auth-token';

  @override
  Future<Session> issue({
    required String email,
    required String password,
  }) async {
    final Response<Object?> response = await _dio.post<Object?>(
      ApiConstants.signIn,
      data: <String, String>{'email': email, 'password': password},
    );

    // **Sign-in issues a token, not a session** (`WN-110`).
    //
    // `POST /sign-in/email` answers `{redirect, token, user}` — no `session.expiresAt`. This
    // used to hand that body straight to `_sessionFrom`, whose `_expiry` refuses to invent
    // an expiry and throws `FailureKind.server`, which the user reads as "something went
    // wrong on our side". So this path had never once produced a session; nothing called it
    // until `WN-107` pointed the sign-in screen here.
    //
    // The expiry comes from `get-session`, exactly as `refresh` above already asks for it.
    // FR-AU-04 and SF-23 warn *before* a session ends, and a warning timed from a guessed
    // expiry is worse than none.
    final String? token = _header(response, tokenHeader);
    if (token == null || token.isEmpty) {
      throw FailureMapper.of(FailureKind.server);
    }
    return _sessionForToken(token);
  }

  /// Reads the full session for a token the server has just issued.
  ///
  /// Shared by sign-in and by the email-verification exchange, which need the same thing:
  /// a token in hand and no expiry to go with it.
  Future<Session> _sessionForToken(String token) async {
    final Response<Object?> response = await _dio.get<Object?>(
      ApiConstants.getSession,
      options: Options(
        headers: <String, Object?>{'Authorization': 'Bearer $token'},
      ),
    );
    return _sessionFrom(response, fallbackToken: token);
  }

  @override
  Future<Session> refresh(String refreshToken) async {
    // Better Auth refreshes by presenting the existing token; the response carries a new
    // one in the same header. There is no separate refresh route to call, which is why
    // this asks for the session rather than posting to `/refresh`.
    final Response<Object?> response = await _dio.get<Object?>(
      ApiConstants.getSession,
      options: Options(
        headers: <String, Object?>{'Authorization': 'Bearer $refreshToken'},
      ),
    );
    return _sessionFrom(response, fallbackToken: refreshToken);
  }

  @override
  Future<void> revoke(String refreshToken, {bool allDevices = false}) async {
    // **Must reach the server.** Clearing only the device leaves a live token behind, and a
    // session the user believes is closed and is not is worse than an error message — so
    // this is allowed to throw. `SignOutPurge` catches it, clears everything else anyway,
    // and reports afterwards, which is the contract AUTH-1 established.
    await _dio.post<Object?>(
      ApiConstants.signOut,
      options: Options(
        headers: <String, Object?>{'Authorization': 'Bearer $refreshToken'},
      ),
    );
  }

  @override
  Future<Session> exchangeEmailVerification(String verificationToken) =>
      _sessionForToken(verificationToken);

  @override
  Future<Session> exchangeGoogleIdToken(String idToken) async {
    final Response<Object?> response = await _dio.post<Object?>(
      ApiConstants.signInSocial,
      data: <String, Object?>{
        'provider': 'google',
        // **Nested, because Better Auth distinguishes it from the redirect flow.** A bare
        // `idToken` string is read as a request to start the browser dance, which a native
        // client cannot complete.
        'idToken': <String, String>{'token': idToken},
      },
    );

    // **`WN-110` again, in the one path that had not been fixed** (`WN-168`).
    //
    // `POST /sign-in/social` answers `{redirect, token, user}` — a token, not a session, and
    // no `session.expiresAt`. Handing that body to `_sessionFrom` reached `_expiry`, which
    // rightly refuses to invent an expiry and throws `FailureKind.server`. So a sign-in that
    // had *entirely succeeded* — Google issued the token, the server accepted it, the
    // response carried `set-auth-token` — was reported to the user as a server fault, and
    // left nothing in the server's log to find, because nothing had gone wrong there.
    //
    // Sign-in and the email-verification exchange both learned this already; this path was
    // written from the shape of `refresh`, which reads a real session, rather than from the
    // shape of its two siblings, which read a freshly issued token.
    final String? token = _header(response, tokenHeader);
    if (token == null || token.isEmpty) {
      throw FailureMapper.of(FailureKind.server);
    }
    return _sessionForToken(token);
  }

  /// Builds a [Session] from a response, or throws a typed failure.
  ///
  /// The token comes from the **header**, not the body: that is where the bearer plugin
  /// puts it, and a client reading the body would work in tests and silently fail against
  /// the real server.
  Session _sessionFrom(Response<Object?> response, {String? fallbackToken}) {
    final String? issued = _header(response, tokenHeader) ?? fallbackToken;
    if (issued == null || issued.isEmpty) {
      // A 2xx with no token is not a session. Reporting it as one would leave the app
      // believing it is signed in and every subsequent request failing with no explanation.
      throw FailureMapper.of(FailureKind.server);
    }

    final Object? body = response.data;
    final Map<String, Object?> json = body is Map<String, Object?>
        ? body
        : const <String, Object?>{};

    return Session(
      accessToken: issued,
      // Better Auth's session token **is** the credential; there is no separate refresh
      // token to rotate independently. Both fields hold it so `TokenStore`'s contract is
      // unchanged and a future refresh-token grant is a change here and nowhere else.
      refreshToken: issued,
      expiresAt: _expiry(json),
      accountReference: _accountReference(json),
    );
  }

  static String? _header(Response<Object?> response, String name) {
    final List<String>? values = response.headers.map[name.toLowerCase()];
    if (values == null || values.isEmpty) return null;
    final String value = values.first.trim();
    return value.isEmpty ? null : value;
  }

  /// When the session stops being accepted.
  ///
  /// **Never invented.** FR-AU-04 and SF-23 warn *before* expiry, and a guessed expiry
  /// makes that warning arrive at the wrong time — early is a nuisance, late is a user
  /// losing work mid-form. When the server does not say, this reports a failure rather
  /// than picking a number.
  static DateTime _expiry(Map<String, Object?> json) {
    final Object? session = json['session'];
    final Object? raw = session is Map<String, Object?>
        ? session['expiresAt']
        : json['expiresAt'];
    final DateTime? parsed = raw is String ? DateTime.tryParse(raw) : null;
    if (parsed == null) throw FailureMapper.of(FailureKind.server);
    return parsed.toUtc();
  }

  /// The opaque account identifier FND-4's support context carries.
  ///
  /// Deliberately the **id**, never the email. `Session` carries no email by AUTH-1's
  /// design (`WN-048`), and WIR-11 supplies the display identity separately — widening
  /// this would put a name in the token store.
  static String _accountReference(Map<String, Object?> json) {
    final Object? user = json['user'];
    final Object? id = user is Map<String, Object?>
        ? user['id']
        : json['userId'];
    return id is String && id.isNotEmpty ? id : '';
  }
}

/// Whether a failed social exchange means **this deployment has no such provider**,
/// as opposed to a request that merely failed and could succeed on a retry.
///
/// `QA-AUTH-1 F2`. The Google button's visibility is decided by build config alone —
/// `AppConfig.isGoogleSignInConfigured` asks only whether the client ids were compiled in,
/// which says nothing about whether the server can honour the exchange. Against a backend
/// with no `GOOGLE_CLIENT_ID` the user was told "Please try again, or use your email" and
/// left looking at the control that had just failed, so the retry it invited could never
/// succeed. SF-26 prohibits exactly that dead end.
///
/// **The two cases are distinguishable at the wire, and were being thrown away.** Measured
/// against staging on 2026-09-22:
///
///     provider configured, junk token   ->  HTTP 500, empty body
///     provider not configured           ->  HTTP 404  {"code":"PROVIDER_NOT_FOUND"}
///
/// So only a 404 is treated as permanent. A 500, a timeout and an offline failure all stay
/// retryable, because they are.
///
/// A 404 from a route that does exist can only mean the provider is missing; a 404 because
/// the route itself is absent — an older backend — means the same thing to the user, so both
/// resolve to the same honest sentence rather than needing to be told apart.
bool isSocialProviderUnavailable(Object error) {
  // The shell replaces the raw error with a typed one and rejects, so callers see a
  // `DioException` carrying a `QFailure`. A directly thrown `QFailure` is accepted too, for
  // the paths that build one without going through the interceptor.
  final Object? failure = error is DioException ? error.error : error;
  return failure is QFailure && failure.kind == FailureKind.notFound;
}
