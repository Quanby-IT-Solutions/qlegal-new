import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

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
class HttpAuthClient implements AuthClient, AppleTokenExchange {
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
    return _sessionForCredential(_credentialFrom(response));
  }

  /// The credential a freshly issued response carries, in whichever form it arrived.
  ///
  /// **Two forms, because two backends** (`WN-301`). A deployment with BEN-1's `bearer()`
  /// plugin answers with `set-auth-token` and the phone needs nothing else. The deployed
  /// staging backend has no such plugin: it answers `200` with a `set-cookie` and no
  /// `set-auth-token`, and refuses every bearer form of the token it returns in the body.
  /// Reading only the header there threw [FailureKind.server] on a sign-in that had
  /// entirely succeeded — `QL20` on the form and, because the throw is built here rather
  /// than by Dio, not one line in the network log.
  ///
  /// The body `token` is taken as the bearer value when no header is offered. A
  /// cookie-only server ignores it; a server that later gains the plugin sends the header
  /// and this never reads the body at all.
  _IssuedCredential _credentialFrom(Response<Object?> response) =>
      _IssuedCredential(
        token: issuedToken(response),
        cookie: _sessionCookie(response),
      );

  /// The token a response just issued: the `set-auth-token` header, else the body `token`.
  ///
  /// Public because sign-up and the email-code sign-in post through their own clients and
  /// must read the answer the way sign-in does (MQA-13: both read only the header, and
  /// email sign-up on stg-qlegal ended on QL20 after the account had been made).
  static String? issuedToken(Response<Object?> response) {
    final Object? body = response.data;
    final Object? bodyToken = body is Map<String, Object?>
        ? body['token']
        : null;
    final String? token =
        _header(response, tokenHeader) ??
        (bodyToken is String ? bodyToken.trim() : null);
    return token == null || token.isEmpty ? null : token;
  }

  /// The session cookie a response set, as a `name=value` pair (see [issuedToken]).
  static String? issuedCookie(Response<Object?> response) =>
      _sessionCookie(response);

  /// Reads the full session for a credential the server has just issued.
  ///
  /// Shared by sign-in, the Google exchange and the email-verification exchange, which
  /// need the same thing: a credential in hand and no expiry to go with it.
  Future<Session> _sessionForCredential(_IssuedCredential credential) async {
    if (!credential.isPresent) {
      // A 2xx that hands back no credential in any form is not a session.
      throw FailureMapper.of(FailureKind.server);
    }
    final Response<Object?> response = await _dio.get<Object?>(
      ApiConstants.getSession,
      options: Options(headers: credential.headers),
    );
    return _sessionFrom(
      response,
      fallbackToken: credential.token,
      fallbackCookie: credential.cookie,
    );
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
  Future<Session> exchangeEmailVerification(
    String verificationToken, {
    String? sessionCookie,
  }) => _sessionForCredential(
    _IssuedCredential(token: verificationToken, cookie: sessionCookie),
  );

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
    return _sessionForCredential(_credentialFrom(response));
  }

  @override
  Future<Session> exchangeAppleIdToken(
    String idToken, {
    required String nonce,
  }) async {
    final Response<Object?> response = await _dio.post<Object?>(
      ApiConstants.signInSocial,
      data: <String, Object?>{
        'provider': 'apple',
        // Nested, as for Google: a bare string starts the browser redirect flow. The raw
        // nonce rides with the token; Better Auth hashes it and compares it with the claim.
        'idToken': <String, String>{'token': idToken, 'nonce': nonce},
      },
    );
    // Answers `{redirect, token, user}` with a `set-auth-token` header, exactly like the
    // Google exchange (`WN-168`), so it is read the same way.
    return _sessionForCredential(_credentialFrom(response));
  }

  @override
  Future<void> sendAppleAuthorizationCode(
    Session session,
    String authorizationCode,
  ) async {
    await _dio.post<Object?>(
      ApiConstants.appleAuthorization,
      data: <String, Object?>{'authorizationCode': authorizationCode},
      options: Options(
        headers: _IssuedCredential(
          token: session.accessToken,
          cookie: session.sessionCookie,
        ).headers,
      ),
    );
  }

  /// Builds a [Session] from a response, or throws a typed failure.
  ///
  /// The token comes from the **header**, not the body: that is where the bearer plugin
  /// puts it, and a client reading the body would work in tests and silently fail against
  /// the real server.
  Session _sessionFrom(
    Response<Object?> response, {
    String? fallbackToken,
    String? fallbackCookie,
  }) {
    final String? issued = _header(response, tokenHeader) ?? fallbackToken;
    // A rotated cookie wins over the one presented, exactly as a rotated token does.
    final String cookie = _sessionCookie(response) ?? fallbackCookie ?? '';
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
      sessionCookie: cookie,
    );
  }

  /// The Better Auth session cookie from a `set-cookie`, as a `name=value` pair.
  ///
  /// Returns the pair rather than the value so it can be sent back verbatim: the value is
  /// signed (`<token>.<signature>`) and the name varies with the deployment — `Secure`
  /// cookies gain a `__Secure-` prefix, which a hard-coded name would miss on exactly the
  /// production-shaped servers that matter.
  ///
  /// Deletion cookies are ignored. Sign-out answers with the same cookie name and an
  /// empty value, and storing that would replace a live credential with a dead one.
  static String? _sessionCookie(Response<Object?> response) {
    final List<String>? raw = response.headers.map['set-cookie'];
    if (raw == null) return null;
    for (final String line in raw) {
      final String pair = line.split(';').first.trim();
      final int equals = pair.indexOf('=');
      if (equals <= 0) continue;
      final String name = pair.substring(0, equals);
      final String value = pair.substring(equals + 1);
      if (!name.endsWith(sessionCookieName) || value.isEmpty) continue;
      return pair;
    }
    return null;
  }

  /// The unprefixed name Better Auth gives its session cookie.
  ///
  /// Matched as a suffix: the same cookie is `__Secure-better-auth.session_token` over
  /// HTTPS and `better-auth.session_token` over plain HTTP, and a dev build talking to a
  /// local backend must keep working.
  static const String sessionCookieName = 'better-auth.session_token';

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

/// A credential a server has just issued, in whichever form it chose to issue it.
///
/// Carries both because the two backends in play differ (`WN-301`): one sends a bearer
/// token in `set-auth-token`, the other a signed `set-cookie` and nothing else. Sending
/// whichever is present costs one header and removes the need for the app to know which
/// kind of server it is talking to.
@immutable
class _IssuedCredential {
  const _IssuedCredential({this.token, this.cookie});

  final String? token;
  final String? cookie;

  bool get _hasToken => token != null && token!.isNotEmpty;
  bool get _hasCookie => cookie != null && cookie!.isNotEmpty;

  /// Whether the server handed back anything usable at all.
  bool get isPresent => _hasToken || _hasCookie;

  /// Both forms, when both are known.
  ///
  /// Harmless together: a cookie-only server ignores the `Authorization` header — verified
  /// against stg-qlegal, where a cookie request carrying a bearer the server does not
  /// honour still answers `200` — and a bearer server is sent a cookie it issued itself.
  Map<String, Object?> get headers => <String, Object?>{
    if (_hasToken) 'Authorization': 'Bearer $token',
    // l10n-exempt-start: an HTTP header name, never shown (FR-GEN-05)
    if (_hasCookie) 'Cookie': cookie,
    // l10n-exempt-end
  };
}
