import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';

/// NFR-REL-06 — the funnel events fire from the shared layer, not from each screen.
void main() {
  late RecordingAnalyticsSink sink;
  late AnalyticsService service;

  setUp(() {
    sink = RecordingAnalyticsSink();
    service = AnalyticsService(
      sink: sink,
      consent: AnalyticsConsent.unknown,
      releaseTag: const ReleaseTag(
        version: '1.0.0',
        build: '1',
        environment: 'test',
      ),
    );
  });

  Widget wrap(Widget child) => MaterialApp(
    home: AnalyticsScope(service: service, child: child),
  );

  Widget step({
    String name = 'id_capture',
    bool isResumed = false,
    Widget? child,
  }) => QAnalyticsStep(
    flow: 'onboarding',
    step: name,
    index: 8,
    count: 10,
    isResumed: isResumed,
    child: child ?? const _Body(),
  );

  group('OBS1-T11 — a step reports itself', () {
    testWidgets('mounting emits step_viewed with its position', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(step()));
      await tester.pump();

      expect(sink.names, <String>['step_viewed']);
      expect(sink.payloads.single, containsPair('flow', 'onboarding'));
      expect(sink.payloads.single, containsPair('step', 'id_capture'));
      expect(sink.payloads.single, containsPair('step_index', 8));
      expect(sink.payloads.single, containsPair('step_count', 10));
    });

    testWidgets('a resumed step emits flow_resumed first', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(step(isResumed: true)));
      await tester.pump();

      expect(sink.names, <String>['flow_resumed', 'step_viewed']);
    });

    testWidgets('completing emits step_completed with a duration and outcome', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(step()));
      await tester.pump();
      await tester.tap(find.byKey(const Key('complete')));
      await tester.pump();

      expect(sink.names, <String>['step_viewed', 'step_completed']);
      final Map<String, Object> completed = sink.payloads.last;
      expect(completed, containsPair('outcome', 'succeeded'));
      expect(completed['duration_millis'], isA<int>());
    });

    testWidgets('retrying emits step_retried with a classified reason', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(step()));
      await tester.pump();
      await tester.tap(find.byKey(const Key('retry')));
      await tester.pump();

      expect(sink.names, <String>['step_viewed', 'step_retried']);
      expect(sink.payloads.last, containsPair('reason', 'blurred_capture'));
    });
  });

  group('OBS1-T12 — drop-off is measured by leaving, not by reporting', () {
    testWidgets('a step disposed without completing emits step_abandoned', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(step()));
      await tester.pump();
      await tester.pumpWidget(wrap(const SizedBox.shrink()));
      await tester.pump();

      expect(sink.names, <String>['step_viewed', 'step_abandoned']);
      expect(sink.payloads.last, containsPair('outcome', 'abandoned'));
      expect(sink.payloads.last, containsPair('step', 'id_capture'));
    });

    testWidgets('a completed step is not also an abandoned one', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(wrap(step()));
      await tester.pump();
      await tester.tap(find.byKey(const Key('complete')));
      await tester.pump();
      await tester.pumpWidget(wrap(const SizedBox.shrink()));
      await tester.pump();

      expect(sink.names, <String>['step_viewed', 'step_completed']);
    });

    testWidgets('completing twice emits once', (WidgetTester tester) async {
      await tester.pumpWidget(wrap(step()));
      await tester.pump();
      await tester.tap(find.byKey(const Key('complete')));
      await tester.tap(find.byKey(const Key('complete')));
      await tester.pump();

      expect(sink.names, <String>['step_viewed', 'step_completed']);
    });
  });

  group('OBS1-T13 — no scope is a working app, not a broken one', () {
    testWidgets('a step outside any scope renders and emits nothing', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(MaterialApp(home: step()));
      await tester.pump();
      await tester.tap(find.byKey(const Key('complete')));
      await tester.pump();

      expect(find.byKey(const Key('complete')), findsOneWidget);
      expect(sink.records, isEmpty);
    });

    testWidgets('consent denied silences a mounted step entirely', (
      WidgetTester tester,
    ) async {
      final AnalyticsService denied = AnalyticsService(
        sink: sink,
        consent: AnalyticsConsent.denied,
      );
      await tester.pumpWidget(
        MaterialApp(
          home: AnalyticsScope(service: denied, child: step()),
        ),
      );
      await tester.pump();
      await tester.pumpWidget(const MaterialApp(home: SizedBox.shrink()));
      await tester.pump();

      expect(sink.records, isEmpty);
    });

    testWidgets('the step context is readable by descendants', (
      WidgetTester tester,
    ) async {
      AnalyticsStepContext? seen;
      await tester.pumpWidget(
        wrap(
          step(
            child: Builder(
              builder: (BuildContext context) {
                seen = AnalyticsScope.stepOf(context);
                return const SizedBox.shrink();
              },
            ),
          ),
        ),
      );
      await tester.pump();

      expect(seen?.flow, 'onboarding');
      expect(seen?.step, 'id_capture');
    });
  });
}

class _Body extends StatelessWidget {
  const _Body();

  @override
  Widget build(BuildContext context) {
    final AnalyticsStepHandle? handle = QAnalyticsStep.maybeOf(context);
    return Column(
      children: <Widget>[
        TextButton(
          key: const Key('complete'),
          onPressed: () => handle?.completed(),
          child: const Text('complete'),
        ),
        TextButton(
          key: const Key('retry'),
          onPressed: () => handle?.retried(reason: 'blurred_capture'),
          child: const Text('retry'),
        ),
      ],
    );
  }
}
