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

class AppConfig {
  const AppConfig._();

  /// Deployment environment: `development`, `staging` or `production`.
  static const String environment = String.fromEnvironment(
    'APP_ENV',
    defaultValue: 'development',
  );

  /// Base URL of the Client's API. The app consumes only published `/api/v1` contracts (TS-05).
  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://10.0.2.2:3080/api',
  );

  /// API version segment. Pinned to the published contract version (TS-05).
  static const String apiVersion = String.fromEnvironment(
    'API_VERSION',
    defaultValue: 'v1',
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

  /// The hotline's operating hours, as displayed (FR-SUP-02). Empty until #9.
  static const String supportHours = String.fromEnvironment(
    'SUPPORT_HOURS',
    defaultValue: '',
  );

  /// The app's marketing version, for release tagging (NFR-REL-01).
  ///
  /// Injected by CI with `--dart-define=APP_VERSION=...`. The default below must stay in
  /// step with `pubspec.yaml`'s `version:`, and `scripts/mobile/analytics-gate.mjs`
  /// asserts that it does — a crash report filed against the wrong release is worse than
  /// no crash report, because it is believed.
  static const String appVersion = String.fromEnvironment(
    'APP_VERSION',
    defaultValue: '1.0.0',
  );

  /// The build number, the second half of the release tag (NFR-REL-01).
  static const String buildNumber = String.fromEnvironment(
    'BUILD_NUMBER',
    defaultValue: '1',
  );

  static bool get isProduction => environment == 'production';
  static bool get isDevelopment => environment == 'development';
}
