import 'package:mobile/core/analytics/analytics_consent.dart';
import 'package:mobile/core/analytics/analytics_event.dart';
import 'package:mobile/core/analytics/analytics_record.dart';
import 'package:mobile/core/analytics/analytics_sink.dart';
import 'package:mobile/core/analytics/analytics_value.dart';

/// What stopped an event from being emitted.
enum AnalyticsBlock {
  /// Consent does not permit this category (SEC-09).
  consent,

  /// A parameter failed the PII screen. The whole event is dropped.
  screening,
}

/// The one place events become payloads (NFR-REL-06, SEC-09).
///
/// Every emission passes through here, which is what makes the SEC-09 promise auditable:
/// there is a single function to read, and `analytics_service_test.dart` drives every
/// branch of it. A screen or component that reached a vendor SDK directly would bypass
/// both the consent gate and the screen, so nothing else in the app knows a sink exists.
///
/// **Screening runs in release, not only in debug.** An `assert` is compiled out of the
/// build that actually faces users, so an assert-only screen protects the developer and
/// nobody else. A failed screen drops the *entire* event — not the offending parameter —
/// because an event missing a parameter is an event a dashboard silently mis-counts.
class AnalyticsService {
  AnalyticsService({
    required this.sink,
    required this.consent,
    ReleaseTag? releaseTag,
    this.onBlocked,
  }) : releaseTag = releaseTag ?? ReleaseTag.current();

  final AnalyticsSink sink;
  final AnalyticsConsent consent;
  final ReleaseTag releaseTag;

  /// Notified when an event is dropped. Tests assert on it; a vendor never sees it.
  final void Function(
    AnalyticsEvent event,
    AnalyticsBlock reason,
    String? detail,
  )?
  onBlocked;

  /// Whether [event] would be emitted at all, without emitting it.
  bool permits(AnalyticsEvent event) => switch (event.category) {
    AnalyticsCategory.essential => consent.allowsEssential,
    AnalyticsCategory.attributable => consent.allowsAttributable,
  };

  /// Emits [event], if consent permits it and every parameter survives screening.
  Future<void> log(
    AnalyticsEvent event, {
    Map<AnalyticsParam, AnalyticsValue> parameters =
        const <AnalyticsParam, AnalyticsValue>{},
  }) async {
    if (!permits(event)) {
      onBlocked?.call(event, AnalyticsBlock.consent, null);
      return;
    }

    for (final MapEntry<AnalyticsParam, AnalyticsValue> entry
        in parameters.entries) {
      final String? violation = entry.value.screenForPii();
      if (violation == null) continue;
      // Loud in debug so it is fixed at the keyboard; silent-but-dropped in release so a
      // parameter added under pressure cannot become a breach.
      assert(false, '${entry.key.wireName}: $violation');
      onBlocked?.call(
        event,
        AnalyticsBlock.screening,
        '${entry.key.wireName}: $violation',
      );
      return;
    }

    await sink.record(
      AnalyticsRecord(
        event: event,
        parameters: Map<AnalyticsParam, AnalyticsValue>.unmodifiable(
          parameters,
        ),
        releaseTag: releaseTag,
      ),
    );
  }

  /// Records a crash or non-fatal error (NFR-REL-01).
  ///
  /// Gated on [AnalyticsConsent.allowsEssential] like the funnel: a crash report carries
  /// no identifier, but a user who declined telemetry declined telemetry.
  Future<void> logCrash(CrashReport report) async {
    if (!consent.allowsEssential) {
      onBlocked?.call(
        report.fatal ? AnalyticsEvent.appCrash : AnalyticsEvent.appError,
        AnalyticsBlock.consent,
        null,
      );
      return;
    }
    await sink.recordCrash(report);
  }

  /// A service that emits nothing, for tests and for code paths with no scope.
  static AnalyticsService disabled() => AnalyticsService(
    sink: const NoOpAnalyticsSink(),
    consent: AnalyticsConsent.denied,
    releaseTag: const ReleaseTag(
      version: '0.0.0',
      build: '0',
      environment: 'test',
    ),
  );
}
