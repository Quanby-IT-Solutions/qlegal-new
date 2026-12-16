import 'package:mobile/core/config/app_config.dart';

class ApiConstants {
  ApiConstants._();

  static String get baseUrl => AppConfig.apiBaseUrl;
  static String get apiVersion => AppConfig.apiVersion;
  static String get platformId => AppConfig.platformId;
  static String get versionedUrl => '$baseUrl/$apiVersion';

  /// Where a password-reset link lands (AUTH-3, FR-AU-07).
  ///
  /// The web app's reset page, not an in-app deep link: association files are held at
  /// `WN-029` pending Annex E question 1, and a link that opens nothing is worse than one
  /// that opens a browser. Derived from the API origin rather than configured separately,
  /// so it cannot drift from the environment the app is pointed at.
  static String get passwordResetRedirect =>
      '${Uri.parse(baseUrl).origin}/reset-password';

  /// Where a reset link should land, as a **path** (AUTH-3).
  ///
  /// The value `apps/web` sends, verbatim. Better Auth resolves it against
  /// `BETTER_AUTH_URL` — the browser-visible origin — so both clients send a user to the
  /// same page. [passwordResetRedirect] builds an absolute URL from the *API* origin, which
  /// is a different host, and is kept only for callers that genuinely need one (`WN-101`).
  static const String passwordResetPath = '/reset-password';

  // Auth endpoints (Better Auth - no envelope)
  static String get signIn => '$versionedUrl/auth/sign-in/email';
  static String get signUp => '$versionedUrl/auth/sign-up/email';
  static String get signOut => '$versionedUrl/auth/sign-out';

  /// Native social sign-in (WIR-26). Takes a platform-minted id token, not a redirect.
  static String get signInSocial => '$versionedUrl/auth/sign-in/social';

  /// Hands the server Apple's one-time authorization code so it can keep the refresh token
  /// that account deletion must revoke (Guideline 5.1.1(v)). Authenticated; answers 204.
  static String get appleAuthorization =>
      '$versionedUrl/auth-apple/authorization';
  static String get getSession => '$versionedUrl/auth/get-session';

  // Todo endpoints (NestJS - oRPC)
  static String get todos => '$versionedUrl/example/todos';
  static String todoById(int id) => '$versionedUrl/example/todos/$id';
}
