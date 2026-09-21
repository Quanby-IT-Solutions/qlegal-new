import 'dart:async';

import 'package:dio/dio.dart';

import 'package:mobile/core/shell/failure.dart';

/// Ends the session when the **server** says the credential is dead (`WN-124`).
///
/// `FailureKind.unauthorized`'s own documentation says "AUTH-1 owns what happens next",
/// and until this existed nothing did. Every authenticated route answers `401` once a
/// session is revoked or expires — verified against the running backend — and the app
/// ignored all of them: the router decides on the *locally stored* session, so a user
/// whose session had ended stayed inside the signed-in shell with every screen quietly
/// failing. The document list was the clearest case, because it turns any error into an
/// empty list: a dead session read as "you have no documents".
///
/// Deliberately separate from FND-6's `ShellInterceptor` and, like WIR-7's MFA
/// interceptor, it **only observes** — the mapping stays the shell's (FR-GEN-05), and
/// FND-6 does not learn what a session is.
///
/// **No refresh is attempted.** `SessionController.renew` is documented as 401 recovery,
/// and against Better Auth's `bearer()` plugin it cannot be: `HttpAuthClient` builds a
/// `Session` with `refreshToken: issued` — the refresh token *is* the access token — so
/// renewing re-presents the very credential the server has just rejected. Trying anyway
/// would double the requests on a dead session and still end here.
class SessionExpiryInterceptor extends Interceptor {
  SessionExpiryInterceptor({required Future<void> Function() onExpired})
    : _onExpired = onExpired;

  final Future<void> Function() _onExpired;

  /// Whether a `401` from [path] means *our session died* rather than *those credentials
  /// are wrong*.
  ///
  /// Every Better Auth route is excluded. A `401` from sign-in is a wrong password, and
  /// treating it as an expiry would have the sign-in screen end a session on each failed
  /// attempt — including the session of a user who is signed in and simply mistyped while
  /// re-authenticating.
  static bool endsTheSession(String path) => !path.contains('/auth/');

  @override
  void onError(DioException err, ErrorInterceptorHandler handler) {
    final QFailure? failure = failureOf(err);
    if (failure?.kind == FailureKind.unauthorized &&
        endsTheSession(err.requestOptions.path)) {
      // Not awaited: the request has already failed and the screen that made it is
      // waiting. Expiry is idempotent, which is what makes this safe when a screen fires
      // five requests at once and gets five 401s back.
      unawaited(_onExpired());
    }
    // Passed along untouched, for the same reason the MFA interceptor does: the caller
    // still needs to know its request failed, and swallowing it here would leave a
    // spinner running behind the sign-in screen.
    handler.next(err);
  }
}
