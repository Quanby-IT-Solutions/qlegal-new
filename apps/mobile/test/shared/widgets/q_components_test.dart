import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

/// Cards, guidance, status and the Back control.
void main() {
  group('QCard', () {
    testWidgets('a tappable card announces itself as one control (SF-30)', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      int taps = 0;

      await pumpComponent(
        tester,
        QCard(
          onTap: () => taps++,
          semanticLabel: 'Authorization Letter. In progress.',
          child: const Text('Authorization Letter'),
        ),
      );

      expect(
        find.bySemanticsLabel('Authorization Letter. In progress.'),
        findsOneWidget,
      );

      await tester.tap(find.text('Authorization Letter'));
      await tester.pump();
      expect(taps, 1);

      handle.dispose();
    });

    testWidgets('a tappable card without a label is refused', (
      WidgetTester tester,
    ) async {
      expect(
        () => QCard(onTap: () {}, child: const Text('x')),
        throwsAssertionError,
      );
    });

    testWidgets('the hero card carries white copy on the authority surface', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        const QCard(tone: QCardTone.hero, child: Text('Start notarization')),
      );

      final DefaultTextStyle style = DefaultTextStyle.of(
        tester.element(find.text('Start notarization')),
      );
      expect(style.style.color, AppPalette.white);
    });

    testWidgets(
      'surface roles expose white, light-blue and warm-gray variants',
      (WidgetTester tester) async {
        await pumpComponent(
          tester,
          const Column(
            children: <Widget>[
              QCard(child: Text('White')),
              QCard(tone: QCardTone.tinted, child: Text('Information')),
              QCard(tone: QCardTone.neutral, child: Text('Neutral')),
            ],
          ),
        );

        final ThemeData theme = Theme.of(tester.element(find.text('White')));
        final List<BoxDecoration> decorations = tester
            .widgetList<DecoratedBox>(find.byType(DecoratedBox))
            .map((DecoratedBox box) => box.decoration)
            .whereType<BoxDecoration>()
            .where(
              (BoxDecoration decoration) =>
                  decoration.borderRadius == AppRadius.cardAll,
            )
            .toList();
        expect(
          decorations.map((BoxDecoration decoration) => decoration.color),
          containsAll(<Color>[
            theme.colorScheme.surfaceContainerLowest,
            theme.colorScheme.primaryContainer,
            theme.colorScheme.surface,
          ]),
        );
      },
    );
  });

  group('QCheckmarkList', () {
    testWidgets('each state carries a different mark (SF-07)', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        const QCheckmarkList(
          items: <QCheckmarkItem>[
            QCheckmarkItem(text: 'Make sure all corners are visible'),
            QCheckmarkItem(
              text: 'Avoid glare and shadows',
              state: QCheckmarkState.blocked,
            ),
            QCheckmarkItem(
              text: 'Make sure text is readable',
              state: QCheckmarkState.pending,
            ),
          ],
        ),
      );

      // Three states, three distinct icons — the greyscale proof.
      expect(find.byIcon(Icons.check_circle), findsOneWidget);
      expect(find.byIcon(Icons.cancel), findsOneWidget);
      expect(find.byIcon(Icons.radio_button_unchecked), findsOneWidget);
    });

    testWidgets('an empty list is refused', (WidgetTester tester) async {
      await pumpComponent(
        tester,
        const QCheckmarkList(items: <QCheckmarkItem>[]),
      );
      expect(tester.takeException(), isAssertionError);
    });
  });

  group('QGuidanceSlot', () {
    testWidgets('renders without any Qee artwork (DES-10, open item #13)', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        const QGuidanceSlot(
          title: 'Hi! I’m Qee.',
          message: 'I’ll guide you through QLegal.',
        ),
      );

      expect(find.text('Hi! I’m Qee.'), findsOneWidget);
      expect(find.text('I’ll guide you through QLegal.'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('a decorative mascot is hidden from the screen reader', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();

      await pumpComponent(
        tester,
        const QGuidanceSlot(
          message: 'I’ll guide you through QLegal.',
          mascot: Icon(Icons.emoji_nature),
        ),
      );

      expect(find.byType(ExcludeSemantics), findsWidgets);
      handle.dispose();
    });

    testWidgets('an informative mascot must be described (DES-11)', (
      WidgetTester tester,
    ) async {
      expect(
        () => QGuidanceSlot(
          message: 'Place your ID inside the frame.',
          mascot: const Icon(Icons.emoji_nature),
          isMascotDecorative: false,
        ),
        throwsAssertionError,
      );
    });
  });

  group('QStatusBadge', () {
    testWidgets('every tone pairs an icon with its words (SF-07)', (
      WidgetTester tester,
    ) async {
      for (final QStatusTone tone in QStatusTone.values) {
        await pumpComponent(tester, QStatusBadge(label: tone.name, tone: tone));
        expect(find.text(tone.name), findsOneWidget);
        expect(find.byType(Icon), findsOneWidget);
      }
    });

    testWidgets('a wordless status is refused', (WidgetTester tester) async {
      expect(
        () => QStatusBadge(label: '', tone: QStatusTone.success),
        throwsAssertionError,
      );
    });

    testWidgets('uses the status-only pill radius', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        const QStatusBadge(label: 'Completed', tone: QStatusTone.success),
      );

      final Container container = tester.widget<Container>(
        find.descendant(
          of: find.byType(QStatusBadge),
          matching: find.byType(Container),
        ),
      );
      expect(
        (container.decoration! as BoxDecoration).borderRadius,
        AppRadius.controlAll,
      );
    });
  });

  group('QBackControl', () {
    testWidgets('is labelled and calls back rather than popping itself', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();
      int presses = 0;

      await pumpComponent(
        tester,
        QBackControl(label: 'Back to your name', onPressed: () => presses++),
      );

      expect(find.bySemanticsLabel('Back to your name'), findsOneWidget);

      await tester.tap(find.byType(QBackControl));
      await tester.pump();

      // SF-21: the screen decides what to preserve before navigating, so the control
      // never navigates on its own.
      expect(presses, 1);

      handle.dispose();
    });

    testWidgets('is announced even when the label is not drawn', (
      WidgetTester tester,
    ) async {
      final SemanticsHandle handle = tester.ensureSemantics();

      await pumpComponent(
        tester,
        QBackControl(label: 'Back', onPressed: () {}, showLabel: false),
      );

      expect(find.text('Back'), findsNothing);
      expect(find.bySemanticsLabel('Back'), findsOneWidget);

      handle.dispose();
    });
  });
}
