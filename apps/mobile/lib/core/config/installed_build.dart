import 'package:flutter/foundation.dart';
import 'package:package_info_plus/package_info_plus.dart';

/// The version and build number of the app that is actually installed (SHIP-10).
///
/// **Read from the platform, not from a constant.** `AppConfig` used to carry its own
/// `APP_VERSION` / `BUILD_NUMBER` defaults (`1.0.1` / `4`) while `pubspec.yaml` — which is
/// what the stores read — said `1.0.0+1`. Nothing in the release lane passed the defines,
/// so a store build of 1.0.0 compared itself as 1.0.1 against the server's minimum
/// version, and the forced-update wall could be skipped by exactly the installs it exists
/// to stop. The operating system knows which build it installed, so ask it: Android's
/// `versionName` / `versionCode` and iOS's `CFBundleShortVersionString` /
/// `CFBundleVersion`, both written from `pubspec.yaml` (or `--build-number`) at build time.
///
/// Loaded once in `main()` before the first frame. Fixed for the life of the process: an
/// app cannot be upgraded underneath itself while it runs.
@immutable
class InstalledBuild {
  const InstalledBuild({required this.version, required this.build});

  /// `1.0.0`.
  final String version;

  /// `1`.
  final String build;

  /// Before [load] answers, and if the platform cannot: empty, which every reader treats as
  /// unknown. The operational gate parses an empty version as "no requirement", so an app
  /// that cannot read its own version is never walled off by that alone.
  static const InstalledBuild unknown = InstalledBuild(version: '', build: '');

  static InstalledBuild _current = unknown;

  /// The running build. [unknown] until [load] has run.
  static InstalledBuild get current => _current;

  /// Reads the installed version from the platform. Never throws: a failure leaves
  /// [current] as [unknown] rather than stopping the app from starting.
  static Future<void> load() async {
    try {
      final PackageInfo info = await PackageInfo.fromPlatform();
      _current = InstalledBuild(version: info.version, build: info.buildNumber);
    } on Object {
      _current = unknown;
    }
  }

  /// Sets [current] in a test, without a platform.
  @visibleForTesting
  static set debugCurrent(InstalledBuild value) => _current = value;

  @override
  bool operator ==(Object other) =>
      other is InstalledBuild &&
      other.version == version &&
      other.build == build;

  @override
  int get hashCode => Object.hash(version, build);

  @override
  String toString() => '$version+$build';
}
