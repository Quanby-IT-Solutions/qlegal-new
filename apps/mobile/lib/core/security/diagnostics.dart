import 'dart:developer' as developer;

import 'package:flutter/foundation.dart' as foundation;
import 'package:flutter/foundation.dart' show kDebugMode;

import 'package:mobile/core/security/log_redaction.dart';

/// The only way this app writes a diagnostic (SEC-03).
///
/// SEC-03 says no personal data, identity documents, biometrics, document content or
/// tokens may appear in logs. Enforced at each call site that becomes "remember to check
/// what is in that variable", which nobody does at 3am while chasing a bug — and the bug
/// being chased is exactly when the interesting value gets interpolated into a log line.
///
/// So redaction happens here, unconditionally, and `hardening-gate.mjs` fails the build on
/// a raw `print`/`debugPrint`/`log` with an interpolation in it. The rule is mechanical
/// because a rule that depends on judgement is a rule that holds until someone is in a
/// hurry.
///
/// **Debug builds only.** A release build writes nothing at all: redaction reduces what a
/// log line reveals, it does not make one safe, and the device log is readable by tooling
/// the user did not install.
class QDiagnostics {
  const QDiagnostics._();

  /// Writes [message] with everything SEC-03 names removed.
  static void log(String message, {required String name}) {
    if (!kDebugMode) return;
    developer.log(LogRedaction.apply(message), name: name);
  }

  /// For output meant to be read in a terminal during development.
  ///
  /// Delegates to Flutter's [foundation.debugPrint] rather than `print`: it is the hook
  /// tests replace to observe output — OBS-1 asserts the debug analytics sink is watchable
  /// that way — and it throttles, so a burst does not get truncated by the platform log.
  static void debugPrint(String message) {
    if (!kDebugMode) return;
    foundation.debugPrint(LogRedaction.apply(message));
  }
}
