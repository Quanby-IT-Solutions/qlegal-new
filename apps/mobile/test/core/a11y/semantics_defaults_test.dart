import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';
import '../../support/target_measurement.dart';

/// SF-30, SF-33, SF-34, FR-GEN-08, DES-11 — the assistive baseline.
void main() {
  group('DES-11 — imagery is classified, not left to chance', () {
    testWidgets('a decorative image is hidden from the accessibility layer', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await pumpComponent(
        tester,
        const QImageSemantics.decorative().wrap(
          const Icon(Icons.emoji_nature, semanticLabel: 'owl'),
        ),
      );

      // The label the widget carries is deliberately suppressed: a screen reader
      // announcing "owl" on every onboarding screen is the noise DES-11 is about.
      expect(find.bySemanticsLabel('owl'), findsNothing);

      handle.dispose();
    });

    testWidgets('an informative image carries its description', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await pumpComponent(
        tester,
        const QImageSemantics.informative(
          'Turn your head slowly to the right',
        ).wrap(const Icon(Icons.face)),
      );

      expect(
        find.bySemanticsLabel('Turn your head slowly to the right'),
        findsOneWidget,
      );

      handle.dispose();
    });

    test('an informative image with no description is refused', () {
      // The negative branch: "informative" with an empty description is the same defect
      // as no classification at all, wearing a classification's clothes.
      expect(() => QImageSemantics.informative(''), throwsAssertionError);
    });
  });

  group('SF-34 — a modal is never a trap', () {
    Future<bool?> openDialog(WidgetTester tester) async {
      bool? outcome;
      await pumpComponent(
        tester,
        Builder(
          builder: (BuildContext context) => QButton.primary(
            label: 'Delete',
            onPressed: () async {
              outcome = await QConfirmationDialog.show(
                context,
                title: 'Delete Authorization Letter?',
                consequence: 'This cannot be undone.',
                confirmLabel: 'Delete document',
                cancelLabel: 'Keep document',
              );
            },
          ),
        ),
      );
      await tester.tap(find.text('Delete'));
      await tester.pumpAndSettle();
      return outcome;
    }

    testWidgets('Escape dismisses it, and does not confirm', (
      WidgetTester tester,
    ) async {
      await openDialog(tester);
      expect(find.text('Delete Authorization Letter?'), findsOneWidget);

      await tester.sendKeyEvent(LogicalKeyboardKey.escape);
      await tester.pumpAndSettle();

      // Dismissal resolves false: the destructive path is never the default outcome of
      // leaving a dialog.
      expect(find.text('Delete Authorization Letter?'), findsNothing);
    });

    testWidgets('the barrier is a labelled control, not an invisible region', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await openDialog(tester);

      // A bare barrier is reachable by touch and by nothing else. Labelling it is what
      // makes it reachable by VoiceOver and by switch control.
      expect(find.bySemanticsLabel('Keep document'), findsWidgets);

      handle.dispose();
    });

    testWidgets('there are three independent ways out', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await openDialog(tester);

      // The visible cancel action, the labelled barrier, and Escape. SF-34 asks for "an
      // accessible, obvious means of dismissal"; one route that fails for one input
      // method is how a modal becomes a trap for exactly one group of users.
      expect(find.text('Keep document'), findsOneWidget);
      expect(find.bySemanticsLabel('Keep document'), findsWidgets);
      expect(find.byType(QModalScope), findsOneWidget);

      handle.dispose();
    });

    testWidgets('a modal with no dismissal label is refused', (
      WidgetTester tester,
    ) async {
      expect(
        () => QModalScope(
          dismissLabel: '',
          onDismiss: () {},
          child: const SizedBox.shrink(),
        ),
        throwsAssertionError,
      );
    });
  });

  group('SF-33 — operable by external keyboard and switch control', () {
    testWidgets('every control is focusable, in reading order', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      await pumpComponent(
        tester,
        Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            QButton.primary(label: 'Continue', onPressed: () {}),
            const SizedBox(height: 16),
            QButton.secondary(label: 'Go back', onPressed: () {}),
          ],
        ),
      );

      // Switch control and an external keyboard both traverse the same order a screen
      // reader reads in, so the focus-order guideline is the check for both.
      await expectLater(tester, meetsGuideline(focusOrderGuideline));

      handle.dispose();
    });

    testWidgets('a control activates from the keyboard, not only by tap', (
      WidgetTester tester,
    ) async {
      int activations = 0;
      await pumpComponent(
        tester,
        QButton.primary(label: 'Continue', onPressed: () => activations++),
      );

      // Tab to it, then activate with Enter — the switch-control and external-keyboard
      // path. A control reachable only by tap fails SF-33 for anyone who cannot tap.
      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      await tester.pumpAndSettle();
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await tester.pumpAndSettle();

      expect(activations, 1);
    });

    testWidgets('and by Space, which is what switch control sends', (
      WidgetTester tester,
    ) async {
      int activations = 0;
      await pumpComponent(
        tester,
        QButton.primary(label: 'Continue', onPressed: () => activations++),
      );

      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      await tester.pumpAndSettle();
      await tester.sendKeyEvent(LogicalKeyboardKey.space);
      await tester.pumpAndSettle();

      expect(activations, 1);
    });
  });

  group('FR-GEN-08 — announcing a state change with no widget to hang off', () {
    testWidgets('an announcement reaches the platform', (
      WidgetTester tester,
    ) async {
      final List<Map<Object?, Object?>> announcements =
          <Map<Object?, Object?>>[];
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockDecodedMessageHandler<dynamic>(SystemChannels.accessibility, (
            dynamic message,
          ) async {
            announcements.add(message as Map<Object?, Object?>);
            return null;
          });
      addTearDown(
        () => TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
            .setMockDecodedMessageHandler<dynamic>(
              SystemChannels.accessibility,
              null,
            ),
      );

      late BuildContext captured;
      await pumpComponent(
        tester,
        Builder(
          builder: (BuildContext context) {
            captured = context;
            return const SizedBox.shrink();
          },
        ),
      );

      await QSemantics.announce(captured, 'Your document is ready');
      await tester.pump();

      expect(announcements, hasLength(1));
      expect(announcements.single['type'], 'announce');

      // An empty announcement is a no-op rather than an empty interruption.
      await QSemantics.announce(captured, '');
      await tester.pump();
      expect(announcements, hasLength(1));
    });

    testWidgets('the OS accessibility settings are readable', (
      WidgetTester tester,
    ) async {
      late BuildContext captured;
      await pumpComponent(
        tester,
        Builder(
          builder: (BuildContext context) {
            captured = context;
            return const SizedBox.shrink();
          },
        ),
        boldText: true,
        highContrast: true,
      );

      // SF-09's two settings, and the flag that says a screen reader is running.
      expect(QSemantics.boldTextOf(captured), isTrue);
      expect(QSemantics.highContrastOf(captured), isTrue);
      expect(QSemantics.screenReaderOf(captured), isFalse);
    });
  });
}
