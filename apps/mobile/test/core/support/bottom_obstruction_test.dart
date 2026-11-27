import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/support/bottom_obstruction.dart';

/// `WN-152` — the affordance's obstruction reporter crashed on every route change.
///
/// Reported from a device signing out, and caught by OBS-1 rather than by anything here:
/// **no test covered this widget at all**. `dispose` wrote to a provider synchronously,
/// which is inside `finalizeTree`, and Riverpod forbids modifying a provider while the tree
/// is building or unmounting.
void main() {
  Widget host({required bool showReporter}) => ProviderScope(
    child: MaterialApp(
      home: Scaffold(
        body: showReporter
            ? const QBottomObstructionReporter(
                child: SizedBox(height: 80, width: 100),
              )
            : const SizedBox.shrink(),
      ),
    ),
  );

  group('FND4-T10 — leaving a route does not throw', () {
    testWidgets('unmounting the reporter raises no exception', (
      WidgetTester tester,
    ) async {
      // The exact sequence from the device: a shell route with the bar, then a route
      // without it. Before the fix this threw "Tried to modify a provider while the widget
      // tree was building" every time.
      await tester.pumpWidget(host(showReporter: true));
      await tester.pumpAndSettle();

      await tester.pumpWidget(host(showReporter: false));
      await tester.pumpAndSettle();

      expect(tester.takeException(), isNull);
    });

    testWidgets('the obstruction still drops back to zero', (
      WidgetTester tester,
    ) async {
      // The deferral must not cost the behaviour it defers: the affordance floats in
      // mid-air on every screen outside the shell if this stops happening.
      final ProviderContainer container = ProviderContainer();
      addTearDown(container.dispose);

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: const MaterialApp(
            home: Scaffold(
              body: QBottomObstructionReporter(
                child: SizedBox(height: 80, width: 100),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(
        container.read(bottomObstructionProvider),
        80,
        reason: 'the reporter publishes its measured height',
      );

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: const MaterialApp(home: Scaffold(body: SizedBox.shrink())),
        ),
      );
      await tester.pumpAndSettle();

      expect(container.read(bottomObstructionProvider), 0);
    });

    testWidgets('a route pushed over the bar clears it, and popping restores it', (
      WidgetTester tester,
    ) async {
      // MQA-8, 2026-10-23. Settings, Scan and Messages are *pushed* over the shell, so the
      // shell (and this reporter) stays mounted underneath and its bar's height stayed
      // reported. `SupportScope` read that as "help is a tab" and drew no pill, on screens
      // with no tab bar: no help control at all (Android, Scan and Settings).
      final ProviderContainer container = ProviderContainer();
      addTearDown(container.dispose);
      final GlobalKey<NavigatorState> navigator = GlobalKey<NavigatorState>();

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            navigatorKey: navigator,
            home: const Scaffold(
              bottomNavigationBar: QBottomObstructionReporter(
                child: SizedBox(height: 80, width: 100),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(container.read(bottomObstructionProvider), 80);

      navigator.currentState!.push(
        MaterialPageRoute<void>(builder: (_) => const Scaffold()),
      );
      await tester.pumpAndSettle();
      expect(
        container.read(bottomObstructionProvider),
        0,
        reason:
            'the bar is covered, so nothing obstructs the pill on this screen',
      );

      navigator.currentState!.pop();
      await tester.pumpAndSettle();
      expect(
        container.read(bottomObstructionProvider),
        80,
        reason: 'back on the shell, the bar is there again',
      );
    });

    testWidgets('a container torn down first is not an error', (
      WidgetTester tester,
    ) async {
      // The case the previous implementation was protecting against, kept: the microtask
      // can outlive the scope, and a provider nobody can read no longer needs resetting.
      await tester.pumpWidget(host(showReporter: true));
      await tester.pumpAndSettle();

      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pumpAndSettle();

      expect(tester.takeException(), isNull);
    });
  });
}
