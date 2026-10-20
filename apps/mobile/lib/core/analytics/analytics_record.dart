import 'package:flutter/foundation.dart';

import 'package:mobile/core/analytics/analytics_event.dart';
import 'package:mobile/core/analytics/analytics_value.dart';
import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/config/installed_build.dart';

/// The build an event or crash came from (NFR-REL-01, "release-tagged builds").
///
/// The version and build come from [InstalledBuild], which asks the platform which build
/// it installed (SHIP-10). They used to be `AppConfig` constants with their own defaults,
/// and those drifted from `pubspec.yaml` (`1.0.1+4` against `1.0.0+1`): a crash report
/// filed against the wrong release is worse than none, because it is believed. The
/// environment is still a build-time constant, since only the build knows which config it
/// was given.
@immutable
class ReleaseTag {
  const ReleaseTag({
    required this.version,
    required this.build,
    required this.environment,
  });

  /// The tag of the running build.
  factory ReleaseTag.current() => ReleaseTag(
    version: InstalledBuild.current.version,
    build: InstalledBuild.current.build,
    environment: AppConfig.environment,
  );

  final String version;
  final String build;
  final String environment;

  /// `1.0.0+1-production` — the form a crash-reporting vendor groups by.
  String get value => '$version+$build-$environment';

  @override
  String toString() => value;

  @override
  bool operator ==(Object other) =>
      other is ReleaseTag &&
      other.version == version &&
      other.build == build &&
      other.environment == environment;

  @override
  int get hashCode => Object.hash(version, build, environment);
}

/// One emitted event, after screening, ready for a vendor.
@immutable
class AnalyticsRecord {
  const AnalyticsRecord({
    required this.event,
    required this.parameters,
    required this.releaseTag,
  });

  final AnalyticsEvent event;
  final Map<AnalyticsParam, AnalyticsValue> parameters;
  final ReleaseTag releaseTag;

  /// The payload as a vendor SDK would receive it.
  ///
  /// Exposed so the SEC-09 tests can inspect exactly what would leave the device rather
  /// than what the app intended to send.
  Map<String, Object> toWire() => <String, Object>{
    'event': event.wireName,
    'release': releaseTag.value,
    for (final MapEntry<AnalyticsParam, AnalyticsValue> entry
        in parameters.entries)
      entry.key.wireName: entry.value.wireValue,
  };

  @override
  String toString() => 'AnalyticsRecord(${toWire()})';
}

/// A crash or non-fatal error, reduced to what NFR-REL-01 needs and nothing more.
///
/// **The exception's message is deliberately absent.** Messages are where user data
/// lives: `FormatException: could not parse "juan@example.ph"`,
/// `FileSystemException: ... /Documents/Deed of Sale - Santos.pdf`. Transmitting them
/// would breach SEC-09 on the very path that is hardest to review, because nobody writes
/// a crash by hand. What survives is the exception *type*, the framework library, and the
/// stack — which is what symbolication needs and what grouping is done by.
@immutable
class CrashReport {
  const CrashReport({
    required this.errorType,
    required this.library,
    required this.stackFrames,
    required this.fatal,
    required this.releaseTag,
  });

  /// `FormatException`, `_TypeError` — the runtime type, never the message.
  final String errorType;

  /// The Flutter library that caught it, or `unknown` outside the framework.
  final String library;

  /// File-and-line frames. Release builds emit obfuscated frames, which is what the
  /// retained symbol files decode — see `docs/design/obs-1-instrumentation.md`.
  final List<String> stackFrames;

  final bool fatal;
  final ReleaseTag releaseTag;

  Map<String, Object> toWire() => <String, Object>{
    'error_type': errorType,
    'error_library': library,
    'fatal': fatal,
    'release': releaseTag.value,
    'frames': stackFrames,
  };

  @override
  String toString() => 'CrashReport($errorType, $library, fatal: $fatal)';
}
