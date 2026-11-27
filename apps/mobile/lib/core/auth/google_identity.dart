import 'dart:convert';

import 'package:flutter/foundation.dart' show kDebugMode;
import 'package:google_sign_in/google_sign_in.dart';

import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/security/diagnostics.dart';

/// The outcome of asking Google who the user is (WIR-26).
///
/// **Cancelling is not a failure.** A user who opens the account sheet and changes their
/// mind has done an ordinary thing; reporting it through the error surface would tell them
/// something went wrong when nothing did. That is why this is a three-way result rather
/// than a nullable token.
sealed class GoogleIdentity {
  const GoogleIdentity();
}

/// Google vouched for the user and issued an id token for our audience.
final class GoogleIdentityToken extends GoogleIdentity {
  const GoogleIdentityToken(this.idToken, {this.displayName, this.email});

  final String idToken;

  /// The name on the Google account, when it has one.
  ///
  /// **Carried so onboarding can stop asking for it.** ONB-4 exists to learn the user's
  /// name; a user who signs in with Google has already told Google, and asking again is
  /// asking someone to type something the app was just handed.
  ///
  /// Nullable because a Google account is not obliged to have a display name, and an
  /// invented one would be worse than the question it replaced.
  final String? displayName;

  /// The address on the Google account. Verified by Google, which is what lets ONB-6 be
  /// skipped rather than merely deferred.
  final String? email;
}

/// The user backed out. Nothing to report and nothing to fix.
final class GoogleIdentityCancelled extends GoogleIdentity {
  const GoogleIdentityCancelled();
}

/// Google was asked and could not answer — no Play services, a revoked client, no network.
final class GoogleIdentityUnavailable extends GoogleIdentity {
  const GoogleIdentityUnavailable();
}

/// Asks Google to identify the user, returning a token the backend can verify.
///
/// The exchange itself is AUTH-1's: this seam stops at the id token and knows nothing about
/// sessions, which keeps the platform SDK out of the part of the app that decides who is
/// signed in.
abstract interface class GoogleIdentityProvider {
  Future<GoogleIdentity> identify();
}

/// The shipped implementation, over the platform SDK.
class PlatformGoogleIdentityProvider implements GoogleIdentityProvider {
  PlatformGoogleIdentityProvider({GoogleSignIn? signIn})
    : _signIn = signIn ?? GoogleSignIn.instance;

  final GoogleSignIn _signIn;
  bool _initialised = false;

  /// Initialises once per process.
  ///
  /// `google_sign_in` 7 separates initialisation from authentication, and calling
  /// `authenticate` before `initialize` throws rather than prompting.
  Future<void> _ensureInitialised() async {
    if (_initialised) return;
    await _signIn.initialize(
      // Null rather than empty: the SDK treats an empty string as a configured-but-blank
      // id and fails obscurely, where null means "not set on this platform".
      clientId: AppConfig.googleIosClientId.isEmpty
          ? null
          : AppConfig.googleIosClientId,
      // **The audience the backend checks.** Without it the id token is minted for the
      // platform client and Better Auth rejects it — the failure looks like a rejected
      // sign-in rather than a misconfiguration, which is why it is set explicitly.
      serverClientId: AppConfig.googleServerClientId.isEmpty
          ? null
          : AppConfig.googleServerClientId,
    );
    _initialised = true;
  }

  @override
  Future<GoogleIdentity> identify() async {
    try {
      await _ensureInitialised();
      final GoogleSignInAccount account = await _signIn.authenticate();
      final String? idToken = account.authentication.idToken;
      if (idToken == null || idToken.isEmpty) {
        // A completed sheet with no token is not an identity. Treating it as one would
        // send an empty credential to the server and report its rejection as the user's
        // fault.
        QDiagnostics.debugPrint(
          '[google] the sheet completed but carried no id token — usually a '
          'serverClientId that is not a Web client, or one from another project',
        );
        return const GoogleIdentityUnavailable();
      }
      if (!isGoogleIdTokenJwt(idToken)) {
        // Better Auth verifies this value as a JWT. Sending anything else only produces a
        // server-side "Invalid Token or Protected Header formatting" error, which hides
        // the real device/client configuration problem from the mobile app.
        QDiagnostics.debugPrint('[google] id token is not a JWT');
        return const GoogleIdentityUnavailable();
      }
      _reportAudience(idToken);
      return GoogleIdentityToken(
        idToken,
        displayName: account.displayName,
        email: account.email,
      );
    } on GoogleSignInException catch (error) {
      if (error.code == GoogleSignInExceptionCode.canceled) {
        // **Logged, though nothing is shown** (`WN-277`).
        //
        // A person who backs out of the sheet needs no message — but Google reports a
        // sheet that never appeared as a cancel too, and that case is a misconfigured
        // device or client wearing the one outcome the app stays silent about. Silence
        // was the whole symptom: no line, no snackbar, nothing to tell the two apart.
        QDiagnostics.debugPrint(
          '[google] cancelled — ${error.description ?? 'no description'}',
        );
        return const GoogleIdentityCancelled();
      }
      // **The code is the diagnosis, and it was being discarded** (`WN-168`).
      //
      // Every non-cancel failure became one indistinguishable "unavailable", so a
      // misregistered bundle id, a project mismatch and a device with no network all
      // reported the same sentence to the user and nothing at all to the log.
      QDiagnostics.debugPrint(
        '[google] refused: code=${error.code.name} — ${error.description}',
      );
      return const GoogleIdentityUnavailable();
    } on Object catch (error) {
      QDiagnostics.debugPrint('[google] failed before Google answered: $error');
      return const GoogleIdentityUnavailable();
    }
  }
}

/// Refuses rather than pretending — the shape used wherever a capability is not configured.
///
/// Bound when `AppConfig.isGoogleSignInConfigured` is false, which is also when the control
/// is not drawn, so in a correct build nothing ever calls this.
class UnavailableGoogleIdentityProvider implements GoogleIdentityProvider {
  const UnavailableGoogleIdentityProvider();

  @override
  Future<GoogleIdentity> identify() async => const GoogleIdentityUnavailable();
}

bool isGoogleIdTokenJwt(String idToken) => idToken.split('.').length == 3;

/// Reports **which client** Google minted the token for, without printing it (`WN-168`).
///
/// The backend verifies the token's `aud` against its own `GOOGLE_CLIENT_ID`. If iOS mints
/// against the *iOS* client rather than the Web client passed as `serverClientId`, every
/// exchange is rejected — and the rejection looks identical to a wrong secret, a wrong
/// project, or a server fault. This is the one question that separates them.
///
/// Logs a comparison rather than the value, because `LogRedaction` reduces a client id to
/// `[redacted]` and printing one would say nothing (`WN-166`).
void _reportAudience(String idToken) {
  // Guarded here as well as inside `QDiagnostics`: that gate discards the *message*, and
  // the work of splitting, decoding and parsing a JWT would still run on every sign-in in
  // release for a line nobody will read.
  if (!kDebugMode) return;
  try {
    final List<String> parts = idToken.split('.');
    final String payload = utf8.decode(
      base64Url.decode(base64Url.normalize(parts[1])),
    );
    final Object? aud = (jsonDecode(payload) as Map<String, dynamic>)['aud'];
    QDiagnostics.debugPrint(
      '[google] token audience: isWebClient=${aud == AppConfig.googleServerClientId} '
      'isIosClient=${aud == AppConfig.googleIosClientId}',
    );
  } on Object catch (error) {
    QDiagnostics.debugPrint(
      '[google] could not read the token audience: $error',
    );
  }
}
