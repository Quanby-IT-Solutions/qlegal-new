import 'dart:convert';
import 'dart:math';

import 'package:crypto/crypto.dart';
import 'package:sign_in_with_apple/sign_in_with_apple.dart';

import 'package:mobile/core/security/diagnostics.dart';

/// The outcome of asking Apple who the user is (App Store Guideline 4.8).
///
/// Shaped like `GoogleIdentity`, for the same reason: **cancelling is not a failure**, so
/// the result is three-way rather than a nullable token.
sealed class AppleIdentity {
  const AppleIdentity();
}

/// Apple vouched for the user and issued an identity token for our bundle id.
final class AppleIdentityToken extends AppleIdentity {
  const AppleIdentityToken(
    this.idToken, {
    required this.rawNonce,
    this.displayName,
    this.authorizationCode,
  });

  final String idToken;

  /// The un-hashed nonce. Apple was given its SHA-256; Better Auth hashes this and compares
  /// it with the token's `nonce` claim, which is what stops a captured token being replayed.
  final String rawNonce;

  /// Apple only supplies a name on the very first authorisation for an app, so this is
  /// usually null and is never worth inventing.
  final String? displayName;

  /// Apple's single-use code (five minutes), for the server to exchange for a refresh token.
  /// Sent once straight after sign-in; never logged, stored or shown.
  final String? authorizationCode;
}

/// The user backed out. Nothing to report and nothing to fix.
final class AppleIdentityCancelled extends AppleIdentity {
  const AppleIdentityCancelled();
}

/// Apple was asked and could not answer, or the answer carried no usable token.
final class AppleIdentityUnavailable extends AppleIdentity {
  const AppleIdentityUnavailable();
}

/// Asks Apple to identify the user. Stops at the identity token, like `GoogleIdentityProvider`.
abstract interface class AppleIdentityProvider {
  Future<AppleIdentity> identify();
}

/// A fresh nonce pair: [raw] goes to our server, [hashed] goes to Apple.
({String raw, String hashed}) newAppleNonce([Random? random]) {
  final Random source = random ?? Random.secure();
  final String raw = base64UrlEncode(
    List<int>.generate(32, (_) => source.nextInt(256)),
  ).replaceAll('=', '');
  return (raw: raw, hashed: sha256.convert(utf8.encode(raw)).toString());
}

/// The shipped implementation, over the platform SDK.
class PlatformAppleIdentityProvider implements AppleIdentityProvider {
  const PlatformAppleIdentityProvider();

  @override
  Future<AppleIdentity> identify() async {
    try {
      final ({String raw, String hashed}) nonce = newAppleNonce();
      final AuthorizationCredentialAppleID credential =
          await SignInWithApple.getAppleIDCredential(
            scopes: const <AppleIDAuthorizationScopes>[
              AppleIDAuthorizationScopes.email,
              AppleIDAuthorizationScopes.fullName,
            ],
            nonce: nonce.hashed,
          );
      final String? idToken = credential.identityToken;
      if (idToken == null || idToken.isEmpty) {
        QDiagnostics.debugPrint('[apple] the sheet completed with no id token');
        return const AppleIdentityUnavailable();
      }
      final String name =
          '${credential.givenName ?? ''} ${credential.familyName ?? ''}'.trim();
      return AppleIdentityToken(
        idToken,
        rawNonce: nonce.raw,
        displayName: name.isEmpty ? null : name,
        authorizationCode: credential.authorizationCode,
      );
    } on SignInWithAppleAuthorizationException catch (error) {
      if (error.code == AuthorizationErrorCode.canceled) {
        return const AppleIdentityCancelled();
      }
      // The code only: the message is localised free text and not needed to diagnose.
      QDiagnostics.debugPrint('[apple] refused: code=${error.code.name}');
      return const AppleIdentityUnavailable();
    } on Object catch (error) {
      QDiagnostics.debugPrint('[apple] failed before Apple answered: $error');
      return const AppleIdentityUnavailable();
    }
  }
}

/// Refuses rather than pretending. Bound where Apple sign-in is not offered, which is also
/// where the control is not drawn.
class UnavailableAppleIdentityProvider implements AppleIdentityProvider {
  const UnavailableAppleIdentityProvider();

  @override
  Future<AppleIdentity> identify() async => const AppleIdentityUnavailable();
}
