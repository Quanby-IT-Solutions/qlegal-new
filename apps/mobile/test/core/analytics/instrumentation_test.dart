import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/component_gallery.dart';
import '../../support/evidence.dart';

/// NFR-REL-06 — "events fire from the shared components … so screens inherit tracking
/// rather than adding it per screen".
///
/// The claim under test is not "an event can be emitted" but "a screen that writes no
/// analytics code is still instrumented". Every case below therefore uses the shared
/// components exactly as a screen ticket would, and none of them names an event.
void main() {
  late RecordingAnalyticsSink sink;
  late AnalyticsService service;

  setUp(() {
    sink = RecordingAnalyticsSink();
    service = AnalyticsService(
      sink: sink,
      consent: AnalyticsConsent.granted,
      releaseTag: const ReleaseTag(
        version: '1.0.0',
        build: '1',
        environment: 'test',
      ),
    );
  });

  Widget wrap(Widget child) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(
      body: AnalyticsScope(service: service, child: child),
    ),
  );

  group('OBS1-T14 — QButton reports its own activation', () {
    testWidgets('a tap emits action_tapped carrying the role and the step', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          QAnalyticsStep(
            flow: 'onboarding',
            step: 'welcome',
            index: 1,
            count: 10,
            // A screen ticket writes exactly this and nothing else.
            child: QButton.primary(
              label: 'Let’s get started',
              onPressed: () {},
            ),
          ),
        ),
      );
      await tester.pump();
      sink.clear();

      await tester.tap(find.byType(QButton));
      await tester.pump();

      expect(sink.names, <String>['action_tapped']);
      expect(sink.payloads.single, containsPair('role', 'primary'));
      expect(sink.payloads.single, containsPair('step', 'welcome'));
      expect(sink.payloads.single, containsPair('flow', 'onboarding'));
    });

    testWidgets('the label never reaches the payload (SEC-09)', (
      WidgetTester tester,
    ) async {
      // The worst realistic case: a label that interpolates the user's email address.
      const String label = 'Resend to juan@example.ph';
      await tester.pumpWidget(
        wrap(QButton.primary(label: label, onPressed: () {})),
      );
      await tester.tap(find.byType(QButton));
      await tester.pump();

      expect(sink.payloads.single.toString(), isNot(contains('juan')));
      expect(sink.payloads.single.toString(), isNot(contains('Resend')));
      expect(sink.payloads.single.containsKey('action'), isFalse);
    });

    testWidgets('every variant reports a distinct role', (
      WidgetTester tester,
    ) async {
      for (final (QButtonVariant variant, Widget button)
          in <(QButtonVariant, Widget)>[
            (
              QButtonVariant.primary,
              QButton.primary(label: 'a', onPressed: () {}),
            ),
            (
              QButtonVariant.secondary,
              QButton.secondary(label: 'b', onPressed: () {}),
            ),
            (
              QButtonVariant.tertiary,
              QButton.tertiary(label: 'c', onPressed: () {}),
            ),
            (
              QButtonVariant.destructive,
              QButton.destructive(label: 'Delete document', onPressed: () {}),
            ),
          ]) {
        sink.clear();
        await tester.pumpWidget(wrap(button));
        await tester.tap(find.byType(QButton));
        await tester.pump();
        expect(
          sink.payloads.single,
          containsPair('role', variant.analyticsRole),
        );
      }
    });

    testWidgets(
      'an explicit action token disambiguates two same-role controls',
      (WidgetTester tester) async {
        await tester.pumpWidget(
          wrap(
            QButton.tertiary(
              label: 'Change email',
              onPressed: () {},
              analyticsAction: 'change_email',
            ),
          ),
        );
        await tester.tap(find.byType(QButton));
        await tester.pump();

        expect(sink.payloads.single, containsPair('action', 'change_email'));
      },
    );

    testWidgets('a disabled button emits nothing and still explains itself', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        wrap(
          const QButton.primary(
            label: 'Continue',
            onPressed: null,
            disabledReason: 'Enter your code first',
          ),
        ),
      );
      await tester.tap(find.byType(QButton), warnIfMissed: false);
      await tester.pump();

      expect(sink.records, isEmpty);
      expect(find.text('Enter your code first'), findsOneWidget);
    });

    testWidgets('with no scope the button still works — the gallery has none', (
      WidgetTester tester,
    ) async {
      int taps = 0;
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          home: Scaffold(
            body: QButton.primary(label: 'Continue', onPressed: () => taps++),
          ),
        ),
      );
      await tester.tap(find.byType(QButton));
      await tester.pump();

      expect(taps, 1);
      expect(sink.records, isEmpty);
    });
  });

  group('OBS1-T21 — the Definition of Done, run against the real gallery', () {
    // "Events verified emitting from the component gallery with zero PII in payloads."
    //
    // The gallery is FND-1's fixture, not one written for this test, and its labels are
    // the product's own — "Let’s get started", "Delete document", "I’ll sign later".
    // Tapping every button in it is the closest thing to the DoD sentence that can be
    // automated, and it is the case that would actually leak if payloads carried copy.
    testWidgets('every gallery button emits, and no payload carries its label', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(1200, 3000));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      final GallerySection buttons = ComponentGallery.sections().firstWhere(
        (GallerySection section) => section.name == 'buttons',
      );

      await tester.pumpWidget(
        wrap(
          QAnalyticsStep(
            flow: 'onboarding',
            step: 'component_gallery',
            child: Builder(builder: buttons.build),
          ),
        ),
      );
      await tester.pump();
      sink.clear();

      final Finder all = find.byType(QButton);
      final int count = tester.widgetList<QButton>(all).length;
      expect(
        count,
        greaterThan(4),
        reason: 'the gallery shows every button state',
      );

      int tapped = 0;
      for (int i = 0; i < count; i++) {
        final QButton button = tester.widget<QButton>(all.at(i));
        if (button.onPressed == null || button.isLoading) continue;
        await tester.tap(all.at(i), warnIfMissed: false);
        await tester.pump();
        tapped++;
      }

      expect(sink.names, hasLength(tapped));
      expect(sink.names.toSet(), <String>{'action_tapped'});

      // Zero PII: every gallery label, checked against every payload.
      final String emitted = sink.payloads.toString();
      for (final QButton button in tester.widgetList<QButton>(all)) {
        expect(
          emitted,
          isNot(contains(button.label)),
          reason: 'the label "${button.label}" reached a payload',
        );
      }
      for (final Map<String, Object> payload in sink.payloads) {
        expect(payload, containsPair('step', 'component_gallery'));
        expect(
          payload['role'],
          isIn(<String>['primary', 'secondary', 'tertiary', 'destructive']),
        );
      }

      // The DoD artefact: exactly what a vendor would have received, written down so a
      // reviewer reads the payloads rather than taking the assertions' word for it.
      final Directory dir = Directory('$kEvidenceDir/obs-1')
        ..createSync(recursive: true);
      File('${dir.path}/gallery-events.md').writeAsStringSync(
        <String>[
          '# OBS-1 — events emitted from the FND-1 component gallery',
          '',
          '**Generated by `OBS1-T21`. Do not edit by hand.**',
          '',
          'The Definition of Done requires "events verified emitting from the component',
          'gallery with zero PII in payloads". Below is every payload produced by',
          'tapping every enabled button in the gallery, exactly as an `AnalyticsSink`',
          'receives it.',
          '',
          'The gallery labels are the product\'s own. None of them appears below, and',
          'the test asserts that for each label individually.',
          '',
          '| # | Payload |',
          '|---|---|',
          for (int i = 0; i < sink.payloads.length; i++)
            '| ${i + 1} | `${sink.payloads[i]}` |',
          '',
          '## Labels checked against every payload',
          '',
          for (final QButton button in tester.widgetList<QButton>(all))
            '* `${button.label}` — absent',
          '',
        ].join('\n'),
      );
    });
  });

  group('OBS1-T15 — help invocation is reported by the wrapper, not by screens', () {
    Future<WidgetRef> pumpApp(WidgetTester tester) async {
      late WidgetRef capturedRef;
      await tester.pumpWidget(
        ProviderScope(
          child: MaterialApp(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            builder: (BuildContext context, Widget? child) => AnalyticsScope(
              service: service,
              child: Consumer(
                builder: (BuildContext context, WidgetRef ref, Widget? _) {
                  capturedRef = ref;
                  return SupportScope(
                    dialler: (Uri uri) async => true,
                    onOpenChat: (SupportContext c) async {},
                    child: child ?? const SizedBox.shrink(),
                  );
                },
              ),
            ),
            home: const Scaffold(body: SizedBox.expand()),
          ),
        ),
      );
      await tester.pumpAndSettle();
      return capturedRef;
    }

    testWidgets('the persistent button reports its surface', (
      WidgetTester tester,
    ) async {
      await pumpApp(tester);
      sink.clear();

      // VD-29: the floating pill is removed; help opens from a screen's own control.
      expect(find.text('Get help'), findsNothing);
      SupportScope.openFrom(tester.element(find.byType(Scaffold).first));
      await tester.pumpAndSettle();

      expect(sink.names, <String>['help_invoked']);
      expect(
        sink.payloads.single,
        containsPair('surface', 'screen_control'),
      );
      expect(sink.payloads.single, containsPair('offline', false));
    });

    testWidgets('the proactive banner reports a different surface', (
      WidgetTester tester,
    ) async {
      final WidgetRef ref = await pumpApp(tester);
      final SupportContextController controller = ref.read(
        supportContextControllerProvider.notifier,
      );
      controller.recordFailure('id-capture');
      controller.recordFailure('id-capture');
      await tester.pumpAndSettle();
      sink.clear();

      // The banner's own action is a `QButton`, and it shares its label with the
      // persistent affordance — so the finder has to be the one a user's finger is.
      await tester.tap(
        find.descendant(
          of: find.byType(QButton),
          matching: find.text('Get help'),
        ),
      );
      await tester.pumpAndSettle();

      expect(
        sink.names,
        <String>['action_tapped', 'help_invoked'],
        reason:
            'the banner\'s button is a shared component, so it reports as one as well as '
            'opening the sheet',
      );
      expect(sink.payloads.first, containsPair('action', 'proactive_help'));
      expect(
        sink.payloads.last,
        containsPair('surface', 'proactive_banner'),
        reason:
            'a step where SF-29 has to push help is a step with a usability defect, and '
            'the funnel should be able to say so',
      );
    });
  });
}
