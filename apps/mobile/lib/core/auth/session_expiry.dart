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
/// **One 401 is not proof the session is over** (`SET-2`). Reported from staging three
/// runs in a row: saving the profile answered
/// `401 Authentication required for this platform` — a refusal the server raises *after*
/// Better Auth has accepted the credential — and the app signed the user out mid-edit, on
/// a session that was alive seconds before and seconds after. A 401 is the server
/// refusing *this request*; only one that survives asking again is about the session. So
/// the question is put to the server before anything is thrown away — the same shape
/// `ConnectivityMonitor` uses when it confirms a loss rather than believing one failed
/// request.
///
/// **No refresh is attempted.** `SessionController.renew` is documented as 401 recovery,
/// and against Better Auth's `bearer()` plugin it cannot be: `HttpAuthClient` builds a
/// `Session` with `refreshToken: issued` — the refresh token *is* the access token — so
/// renewing re-presents the very credential the server has just rejected. Trying anyway
/// would double the requests on a dead session and still end here.
class SessionExpiryInterceptor extends Interceptor {
  SessionExpiryInterceptor({
    required Future<void> Function() onExpired,
    Future<bool> Function()? confirmSessionIsOver,
  }) : _onExpired = onExpired,
       _confirm = confirmSessionIsOver;

  final Future<void> Function() _onExpired;

  /// Asks the server whether the session is actually over, once a 401 has arrived.
  ///
  /// Answers true when it is gone — then, and only then, is it ended. Null keeps the
  /// original behaviour of believing the first 401, which is what the `WN-124` tests
  /// written before this check use.
  final Future<bool> Function()? _confirm;

  /// Marks the confirmation request itself, so its own 401 cannot re-enter this.
  static const String probeFlag = 'session-expiry-probe';

  /// Whether a `401` from [path] means *our session died* rather than *those credentials
  /// are wrong*.
  ///
  /// Every Better Auth route is excluded. A `401` from sign-in is a wrong password, and
  /// treating it as an expiry would have the sign-in screen end a session on each failed
  /// attempt — including the session of a user who is signed in and simply mistyped while
  /// re-authenticating.
  static bool endsTheSession(String path) => !path.contains('/auth/');

  /// A server's word for "your session is fine; **our** platform context is not".
  ///
  /// Nothing sends this today — the backend answers the refusal without a code — so the
  /// confirmation below is what actually catches it. Kept as the cheap path for the day a
  /// server does name its reason, because reading a code costs nothing and a round-trip
  /// does.
  static const String platformContextMissing = 'PLATFORM_CONTEXT_MISSING';

  /// Whether this failure is even a candidate for ending the session.
  static bool isSessionOver(QFailure failure) =>
      failure.kind == FailureKind.unauthorized &&
      failure.serverCode != platformContextMissing;

  /// One confirmation at a time: a screen that fires five requests and gets five 401s
  /// asks the server once, not five times.
  Future<bool>? _asking;

  Future<bool> _confirmOnce() =>
      _asking ??= _confirm!().whenComplete(() => _asking = null);

  @override
  void onError(DioException err, ErrorInterceptorHandler handler) {
    final QFailure? failure = failureOf(err);
    final bool candidate =
        failure != null &&
        isSessionOver(failure) &&
        endsTheSession(err.requestOptions.path) &&
        err.requestOptions.extra[probeFlag] != true;

    if (candidate) {
      // Not awaited: the request has already failed and the screen that made it is
      // waiting. Expiry is idempotent, which is what makes this safe when a screen fires
      // five requests at once and gets five 401s back.
      unawaited(_endIfTheSessionIsGone());
    }
    // Passed along untouched, for the same reason the MFA interceptor does: the caller
    // still needs to know its request failed, and swallowing it here would leave a
    // spinner running behind the sign-in screen.
    handler.next(err);
  }

  Future<void> _endIfTheSessionIsGone() async {
    if (_confirm == null) {
      await _onExpired();
      return;
    }
    // A confirmation that cannot be made — no connection, a server that is down — is not
    // evidence that the session ended. The request still failed and the screen still says
    // so; what is not done is sign the user out on a maybe.
    final bool gone = await _confirmOnce().onError<Object>(
      (Object _, StackTrace _) => false,
    );
    if (gone) await _onExpired();
  }
}
