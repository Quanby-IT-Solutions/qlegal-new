import 'dart:ui' show Tristate;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/component_gallery.dart';
import '../../support/harness.dart';

/// FR-NAV-02, SF-03, SF-07 — the Annex A-2 navigation bar.
void main() {
  Widget bar({
    List<QNavDestination>? destinations,
    int selectedIndex = 0,
    ValueChanged<int>? onSelected,
  }) {
    return QNavBar(
      destinations: destinations ?? ComponentGallery.annexA2Destinations(),
      selectedIndex: selectedIndex,
      onDestinationSelected: onSelected ?? (int _) {},
    );
  }

  testWidgets('reproduces the Annex A-2 destinations, labels and all', (
    WidgetTester tester,
  ) async {
    await pumpComponent(tester, bar());

    for (final String label in <String>[
      'Home',
      'Documents',
      'Notifications',
      'Help',
    ]) {
      expect(find.text(label), findsOneWidget);
    }
  });

  testWidgets('a destination cannot exist without a label (FR-NAV-02)', (
    WidgetTester tester,
  ) async {
    expect(
      () => QNavDestination(
        label: '',
        icon: Icons.home_outlined,
        selectedIcon: Icons.home,
        routeName: 'home',
      ),
      throwsAssertionError,
    );
  });

  testWidgets(
    'selection is carried by the supplied filled SVG, not colour alone (SF-07)',
    (WidgetTester tester) async {
      await pumpComponent(tester, bar(selectedIndex: 1));

      // The selected destination shows its filled icon; the others show outlines. A
      // greyscale render therefore still identifies where the user is.
      final List<String> assets = tester
          .widgetList<QIcon>(find.byType(QIcon))
          .map((QIcon icon) => icon.asset)
          .toList();
      expect(assets, contains(QIcons.documentsFilled));
      expect(assets, contains(QIcons.home));
      expect(assets, isNot(contains(QIcons.documents)));
    },
  );

  testWidgets('the four routes map to the approved outline and filled pairs', (
    WidgetTester tester,
  ) async {
    const List<(String, String)> expectedBySelection = <(String, String)>[
      (QIcons.homeFilled, QIcons.home),
      (QIcons.documentsFilled, QIcons.documents),
      (QIcons.notificationsFilled, QIcons.notifications),
      (QIcons.help, QIcons.help),
    ];

    for (int selected = 0; selected < expectedBySelection.length; selected++) {
      await pumpComponent(tester, bar(selectedIndex: selected));
      final List<String> assets = tester
          .widgetList<QIcon>(find.byType(QIcon))
          .map((QIcon icon) => icon.asset)
          .toList();
      expect(assets[selected], expectedBySelection[selected].$1);
      expect(assets, hasLength(4));
    }
  });

  testWidgets('selection is announced to the screen reader', (
    WidgetTester tester,
  ) async {
    final SemanticsHandle handle = tester.ensureSemantics();
    await pumpComponent(tester, bar(selectedIndex: 2));

    // `isSelected` is a tri-state — unset, true or false — because "not selected" and
    // "not selectable" are different announcements.
    expect(
      tester
          .getSemantics(find.bySemanticsLabel('Notifications'))
          .getSemanticsData()
          .flagsCollection
          .isSelected,
      Tristate.isTrue,
    );

    handle.dispose();
  });

  testWidgets('tapping a destination reports its index', (
    WidgetTester tester,
  ) async {
    int? selected;
    await pumpComponent(tester, bar(onSelected: (int i) => selected = i));

    // The last destination: in `flutter test` every glyph is a square of the font size,
    // so the labels are far wider than in Roboto and the bar scrolls even at 100%. That
    // makes this the useful case to assert — SF-03 allows scrolling but forbids an
    // *unreachable* control, so the destination must still be scrollable-to and tappable.
    await tester.ensureVisible(find.text('Help'));
    await tester.pump();
    await tester.tap(find.text('Help'));
    await tester.pump();

    expect(selected, 3);
  });

  testWidgets('labels are never truncated at 200% font scale (SF-03)', (
    WidgetTester tester,
  ) async {
    await pumpComponent(tester, bar(), textScale: 2.0);

    // No overflow exception, and every label still rendered in full. The bar scrolls
    // rather than clipping — see WN-012.
    expect(tester.takeException(), isNull);
    for (final String label in <String>[
      'Home',
      'Documents',
      'Notifications',
      'Help',
    ]) {
      final RenderParagraph paragraph = tester.renderObject<RenderParagraph>(
        find.text(label),
      );
      expect(
        paragraph.didExceedMaxLines,
        isFalse,
        reason: '"$label" is clipped at 200% scale',
      );
    }
  });

  testWidgets('a fifth destination is a data change, not a rework (#25)', (
    WidgetTester tester,
  ) async {
    // Open item #25 asks whether pending invitations get their own destination.
    // Neither answer is assumed; this proves the component absorbs either one.
    await pumpComponent(
      tester,
      bar(
        destinations: <QNavDestination>[
          ...ComponentGallery.annexA2Destinations(),
          const QNavDestination(
            label: 'Invitations',
            icon: Icons.mail_outline,
            selectedIcon: Icons.mail,
            routeName: 'invitations',
          ),
        ],
      ),
    );

    expect(find.text('Invitations'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('more than five destinations is refused', (
    WidgetTester tester,
  ) async {
    expect(
      () => QNavBar(
        destinations: <QNavDestination>[
          for (int i = 0; i < 6; i++)
            QNavDestination(
              label: 'Item $i',
              icon: Icons.circle_outlined,
              selectedIcon: Icons.circle,
              routeName: 'item$i',
            ),
        ],
        selectedIndex: 0,
        onDestinationSelected: (int _) {},
      ),
      throwsAssertionError,
    );
  });
}
