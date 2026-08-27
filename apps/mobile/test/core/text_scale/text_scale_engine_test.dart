import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/text_scale/app_text_scale.dart';
import 'package:mobile/core/text_scale/text_scale_provider.dart';
import 'package:mobile/core/text_scale/text_scale_scope.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

/// SF-02 / SF-03 — the text-scaling engine.
void main() {
  Future<ProviderContainer> makeContainer([
    Map<String, Object> initial = const <String, Object>{},
  ]) async {
    SharedPreferences.setMockInitialValues(initial);
    final SharedPreferences prefs = await SharedPreferences.getInstance();
    final ProviderContainer container = ProviderContainer(
      overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
    );
    addTearDown(container.dispose);
    return container;
  }

  setUp(TestWidgetsFlutterBinding.ensureInitialized);

  group('SF-02 — the steps', () {
    test('there are at least four, and they reach 200%', () {
      expect(AppTextScale.values.length, greaterThanOrEqualTo(4));
      expect(AppTextScale.values.first.factor, 1.0);
      expect(AppTextScale.values.last.factor, 2.0);
      expect(AppTextScale.values.last.percent, 200);
    });

    test('they ascend, with no duplicates', () {
      for (int i = 1; i < AppTextScale.values.length; i++) {
        expect(
          AppTextScale.values[i].factor,
          greaterThan(AppTextScale.values[i - 1].factor),
        );
      }
    });

    test('no step renders smaller than the device default', () {
      // "Text size" never means smaller. Nothing may fall below the SF-01 floor, which
      // the type scale sets at the device default.
      for (final AppTextScale scale in AppTextScale.values) {
        expect(scale.factor, greaterThanOrEqualTo(1.0));
      }
    });

    test('keys round-trip and an unknown key is rejected', () {
      for (final AppTextScale scale in AppTextScale.values) {
        expect(AppTextScale.fromKey(scale.key), scale);
      }
      expect(AppTextScale.fromKey('enormous'), isNull);
      expect(AppTextScale.fromKey(null), isNull);
    });
  });

  group('SF-03 — composing with the OS font scale', () {
    test('the in-app step raises the OS scale', () {
      expect(AppTextScale.maximum.applyTo(TextScaler.noScaling).scale(1), 2.0);
    });

    test('the in-app step never lowers the OS scale', () {
      // The negative branch that matters. A user who has raised iOS Dynamic Type has
      // already told the system they need larger text; "Normal" in this app must not
      // undo that.
      final TextScaler os = TextScaler.linear(1.8);
      expect(AppTextScale.normal.applyTo(os).scale(1), 1.8);
      expect(AppTextScale.large.applyTo(os).scale(1), 1.8);
      expect(AppTextScale.maximum.applyTo(os).scale(1), 2.0);
    });

    test('an OS scale beyond 200% passes through unclamped', () {
      // iOS "Larger Accessibility Sizes" reach roughly 310%. SF-03 fixes 200% as the
      // level every screen must survive, not a ceiling to impose — clamping would take
      // accessibility away from the users who most need it. The harness checks 310%
      // on every screen, so this is evidenced rather than hoped for.
      final TextScaler os = TextScaler.linear(3.1);
      expect(AppTextScale.normal.applyTo(os).scale(1), 3.1);
      expect(AppTextScale.maximum.applyTo(os).scale(1), 3.1);
    });

    test('the two never multiply', () {
      // OS 200% and in-app 200% is 200%, not 400%. A product would put every screen
      // into territory nothing has tested.
      expect(
        AppTextScale.maximum.applyTo(TextScaler.linear(2.0)).scale(1),
        2.0,
      );
    });
  });

  group('SF-02 — applying and persisting', () {
    test('the default defers entirely to the OS', () async {
      final ProviderContainer container = await makeContainer();
      expect(container.read(textScaleControllerProvider), AppTextScale.normal);
    });

    test('a choice is applied and persisted', () async {
      final ProviderContainer container = await makeContainer();
      await container
          .read(textScaleControllerProvider.notifier)
          .setTextScale(AppTextScale.larger);

      expect(container.read(textScaleControllerProvider), AppTextScale.larger);

      final SharedPreferences prefs = await SharedPreferences.getInstance();
      expect(prefs.getString('text_scale'), 'larger');
    });

    test('a stored choice survives the next launch', () async {
      final ProviderContainer container = await makeContainer(<String, Object>{
        'text_scale': 'largest',
      });
      expect(container.read(textScaleControllerProvider), AppTextScale.largest);
    });

    test('a stored step that no longer exists does not break launch', () async {
      final ProviderContainer container = await makeContainer(<String, Object>{
        'text_scale': 'gigantic',
      });
      expect(container.read(textScaleControllerProvider), AppTextScale.normal);
    });

    test('resetting returns to the OS scale', () async {
      final ProviderContainer container = await makeContainer(<String, Object>{
        'text_scale': 'maximum',
      });
      await container.read(textScaleControllerProvider.notifier).reset();

      final SharedPreferences prefs = await SharedPreferences.getInstance();
      expect(prefs.getString('text_scale'), isNull);
      expect(container.read(textScaleControllerProvider), AppTextScale.normal);
    });

    test('every step is offered to the control', () async {
      final ProviderContainer container = await makeContainer();
      expect(container.read(textScaleStepsProvider), AppTextScale.values);
    });
  });

  group('SF-02 — "applies instantly app-wide"', () {
    testWidgets('a change rebuilds every text in the next frame', (
      WidgetTester tester,
    ) async {
      SharedPreferences.setMockInitialValues(<String, Object>{});
      final SharedPreferences prefs = await SharedPreferences.getInstance();
      late WidgetRef capturedRef;

      await tester.pumpWidget(
        ProviderScope(
          overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
          child: MaterialApp(
            builder: (BuildContext context, Widget? child) =>
                TextScaleScope(child: child ?? const SizedBox.shrink()),
            home: Consumer(
              builder: (BuildContext context, WidgetRef ref, Widget? _) {
                capturedRef = ref;
                // Centred so the Text is measured at its own size; as a bare `home` it
                // is stretched to the viewport and reports the same box at every scale.
                return const Center(child: Text('Continue'));
              },
            ),
          ),
        ),
      );

      // Height, not width: the test viewport is wide enough that a one-word label fills
      // it at every scale, so width discriminates nothing.
      double renderedHeight() => tester.getSize(find.text('Continue')).height;

      final double atNormal = renderedHeight();

      await capturedRef
          .read(textScaleControllerProvider.notifier)
          .setTextScale(AppTextScale.maximum);
      await tester.pump();

      // One frame, no restart, no navigation.
      expect(renderedHeight(), greaterThan(atNormal));
    });

    testWidgets('the scope combines the step with the OS scale', (
      WidgetTester tester,
    ) async {
      SharedPreferences.setMockInitialValues(<String, Object>{
        'text_scale': 'large',
      });
      final SharedPreferences prefs = await SharedPreferences.getInstance();
      late BuildContext captured;

      await tester.pumpWidget(
        ProviderScope(
          overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
          child: MediaQuery(
            // The device is already at 150%; the in-app step says 125%.
            data: const MediaQueryData(textScaler: TextScaler.linear(1.5)),
            child: MaterialApp(
              builder: (BuildContext context, Widget? child) =>
                  TextScaleScope(child: child ?? const SizedBox.shrink()),
              home: Builder(
                builder: (BuildContext context) {
                  captured = context;
                  return const SizedBox.shrink();
                },
              ),
            ),
          ),
        ),
      );

      // The larger of the two wins — the OS choice is not undone.
      expect(effectiveTextScaleOf(captured), 1.5);
    });
  });
}
