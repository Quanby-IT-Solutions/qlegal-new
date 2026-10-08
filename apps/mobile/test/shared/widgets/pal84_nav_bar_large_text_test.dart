import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/component_gallery.dart';
import '../../support/harness.dart';

/// PAL-84 (CON-DEV-5): at 200% text the client's bar keeps all four destinations on
/// screen, with no label clipped or split mid-word. Decided 2026-10-07: four equal cells.
void main() {
  Widget bar({bool scaleLabelsToFit = false}) => QNavBar(
    destinations: ComponentGallery.annexA2Destinations(),
    selectedIndex: 0,
    onDestinationSelected: (int _) {},
    scaleLabelsToFit: scaleLabelsToFit,
  );

  const List<String> labels = <String>[
    'Home',
    'Documents',
    'Notifications',
    'Help',
  ];

  testWidgets('PAL84-T01: at 200% all four destinations are on screen and '
      'tappable without scrolling', (WidgetTester tester) async {
    await pumpComponent(tester, bar(), textScale: 2.0);
    expect(tester.takeException(), isNull);
    expect(
      find.descendant(
        of: find.byType(QNavBar),
        matching: find.byType(Scrollable),
      ),
      findsNothing,
    );
    final Rect screen = Offset.zero & kSmallestSupportedScreen;
    for (final String label in labels) {
      final Rect at = tester.getRect(find.text(label));
      expect(
        at.left >= screen.left && at.right <= screen.right,
        isTrue,
        reason: '"$label" at $at is off the screen',
      );
    }
    int? tapped;
    await pumpComponent(
      tester,
      QNavBar(
        destinations: ComponentGallery.annexA2Destinations(),
        selectedIndex: 0,
        onDestinationSelected: (int i) => tapped = i,
      ),
      textScale: 2.0,
    );
    await tester.tap(find.text('Help'));
    expect(tapped, 3);
  });

  testWidgets('PAL84-T02: at 200% no label is clipped or split mid-word', (
    WidgetTester tester,
  ) async {
    await pumpComponent(tester, bar(), textScale: 2.0);
    for (final String label in labels) {
      final RenderParagraph paragraph = tester.renderObject<RenderParagraph>(
        find.text(label),
      );
      expect(paragraph.didExceedMaxLines, isFalse, reason: label);
      final Set<double> tops = <double>{
        for (final TextBox box in paragraph.getBoxesForSelection(
          TextSelection(baseOffset: 0, extentOffset: label.length),
        ))
          box.top,
      };
      expect(tops, hasLength(1), reason: '"$label" is split');
    }
  });

  testWidgets('PAL84-T03: a screen reader is offered all four tabs at 200%', (
    WidgetTester tester,
  ) async {
    final SemanticsHandle semantics = tester.ensureSemantics();
    await pumpComponent(tester, bar(), textScale: 2.0);
    for (final String label in labels) {
      expect(
        find.semantics.byLabel(label),
        findsOneWidget,
        reason: '"$label" is not in the semantics tree',
      );
    }
    semantics.dispose();
  });
}
