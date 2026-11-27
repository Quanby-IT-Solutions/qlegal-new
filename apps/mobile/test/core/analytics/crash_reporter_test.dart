import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';

/// NFR-REL-01 — crash and error reporting, privacy-compliant per SEC-09.
void main() {
  late RecordingAnalyticsSink sink;
  late AnalyticsService service;

  setUp(() {
    sink = RecordingAnalyticsSink();
    service = AnalyticsService(sink: sink, consent: AnalyticsConsent.unknown);
  });

  group('OBS1-T08 — the exception message never leaves the device', () {
    test(
      'a message carrying an email address is discarded, the type is kept',
      () {
        final CrashReport report = CrashReporter.describe(
          const FormatException('could not parse "juan@example.ph"'),
          StackTrace.current,
          library: 'widgets library',
          fatal: false,
        );

        expect(report.errorType, 'FormatException');
        expect(report.toWire().toString(), isNot(contains('juan@example.ph')));
        expect(report.toWire().toString(), isNot(contains('could not parse')));
      },
    );

    test('a message carrying a document title is discarded too', () {
      final CrashReport report = CrashReporter.describe(
        Exception('failed to open Deed of Sale - Santos.pdf'),
        null,
        library: 'unknown',
        fatal: true,
      );
      expect(report.toWire().toString(), isNot(contains('Deed of Sale')));
      expect(report.fatal, isTrue);
    });
  });

  group('OBS1-T09 — stack frames are kept, locations are screened', () {
    test(
      'package: and dart: frames survive verbatim — symbolication needs them',
      () {
        final StackTrace stack = StackTrace.fromString(
          '#0      _AState.build (package:mobile/lib/a.dart:12:3)\n'
          '#1      StatefulElement.build (package:flutter/src/widgets/framework.dart:5)\n',
        );
        final List<String> frames = CrashReporter.reduceStack(stack);
        expect(frames, hasLength(2));
        expect(frames.first, contains('package:mobile/lib/a.dart:12:3'));
      },
    );

    test(
      'a filesystem path is redacted — it names the person who built it',
      () {
        final StackTrace stack = StackTrace.fromString(
          '#0      main (file:///Users/juan/dev/qlegal/lib/main.dart:12:3)\n',
        );
        final List<String> frames = CrashReporter.reduceStack(stack);
        expect(frames.single, '#0      main (<redacted>)');
        expect(frames.single, isNot(contains('juan')));
      },
    );

    test(
      'the stack is truncated, and a null stack is empty rather than absent',
      () {
        final StackTrace long = StackTrace.fromString(
          List<String>.generate(
            100,
            (int i) => '#$i      f (package:mobile/a.dart:$i:1)',
          ).join('\n'),
        );
        expect(
          CrashReporter.reduceStack(long),
          hasLength(CrashReporter.maxFrames),
        );
        expect(CrashReporter.reduceStack(null), isEmpty);
      },
    );

    test('non-frame noise is dropped', () {
      final StackTrace stack = StackTrace.fromString(
        'Bad state: something\n'
        '#0      f (package:mobile/a.dart:1:1)\n'
        '<asynchronous suspension>\n',
      );
      expect(CrashReporter.reduceStack(stack), hasLength(1));
    });
  });

  group('OBS1-T10 — the handlers are claimed and the error still surfaces', () {
    test('a framework error is reported and still presented', () {
      final List<FlutterErrorDetails> presented = <FlutterErrorDetails>[];
      final FlutterExceptionHandler? original = FlutterError.onError;
      FlutterError.onError = presented.add;

      final CrashReporter reporter = CrashReporter(() => service);
      reporter.install();
      addTearDown(() {
        reporter.uninstall();
        FlutterError.onError = original;
      });

      FlutterError.onError!(
        FlutterErrorDetails(
          exception: StateError('boom'),
          library: 'rendering library',
        ),
      );

      expect(sink.crashes.single.errorType, 'StateError');
      expect(sink.crashes.single.library, 'rendering library');
      expect(sink.crashes.single.fatal, isFalse);
      expect(
        presented,
        hasLength(1),
        reason:
            'a reporter that swallows the error takes away the red screen and gives the '
            'user a blank one instead',
      );
    });

    test(
      'install is idempotent and uninstall restores the previous handler',
      () {
        final FlutterExceptionHandler? original = FlutterError.onError;
        final CrashReporter reporter = CrashReporter(() => service);
        reporter
          ..install()
          ..install();
        expect(FlutterError.onError, isNot(same(original)));
        reporter.uninstall();
        expect(FlutterError.onError, same(original));
      },
    );

    test('consent still gates it — denied means no report', () {
      final AnalyticsService denied = AnalyticsService(
        sink: sink,
        consent: AnalyticsConsent.denied,
      );
      final FlutterExceptionHandler? original = FlutterError.onError;
      // Terminate the chain in a collector. `CrashReporter` deliberately forwards to the
      // handler it replaced, and in a test run that handler is `flutter_test`'s — which
      // would report this deliberate error as a real one.
      FlutterError.onError = (FlutterErrorDetails _) {};
      final CrashReporter reporter = CrashReporter(() => denied);
      reporter.install();
      addTearDown(() {
        reporter.uninstall();
        FlutterError.onError = original;
      });

      FlutterError.onError!(
        FlutterErrorDetails(exception: StateError('boom'), library: 'x'),
      );

      expect(sink.crashes, isEmpty);
    });

    test(
      'the service is resolved per error, so a consent change takes effect',
      () {
        AnalyticsConsent consent = AnalyticsConsent.denied;
        final FlutterExceptionHandler? original = FlutterError.onError;
        FlutterError.onError = (FlutterErrorDetails _) {};
        final CrashReporter reporter = CrashReporter(
          () => AnalyticsService(sink: sink, consent: consent),
        );
        reporter.install();
        addTearDown(() {
          reporter.uninstall();
          FlutterError.onError = original;
        });

        FlutterError.onError!(
          FlutterErrorDetails(exception: StateError('a'), library: 'x'),
        );
        expect(sink.crashes, isEmpty);

        consent = AnalyticsConsent.granted;
        FlutterError.onError!(
          FlutterErrorDetails(exception: StateError('b'), library: 'x'),
        );
        expect(sink.crashes, hasLength(1));
      },
    );
  });
}
