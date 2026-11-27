import 'package:dio/dio.dart';

import 'package:mobile/core/auth/recovery.dart';
import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';

/// Requests a password-reset email (FR-AU-07).
///
/// **This one is genuinely reachable, unlike the rest of the auth surface.**
/// `R-01` blocks routes that need a session cookie; `POST /auth/forget-password` needs
/// none, because the entire premise is that the user cannot sign in. So AUTH-3 ships a
/// working implementation rather than another refusing seam.
abstract interface class RecoveryClient {
  /// Asks the server to email a reset link to [email].
  ///
  /// **Never throws for an unknown address, and never reports one.** Better Auth answers
  /// `{ status: true }` whether or not an account exists, which is right: a different
  /// answer for a registered address turns this screen into a way to find out who has a
  /// QLegal account.
  Future<ResetEmailOutcome> sendResetEmail(String email);
}

/// The shipped implementation, over FND-6's Dio client.
class HttpRecoveryClient implements RecoveryClient {
  const HttpRecoveryClient(this._dio);

  final Dio _dio;

  /// Better Auth's own route, under the app's versioned prefix.
  ///
  /// **`request-password-reset`, not `forget-password`** (`WN-101`). The older name was
  /// removed in `better-auth@1.4.12` with no alias, so every reset request 404'd and the
  /// screen reported the only thing it could see: that the link could not be sent. Checked
  /// against the running server, and against `apps/web`, which calls
  /// `authClient.requestPasswordReset`.
  static String get endpoint =>
      '${ApiConstants.versionedUrl}/auth/request-password-reset';

  @override
  Future<ResetEmailOutcome> sendResetEmail(String email) async {
    try {
      await _dio.post<Object?>(
        endpoint,
        data: <String, String>{
          'email': email,
          // Where the emailed link lands. The web app owns the reset page today; the
          // in-app deep link needs the association files held at `WN-029`, so sending the
          // user to the browser is the honest route rather than a link that opens nothing.
          //
          // **A path, not an absolute URL** — the same value `apps/web` sends. Better Auth
          // resolves it against its own `BETTER_AUTH_URL`, which is the browser-visible
          // origin; the absolute URL this used to build came from the *API* origin the app
          // happens to be pointed at, which is a different host in every environment
          // (`WN-101`).
          'redirectTo': ApiConstants.passwordResetPath,
        },
      );
      return ResetEmailOutcome.sent;
    } on Object catch (error) {
      // FND-6 has already classified this. Throttling is its own outcome because the
      // forward path differs — waiting fixes it, retrying does not — and FND-6 carries a
      // 429 as `server` **with a `retryAfter`**, which is the only thing that
      // distinguishes "we are busy" from "we are broken". Reading the field rather than
      // adding a tenth `FailureKind`: the kinds are FND-6's to define, and the shell gate
      // asserts there are nine of them, each with its own copy.
      // **Read through `failureOf`.** This clause was `on QFailure catch` and had never
      // once executed: the shell puts the typed failure inside a `DioException`, so a typed
      // catch never matches and every throttle was reported as a generic failure. Found at
      // WIR-5, fixed here (`WN-071`).
      final QFailure? failure = failureOf(error);
      return failure != null &&
              failure.kind == FailureKind.server &&
              failure.retryAfter != null
          ? ResetEmailOutcome.throttled
          : ResetEmailOutcome.failed;
    }
  }
}

/// Used where no client is wired — tests, and any surface that must not send mail.
class UnavailableRecoveryClient implements RecoveryClient {
  const UnavailableRecoveryClient();

  @override
  Future<ResetEmailOutcome> sendResetEmail(String email) async =>
      ResetEmailOutcome.failed;
}
