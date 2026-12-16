/// Build-time application configuration (TS-08).
///
/// Values arrive through `--dart-define-from-file=config/<env>.json`, so they are compiled in as
/// constants per environment rather than read from a file at runtime.
///
/// The previous approach bundled `.env` as a Flutter asset. That places the file verbatim inside
/// the shipped `.apk`/`.ipa`, where anyone can extract it with `unzip` — so the moment a provider
/// key landed in `.env`, it would have shipped in the binary. TS-08 forbids exactly that.
///
/// **Only non-sensitive configuration belongs here.** Secrets are injected into the CI build from
/// the secret store and never enter source control or these constants. See `config/README.md`.
library;

import 'dart:io';

class AppConfig {
  const AppConfig._();

  /// Deployment environment: `development`, `staging` or `production`.
  static const String environment = String.fromEnvironment(
    'APP_ENV',
    defaultValue: 'development',
  );

  /// Base URL of the Client's API, exactly as configured for this build.
  static const String configuredApiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://10.0.2.2:3200/api',
  );

  /// Base URL of the Client's API. The app consumes only published `/api/v1` contracts (TS-05).
  ///
  /// **`10.0.2.2` is the Android emulator's alias for the host machine, and only the Android
  /// emulator's.** On an iOS simulator it resolves to nothing, so every request hangs until
  /// FND-6's timeout and the user is told "That took longer than expected" — a true statement
  /// about a request that was never going to arrive (`WN-095`).
  ///
  /// One development config has to serve both emulators, so the alias is translated here
  /// rather than duplicated into per-platform files. **Development only**: staging and
  /// production are used verbatim, so this cannot rewrite a real host, and a build pointed
  /// at a deployed environment behaves exactly as configured.
  ///
  /// The iOS simulator shares the host's network stack, so `localhost` is the host — and
  /// `NSAllowsLocalNetworking` in `Info.plist` already permits cleartext to it while
  /// `NSAllowsArbitraryLoads` stays false.
  static String get apiBaseUrl {
    if (!isDevelopment) return configuredApiBaseUrl;
    if (Platform.isAndroid) return configuredApiBaseUrl;
    return configuredApiBaseUrl.replaceFirst(androidLoopbackAlias, 'localhost');
  }

  /// The address an Android emulator uses to mean "the machine I am running on".
  static const String androidLoopbackAlias = '10.0.2.2';

  /// API version segment. Pinned to the published contract version (TS-05).
  static const String apiVersion = String.fromEnvironment(
    'API_VERSION',
    defaultValue: 'v1',
  );

  /// Platform tenant sent to the merged backend on every API request.
  ///
  /// This is public routing context, not a credential. The merged backend uses it to keep
  /// NotarioPH requests in the `notarioph` platform while still sharing global identity.
  static const String platformId = String.fromEnvironment(
    'PLATFORM_ID',
    defaultValue: 'notarioph',
  );

  /// TLS pins for the Client's API domain, comma-separated (`sha256/…`) — SEC-01.
  ///
  /// **Empty until Developer-raised open item DEV-01 is confirmed.** A pin is the SHA-256 of the SPKI
  /// of a certificate the Client controls; there is nothing to put here and a guessed
  /// value fails every request closed on the first release, uncorrectably without a store
  /// update. See `docs/security/hrd-1-tls-pinning.md` for the rotation procedure and the
  /// backup-pin requirement.
  static const String apiCertificatePins = String.fromEnvironment(
    'API_CERTIFICATE_PINS',
    defaultValue: '',
  );

  /// The support hotline, in dialable form (FR-SUP-02).
  ///
  /// **Empty until Annex E open item #9 is confirmed.** The number is Client-owned and the
  /// TOR marks it `[TO BE CONFIRMED]`, so there is nothing to put here and inventing one
  /// would put a fictional number in front of a user who needs help.
  ///
  /// It is build-time configuration rather than a catalogue string because NFR-OFF-04
  /// requires it to be dialable offline — it must be compiled into the binary, not
  /// fetched at the point of need. That is also why a late change costs a release, which
  /// `open-items.md` #9 records.
  static const String supportHotline = String.fromEnvironment(
    'SUPPORT_HOTLINE',
    defaultValue: '',
  );

  /// STUN servers used to learn this device's public egress address, comma-separated
  /// (`stun:host:3478`) — `WN-295`.
  ///
  /// **The server for the VPN path-mismatch check, and deliberately not a default.** The
  /// backend compares the address it saw on the request against the one the client reports
  /// reaching the internet from, and calls a disagreement `vpn_detected`. Web learns its
  /// own address from `api64.ipify.org` with Google's STUN behind it — two third parties
  /// learning a user's address from a legal-services app, neither of them pinned, because
  /// SEC-01 covers the API host only.
  ///
  /// Empty here, so a build makes no such call and behaves exactly as it did before this
  /// existed: the probe answers nothing, the app sends no `browserPublicIp`, and the
  /// server simply has no second opinion. Point it at the deployment's own LiveKit or
  /// coturn host and the detector turns on with no third party involved.
  ///
  /// Build-time rather than a catalogue value because it is infrastructure, and because a
  /// gate's inputs should not be changeable without a release.
  static const String stunServers = String.fromEnvironment(
    'STUN_SERVERS',
    defaultValue: '',
  );

  /// [stunServers], split and cleaned. Empty disables the egress probe.
  static List<String> get stunUrls => <String>[
    for (final String url in stunServers.split(','))
      if (url.trim().isNotEmpty) url.trim(),
  ];

  /// The hotline's operating hours, as displayed (FR-SUP-02). Empty until #9.
  static const String supportHours = String.fromEnvironment(
    'SUPPORT_HOURS',
    defaultValue: '',
  );

  // The app's version and build number are NOT here (SHIP-10): they are read from the
  // installed app at runtime by `InstalledBuild`, so they cannot drift from `pubspec.yaml`.

  /// The **web** OAuth client id, passed to Google as `serverClientId` (WIR-26).
  ///
  /// This is the audience the backend verifies the id token against, so it is the same
  /// value `GOOGLE_CLIENT_ID` holds on the server — deliberately, because a token minted
  /// for a different audience is one Better Auth will reject.
  ///
  /// **A client id is public and a client secret is not.** This one appears in every web
  /// page that offers Google sign-in; only `GOOGLE_CLIENT_SECRET` is a secret, and it stays
  /// on the server. So this belongs here under TS-08 while the secret never could.
  static const String googleServerClientId = String.fromEnvironment(
    'GOOGLE_SERVER_CLIENT_ID',
    defaultValue: '',
  );

  /// The **iOS** OAuth client id (WIR-26).
  ///
  /// A separate client from the web one, and iOS will not sign in without it. It also has
  /// to appear reversed as a URL scheme in `Info.plist`, which is a build-time file rather
  /// than a dart-define — so this constant being set is necessary and not sufficient. See
  /// `config/README.md`.
  static const String googleIosClientId = String.fromEnvironment(
    'GOOGLE_IOS_CLIENT_ID',
    defaultValue: '',
  );

  /// Whether Google sign-in can succeed on this build.
  ///
  /// **The control is not drawn when this is false.** A sign-in button that cannot work is
  /// the defect `WN-089` removed from this very screen; an unconfigured build simply does
  /// not offer the option.
  ///
  /// **Apple platforms need their own client, so they are asked for more** (`WN-162`).
  /// Testing the server id alone was true on every platform, but iOS mints its id token
  /// with the *iOS* client and cannot fall back to the web one — so a build carrying only
  /// the server id drew the button, opened the sheet and failed. That is WN-089's defect
  /// again, reintroduced by a condition that was right for Android and assumed for iOS.
  static bool get isGoogleSignInConfigured => isGoogleSignInConfiguredFor(
    serverClientId: googleServerClientId,
    iosClientId: googleIosClientId,
    // macOS shares the Darwin client, and `Platform` is already how `apiBaseUrl` decides.
    isApplePlatform: Platform.isIOS || Platform.isMacOS,
  );

  /// The decision above, with its inputs passed in.
  ///
  /// Separated because the getter reads `String.fromEnvironment`, which is fixed at compile
  /// time and therefore cannot be varied by a test. A rule nothing can exercise is a rule
  /// nobody has checked — this one is checked in all four combinations.
  static bool isGoogleSignInConfiguredFor({
    required String serverClientId,
    required String iosClientId,
    required bool isApplePlatform,
  }) {
    if (serverClientId.isEmpty) return false;
    if (isApplePlatform) return iosClientId.isNotEmpty;
    return true;
  }

  /// Whether Sign in with Apple is offered (App Store Guideline 4.8).
  ///
  /// Apple requires it wherever another third-party sign-in is offered, and only on iOS
  /// does the platform provide it natively — so it follows the Google control on iOS and
  /// is never drawn elsewhere.
  static bool get isAppleSignInOffered => isAppleSignInOfferedFor(
    isIos: Platform.isIOS,
    googleSignInOffered: isGoogleSignInConfigured,
  );

  /// The decision above, with its inputs passed in so a test can vary them.
  static bool isAppleSignInOfferedFor({
    required bool isIos,
    required bool googleSignInOffered,
  }) => isIos && googleSignInOffered;

  static bool get isProduction => environment == 'production';
  static bool get isDevelopment => environment == 'development';

  /// Optional override for [webPortalUrl].
  static const String configuredWebPortalUrl = String.fromEnvironment(
    'WEB_PORTAL_URL',
  );

  /// The web app this build hands a user to for what the phone does not do (a lawyer buying
  /// Qredits, for one).
  ///
  /// **Follows the API's host.** The web app is served from the same host as the API it
  /// talks to (`merged-notarioph.quanbyit.com` serves both). The old fallback was QLegal's
  /// own staging site, hard-coded, so the NotarioPH app's "Purchase Qredits" opened QLegal's
  /// marketing page (2026-10-14 re-walk).
  static String get webPortalUrl => webPortalUrlFor(
    configured: configuredWebPortalUrl,
    apiBaseUrl: apiBaseUrl,
    development: isDevelopment,
  );

  /// [webPortalUrl] with its inputs passed in, so a test can reach every branch.
  static String webPortalUrlFor({
    required String configured,
    required String apiBaseUrl,
    required bool development,
  }) {
    if (configured.isNotEmpty) return configured;
    // A local API and a local web app run on different ports, so the API's origin is wrong
    // here; the web dev server's default is.
    if (development) return 'http://localhost:3000';
    return Uri.parse(apiBaseUrl).origin;
  }
}
