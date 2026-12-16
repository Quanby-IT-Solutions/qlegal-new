import 'package:mobile/core/auth/apple_identity.dart';
import 'package:mobile/core/auth/auth_client.dart';
import 'package:mobile/core/auth/session.dart';
import 'package:mobile/core/auth/session_controller.dart';
import 'package:mobile/core/security/diagnostics.dart';

/// What happened when the user chose Sign in with Apple.
sealed class AppleSignInOutcome {
  const AppleSignInOutcome();
}

/// Signed in and the session is adopted.
final class AppleSignedIn extends AppleSignInOutcome {
  const AppleSignedIn();
}

/// The user backed out of the Apple sheet. Nothing to report.
final class AppleSignInCancelled extends AppleSignInOutcome {
  const AppleSignInCancelled();
}

/// Apple or our server could not complete. The caller shows one fixed sentence.
final class AppleSignInFailed extends AppleSignInOutcome {
  const AppleSignInFailed();
}

/// Identify with Apple, exchange the token with the backend, adopt the session.
///
/// One implementation for the sign-in and onboarding screens, so the two cannot drift.
class AppleSignIn {
  const AppleSignIn({
    required AppleIdentityProvider identity,
    required AuthClient authClient,
    required SessionController session,
  }) : _identity = identity,
       _authClient = authClient,
       _session = session;

  final AppleIdentityProvider _identity;
  final AuthClient _authClient;
  final SessionController _session;

  Future<AppleSignInOutcome> run() async {
    final AppleIdentity identity = await _identity.identify();
    switch (identity) {
      case AppleIdentityCancelled():
        return const AppleSignInCancelled();
      case AppleIdentityUnavailable():
        return const AppleSignInFailed();
      case AppleIdentityToken(:final String idToken, :final String rawNonce):
        final AuthClient client = _authClient;
        if (client is! AppleTokenExchange) return const AppleSignInFailed();
        try {
          final Session session = await (client as AppleTokenExchange)
              .exchangeAppleIdToken(idToken, nonce: rawNonce);
          await _session.adopt(session);
          return const AppleSignedIn();
        } on Object catch (error) {
          // Which side refused is the diagnosis; the token is never printed.
          QDiagnostics.debugPrint(
            '[apple] Apple issued a token and the server rejected it: $error',
          );
          return const AppleSignInFailed();
        }
    }
  }
}
