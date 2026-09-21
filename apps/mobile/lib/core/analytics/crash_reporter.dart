import 'package:flutter/foundation.dart';

import 'package:mobile/core/analytics/analytics_record.dart';
import 'package:mobile/core/analytics/analytics_service.dart';

/// Crash and error reporting (NFR-REL-01).
///
/// NFR-REL-01: "Crash and error reporting MUST be integrated (privacy-compliant per
/// SEC-09), with release-tagged builds and symbolicated stack traces." Three obligations,
/// met in three places:
///
/// * **Integrated** — [install] claims both handlers Flutter offers. `FlutterError.onError`
///   catches errors the framework surfaces during build, layout and paint;
///   `PlatformDispatcher.onError` catches everything that escapes an async gap, which is
///   where the errors that actually kill an app live.
/// * **Release-tagged** — every report carries [ReleaseTag], built from compile-time
///   constants (see `analytics_record.dart`).
/// * **Symbolicated** — release builds are compiled with `--split-debug-info`, and the
///   emitted symbol files are retained per release so obfuscated frames can be decoded.
///   `package.json`'s release build scripts carry the flag and
///   `scripts/mobile/analytics-gate.mjs` asserts they still do; the retention step is
///   described in `docs/design/obs-1-instrumentation.md`.
///
/// **The exception message never leaves the device.** [describe] keeps the runtime type,
/// the framework library and the frames. Everything else is discarded before a report
/// object exists, so there is no later code path that could decide to include it.
class CrashReporter {
  CrashReporter(this._resolve);

  /// Resolved per error rather than held, so a consent change takes effect on the next
  /// error instead of the next launch. An error handler installed once at startup that
  /// captured a service built from the consent state *at* startup would keep reporting
  /// for a user who had since said no.
  final AnalyticsService Function() _resolve;

  /// How many frames are kept. Grouping needs the top of the stack; the tail is where a
  /// report stops being about the error and starts being about the app's whole history.
  static const int maxFrames = 32;

  /// Frames pointing at a `package:` or `dart:` library. Anything else is a filesystem
  /// path, and on a developer's machine a filesystem path contains their name.
  static final RegExp _safeFrameUri = RegExp(r'\((package:|dart:)');

  static final RegExp _frameStart = RegExp(r'^#\d+\s');

  FlutterExceptionHandler? _previousFlutterHandler;
  bool _installed = false;

  /// Claims both error handlers. Idempotent.
  void install() {
    if (_installed) return;
    _installed = true;

    _previousFlutterHandler = FlutterError.onError;
    FlutterError.onError = (FlutterErrorDetails details) {
      // Reported *and* presented. A reporter that swallows the error takes away the red
      // screen the developer needs and gives the user a blank one instead.
      _unawaited(
        _resolve().logCrash(
          describe(
            details.exception,
            details.stack,
            library: details.library ?? 'unknown',
            fatal: false,
          ),
        ),
      );
      final FlutterExceptionHandler? previous = _previousFlutterHandler;
      if (previous != null) {
        previous(details);
      } else {
        FlutterError.presentError(details);
      }
    };

    PlatformDispatcher.instance.onError = (Object error, StackTrace stack) {
      _unawaited(
        _resolve().logCrash(
          describe(error, stack, library: 'platform dispatcher', fatal: true),
        ),
      );
      // `false` lets the platform continue its own handling; returning `true` would tell
      // the engine the error is dealt with and hide genuine crashes from the store
      // consoles that already report them.
      return false;
    };
  }

  /// Restores the handlers this reporter replaced. Tests use it; the app never uninstalls.
  void uninstall() {
    if (!_installed) return;
    FlutterError.onError = _previousFlutterHandler;
    PlatformDispatcher.instance.onError = null;
    _installed = false;
  }

  /// Reduces an error to what NFR-REL-01 needs and SEC-09 permits.
  static CrashReport describe(
    Object error,
    StackTrace? stack, {
    required String library,
    required bool fatal,
  }) {
    return CrashReport(
      // `runtimeType`, never `toString()`. `FormatException: could not parse
      // "juan@example.ph"` is a message; `FormatException` is a type.
      errorType: error.runtimeType.toString(),
      library: library,
      stackFrames: reduceStack(stack),
      fatal: fatal,
      releaseTag: ReleaseTag.current(),
    );
  }

  /// The top [maxFrames] frames, with non-library locations redacted.
  static List<String> reduceStack(StackTrace? stack) {
    if (stack == null) return const <String>[];
    final List<String> frames = <String>[];
    for (final String line in stack.toString().split('\n')) {
      final String trimmed = line.trim();
      if (trimmed.isEmpty) continue;
      if (!_frameStart.hasMatch(trimmed)) continue;
      frames.add(_safeFrameUri.hasMatch(trimmed) ? trimmed : _redact(trimmed));
      if (frames.length == maxFrames) break;
    }
    return List<String>.unmodifiable(frames);
  }

  /// Keeps the frame's symbol, drops its location.
  ///
  /// A frame such as `#3  main (file:///Users/juan/dev/app/lib/main.dart:12:3)` names the
  /// person who built it. The symbol is what groups the crash; the path is what leaks.
  static String _redact(String frame) {
    final int open = frame.indexOf('(');
    if (open == -1) return frame;
    return '${frame.substring(0, open).trimRight()} (<redacted>)';
  }
}

/// Fire-and-forget without an `unawaited_futures` waiver at every call site.
///
/// Private, and named with a leading underscore rather than shadowing `dart:async`'s
/// `unawaited`: this file is re-exported by the `analytics.dart` barrel, so a public name
/// here would become ambiguous in any file that imported both.
void _unawaited(Future<void> future) {
  future.catchError((Object _) {
    // A reporter that throws while reporting must not become the crash it is reporting.
  });
}
