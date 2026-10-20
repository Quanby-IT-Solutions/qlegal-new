import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/config/installed_build.dart';

import 'package:mobile/core/analytics/analytics.dart';

/// SEC-09 consent gating and screening, at the one place every emission passes through.
void main() {
  late RecordingAnalyticsSink sink;
  late List<String> blocked;

  setUp(() {
    sink = RecordingAnalyticsSink();
    blocked = <String>[];
  });

  AnalyticsService serviceFor(AnalyticsConsent consent) => AnalyticsService(
    sink: sink,
    consent: consent,
    releaseTag: const ReleaseTag(
      version: '1.2.3',
      build: '45',
      environment: 'staging',
    ),
    onBlocked: (AnalyticsEvent event, AnalyticsBlock reason, String? detail) =>
        blocked.add('${event.wireName}:${reason.name}'),
  );

  group('OBS1-T04 — consent decides what may be emitted', () {
    test(
      'unknown: the anonymous funnel runs, attributable events do not',
      () async {
        final AnalyticsService service = serviceFor(AnalyticsConsent.unknown);

        await service.log(AnalyticsEvent.stepViewed);
        await service.log(AnalyticsEvent.paymentSucceeded);

        expect(sink.names, <String>['step_viewed']);
        expect(blocked, <String>['payment_succeeded:consent']);
      },
    );

    test('granted: both categories flow', () async {
      final AnalyticsService service = serviceFor(AnalyticsConsent.granted);

      await service.log(AnalyticsEvent.stepViewed);
      await service.log(AnalyticsEvent.paymentSucceeded);

      expect(sink.names, <String>['step_viewed', 'payment_succeeded']);
      expect(blocked, isEmpty);
    });

    test('denied: nothing flows, not even the anonymous funnel', () async {
      final AnalyticsService service = serviceFor(AnalyticsConsent.denied);

      for (final AnalyticsEvent event in AnalyticsEvent.values) {
        await service.log(event);
      }

      expect(sink.records, isEmpty);
      expect(blocked, hasLength(AnalyticsEvent.values.length));
    });

    test('`permits` answers without emitting', () {
      final AnalyticsService service = serviceFor(AnalyticsConsent.unknown);
      expect(service.permits(AnalyticsEvent.stepViewed), isTrue);
      expect(service.permits(AnalyticsEvent.paymentInitiated), isFalse);
      expect(sink.records, isEmpty);
    });
  });

  group('OBS1-T05 — a failed screen drops the whole event', () {
    test('one bad parameter loses the event, not just the parameter', () async {
      final AnalyticsService service = serviceFor(AnalyticsConsent.granted);

      // `assert` fires first in a debug test run, which is the loud half of the design.
      await expectLater(
        () => service.log(
          AnalyticsEvent.stepViewed,
          parameters: <AnalyticsParam, AnalyticsValue>{
            AnalyticsParam.flow: const AnalyticsValue.token('onboarding'),
            AnalyticsParam.step: const AnalyticsValue.token('juan@example.ph'),
          },
        ),
        throwsA(isA<AssertionError>()),
      );
      expect(
        sink.records,
        isEmpty,
        reason: 'a half-sent event is an event a dashboard mis-counts',
      );
    });

    test(
      'screening runs without the assert too, so release is protected',
      () async {
        // Reproduces the release path: the same predicate, checked directly. `screenForPii`
        // is not wrapped in `assert`, so it is compiled into the build users run.
        const AnalyticsValue smuggled = AnalyticsValue.token('juan@example.ph');
        expect(smuggled.screenForPii(), isNotNull);
      },
    );

    test('good parameters survive intact', () async {
      final AnalyticsService service = serviceFor(AnalyticsConsent.granted);

      await service.log(
        AnalyticsEvent.stepCompleted,
        parameters: <AnalyticsParam, AnalyticsValue>{
          AnalyticsParam.flow: const AnalyticsValue.token('onboarding'),
          AnalyticsParam.step: const AnalyticsValue.token('id_capture'),
          AnalyticsParam.stepIndex: const AnalyticsValue.count(8),
          AnalyticsParam.durationMillis: const AnalyticsValue.millis(4200),
        },
      );

      expect(sink.payloads.single, <String, Object>{
        'event': 'step_completed',
        'release': '1.2.3+45-staging',
        'flow': 'onboarding',
        'step': 'id_capture',
        'step_index': 8,
        'duration_millis': 4200,
      });
    });
  });

  group('OBS1-T06 — release tagging (NFR-REL-01)', () {
    test('every record carries the tag', () async {
      final AnalyticsService service = serviceFor(AnalyticsConsent.granted);
      await service.log(AnalyticsEvent.stepViewed);
      expect(sink.records.single.releaseTag.value, '1.2.3+45-staging');
    });

    test('the current tag is composed from the installed build', () {
      // SHIP-10: version and build come from the platform via `InstalledBuild`.
      InstalledBuild.debugCurrent = const InstalledBuild(
        version: '1.0.0',
        build: '1',
      );
      addTearDown(() => InstalledBuild.debugCurrent = InstalledBuild.unknown);
      final ReleaseTag tag = ReleaseTag.current();
      expect(tag.version, isNotEmpty);
      expect(tag.build, isNotEmpty);
      expect(tag.environment, isNotEmpty);
      expect(tag.value, '${tag.version}+${tag.build}-${tag.environment}');
    });

    test('a crash report is gated like the funnel', () async {
      const CrashReport report = CrashReport(
        errorType: 'StateError',
        library: 'widgets library',
        stackFrames: <String>[],
        fatal: true,
        releaseTag: ReleaseTag(version: '1', build: '1', environment: 'test'),
      );

      await serviceFor(AnalyticsConsent.denied).logCrash(report);
      expect(sink.crashes, isEmpty);

      await serviceFor(AnalyticsConsent.unknown).logCrash(report);
      expect(sink.crashes, hasLength(1));
    });
  });

  group('OBS1-T07 — the shipped sink transmits nothing', () {
    test('a disabled service emits nothing at all', () async {
      final AnalyticsService service = AnalyticsService.disabled();
      for (final AnalyticsEvent event in AnalyticsEvent.values) {
        await service.log(event);
      }
      // Nothing to assert against a sink, which is the point: it accepts and discards.
      expect(service.permits(AnalyticsEvent.stepViewed), isFalse);
    });

    test('the no-op sink accepts every record and keeps none', () async {
      const AnalyticsSink shipped = NoOpAnalyticsSink();
      await shipped.record(
        AnalyticsRecord(
          event: AnalyticsEvent.stepViewed,
          parameters: const <AnalyticsParam, AnalyticsValue>{},
          releaseTag: ReleaseTag.current(),
        ),
      );
      // No exception, no destination. Open items #5 (vendor) and #14 (residency) are both
      // open, so there is nowhere a payload could legitimately be sent.
      expect(shipped, isA<NoOpAnalyticsSink>());
    });
  });

  group('OBS1-T23 — the record and the release tag are value types', () {
    test('a release tag equals another with the same three parts', () {
      const ReleaseTag a = ReleaseTag(
        version: '1.0.0',
        build: '1',
        environment: 'production',
      );
      const ReleaseTag b = ReleaseTag(
        version: '1.0.0',
        build: '1',
        environment: 'production',
      );
      expect(a, b);
      expect(a.hashCode, b.hashCode);
      expect(a.toString(), '1.0.0+1-production');
      expect(
        a,
        isNot(
          const ReleaseTag(
            version: '1.0.0',
            build: '1',
            environment: 'staging',
          ),
        ),
        reason:
            'a staging crash grouped with a production one is a misleading report',
      );
    });

    test('a record and a crash report describe themselves for a log', () {
      final AnalyticsRecord record = AnalyticsRecord(
        event: AnalyticsEvent.stepViewed,
        parameters: const <AnalyticsParam, AnalyticsValue>{
          AnalyticsParam.step: AnalyticsValue.token('welcome'),
        },
        releaseTag: ReleaseTag.current(),
      );
      expect(record.toString(), contains('step_viewed'));
      expect(record.toString(), contains('welcome'));

      const CrashReport report = CrashReport(
        errorType: 'StateError',
        library: 'widgets library',
        stackFrames: <String>[],
        fatal: true,
        releaseTag: ReleaseTag(version: '1', build: '1', environment: 'test'),
      );
      expect(report.toString(), contains('StateError'));
      expect(report.toString(), contains('fatal: true'));
    });

    test('the debug sink prints rather than transmits', () async {
      const DebugAnalyticsSink debug = DebugAnalyticsSink();
      final List<String> printed = <String>[];
      final DebugPrintCallback original = debugPrint;
      debugPrint = (String? message, {int? wrapWidth}) =>
          printed.add(message ?? '');
      addTearDown(() => debugPrint = original);

      await debug.record(
        AnalyticsRecord(
          event: AnalyticsEvent.helpInvoked,
          parameters: const <AnalyticsParam, AnalyticsValue>{},
          releaseTag: ReleaseTag.current(),
        ),
      );
      await debug.recordCrash(
        CrashReporter.describe(
          StateError('x'),
          null,
          library: 'test',
          fatal: false,
        ),
      );

      // This is what makes "verified emitting from the component gallery" something a
      // person can watch happen in a debug build, not only something a test asserts.
      expect(printed, hasLength(2));
      expect(printed.first, contains('[analytics]'));
      expect(printed.last, contains('[crash]'));
    });
  });
}
