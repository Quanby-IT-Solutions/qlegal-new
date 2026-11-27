import 'package:flutter/foundation.dart';

import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/core/analytics/analytics_record.dart';

/// Where screened records go. **The vendor abstraction AC-5 requires.**
///
/// Open item #5 (INT-10) leaves the analytics and crash-reporting vendors unselected, and
/// the acceptance criterion is explicit about what to do meanwhile: "the app ships behind
/// an abstraction so the vendor can change without re-instrumenting". This interface is
/// that abstraction, and it is deliberately two methods wide — every vendor in the market
/// offers both, and a wider interface would start encoding one vendor's shape.
///
/// **Nothing in `lib/core/analytics/` performs network I/O, and a gate asserts it.** While
/// #5 and #14 (data residency) are open there is no answer to *where* a payload would
/// land, so the honest build is one that cannot send it anywhere. Selecting a vendor is
/// then a single implementation of this interface, wired at one injection point — the same
/// shape FND-4 used for the chat vendor.
abstract interface class AnalyticsSink {
  /// Records a screened event.
  Future<void> record(AnalyticsRecord record);

  /// Records a crash or non-fatal error (NFR-REL-01).
  Future<void> recordCrash(CrashReport report);
}

/// The shipped sink: accepts everything, transmits nothing.
///
/// Not a placeholder to be replaced with "the real one" later — it is the correct sink
/// for a build with no selected vendor and no residency decision. The instrumentation
/// above it is real, exercised and tested; only the destination is absent, and its
/// absence is asserted by `analytics_sink_test.dart` so it cannot be filled in by
/// accident before #5 and #14 are answered.
class NoOpAnalyticsSink implements AnalyticsSink {
  const NoOpAnalyticsSink();

  @override
  Future<void> record(AnalyticsRecord record) async {}

  @override
  Future<void> recordCrash(CrashReport report) async {}
}

/// Prints to the debug console. Debug builds only, never wired in release.
///
/// This is what makes the DoD's "events verified emitting from the component gallery"
/// checkable by a human running the app, rather than only by a test.
class DebugAnalyticsSink implements AnalyticsSink {
  const DebugAnalyticsSink();

  @override
  Future<void> record(AnalyticsRecord record) async {
    if (!kDebugMode) return;
    // Through HRD-1's redactor (SEC-03). OBS-1's payloads are PII-free by construction
    // and a gate enforces it — this is the second lock, for the day a field is added to a
    // payload and the gate is updated in the same commit.
    QDiagnostics.debugPrint('[analytics] ${record.toWire()}');
  }

  @override
  Future<void> recordCrash(CrashReport report) async {
    if (!kDebugMode) return;
    QDiagnostics.debugPrint('[crash] ${report.toWire()}');
  }
}

/// Keeps what it was given, for tests.
class RecordingAnalyticsSink implements AnalyticsSink {
  final List<AnalyticsRecord> records = <AnalyticsRecord>[];
  final List<CrashReport> crashes = <CrashReport>[];

  /// Every event name recorded, in order.
  List<String> get names =>
      records.map((AnalyticsRecord r) => r.event.wireName).toList();

  /// Every wire payload, for the SEC-09 assertions.
  List<Map<String, Object>> get payloads =>
      records.map((AnalyticsRecord r) => r.toWire()).toList();

  void clear() {
    records.clear();
    crashes.clear();
  }

  @override
  Future<void> record(AnalyticsRecord record) async => records.add(record);

  @override
  Future<void> recordCrash(CrashReport report) async => crashes.add(report);
}
