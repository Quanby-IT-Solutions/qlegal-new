import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// VD-26 — the client bottom bar: Home, Requests, +, QChat, Others.
void main() {
  const List<QNavDestination> items = <QNavDestination>[
    QNavDestination(
      label: 'Home',
      icon: Icons.home_outlined,
      selectedIcon: Icons.home,
      routeName: 'home',
    ),
    QNavDestination(
      label: 'Requests',
      icon: Icons.description_outlined,
      selectedIcon: Icons.description,
      routeName: 'documents',
    ),
    QNavDestination(
      label: 'QChat',
      icon: Icons.chat_bubble_outline,
      selectedIcon: Icons.chat_bubble,
      routeName: 'messages',
      badgeCount: 2,
    ),
    QNavDestination(
      label: 'Others',
      icon: Icons.menu,
      selectedIcon: Icons.menu,
      routeName: 'others',
    ),
  ];

  Future<void> pump(
    WidgetTester tester, {
    int selected = 0,
    ValueChanged<int>? onSelect,
    VoidCallback? onCreate,
  }) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        home: Scaffold(
          bottomNavigationBar: QClientNavBar(
            destinations: items,
            selectedIndex: selected,
            onDestinationSelected: onSelect ?? (int _) {},
            onCreate: onCreate ?? () {},
            createSemanticLabel: 'New request',
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('five items: four labelled tabs and the centre +', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    for (final String label in <String>[
      'Home',
      'Requests',
      'QChat',
      'Others',
    ]) {
      expect(find.text(label), findsOneWidget);
    }
    expect(find.byKey(QClientNavBar.createKey), findsOneWidget);
    expect(find.byIcon(Icons.add), findsOneWidget);
    // Left to right: Home, Requests, +, QChat, Others.
    final List<double> xs = <double>[
      tester.getCenter(find.text('Home')).dx,
      tester.getCenter(find.text('Requests')).dx,
      tester.getCenter(find.byKey(QClientNavBar.createKey)).dx,
      tester.getCenter(find.text('QChat')).dx,
      tester.getCenter(find.text('Others')).dx,
    ];
    for (int i = 1; i < xs.length; i++) {
      expect(xs[i], greaterThan(xs[i - 1]));
    }
    // The unread badge sits on QChat.
    expect(
      find.descendant(of: find.byType(Badge), matching: find.text('2')),
      findsOneWidget,
    );
  });

  testWidgets('the + has no label, is announced, and starts a request', (
    WidgetTester tester,
  ) async {
    final SemanticsHandle handle = tester.ensureSemantics();
    int created = 0;
    await pump(tester, onCreate: () => created++);
    expect(
      find.descendant(
        of: find.byKey(QClientNavBar.createKey),
        matching: find.byType(Text),
      ),
      findsNothing,
    );
    expect(find.bySemanticsLabel('New request'), findsOneWidget);
    await tester.tap(find.byKey(QClientNavBar.createKey));
    expect(created, 1);
    handle.dispose();
  });

  testWidgets('the active indicator sits above the selected item only', (
    WidgetTester tester,
  ) async {
    for (final (int selected, String label) in <(int, String)>[
      (0, 'Home'),
      (1, 'Requests'),
      (2, 'QChat'),
      (3, 'Others'),
    ]) {
      await pump(tester, selected: selected);
      final Finder indicator = find.byKey(QClientNavBar.indicatorKey);
      expect(indicator, findsOneWidget, reason: label);
      final Rect line = tester.getRect(indicator);
      final Rect item = tester.getRect(find.text(label));
      expect(line.center.dx, closeTo(item.center.dx, 1), reason: label);
      expect(line.bottom, lessThanOrEqualTo(item.top), reason: label);
    }
  });

  testWidgets('no bump above the bar: only the + rises above the top edge', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    final Rect bar = tester.getRect(find.byType(QClientNavBar));
    final Rect background = tester.getRect(find.byKey(QClientNavBar.notchKey));
    final Rect button = tester.getRect(find.byKey(QClientNavBar.createKey));
    // The background starts at the bar's top; the notch is cut into it, not raised.
    expect(background.top, bar.top);
    final double edge = bar.top + QClientNavBar.createOverhang;
    // The button sticks up above the bar's top edge, and not by much.
    expect(button.top, closeTo(bar.top, 0.5));
    expect(edge - button.top, QClientNavBar.createOverhang);
    expect(QClientNavBar.createOverhang, lessThan(button.height / 2 + 1));
    // Nothing else is drawn above the edge: every label and icon is below it.
    for (final String label in <String>[
      'Home',
      'Requests',
      'QChat',
      'Others',
    ]) {
      expect(tester.getRect(find.text(label)).top, greaterThan(edge));
    }
    // Compact: the bar below the overhang is the old compact height.
    expect(bar.height - QClientNavBar.createOverhang, lessThanOrEqualTo(60));
  });

  testWidgets('the bar uses the concave notch shape around the +', (
    WidgetTester tester,
  ) async {
    await pump(tester);
    final CustomPaint paint = tester.widget<CustomPaint>(
      find.byKey(QClientNavBar.notchKey),
    );
    expect(paint.painter, isA<QClientNavNotchPainter>());
    final Size size = tester.getSize(find.byKey(QClientNavBar.notchKey));
    final Path path = QClientNavNotchPainter.pathFor(size);
    const double edge = QClientNavBar.createOverhang;
    final double cx = size.width / 2;
    // Just under the edge at the centre is outside the bar: the notch is cut down.
    expect(path.contains(Offset(cx, edge + 4)), isFalse);
    // Below the notch the bar is solid.
    expect(path.contains(Offset(cx, edge + 44)), isTrue);
    // Away from the notch the top edge is flat and filled just below it.
    expect(path.contains(Offset(20, edge + 2)), isTrue);
    // Nothing of the bar is above its top edge.
    expect(path.contains(Offset(cx, edge - 2)), isFalse);
    expect(path.contains(Offset(20, edge - 2)), isFalse);
    // The notch is wider than the button, leaving a gap.
    final Rect button = QClientNavNotchPainter.buttonRect(size);
    expect(path.contains(Offset(button.left - 3, edge + 2)), isFalse);
    expect(path.contains(Offset(button.right + 3, edge + 2)), isFalse);
  });

  testWidgets('the active line next to the notch sits on the flat top edge', (
    WidgetTester tester,
  ) async {
    for (final (int selected, String label) in <(int, String)>[
      (1, 'Requests'),
      (2, 'QChat'),
    ]) {
      await pump(tester, selected: selected);
      final Rect bar = tester.getRect(find.byType(QClientNavBar));
      final Rect line = tester.getRect(find.byKey(QClientNavBar.indicatorKey));
      final Size size = tester.getSize(find.byKey(QClientNavBar.notchKey));
      final Path path = QClientNavNotchPainter.pathFor(size);
      expect(
        line.top,
        closeTo(bar.top + QClientNavBar.createOverhang, 0.5),
        reason: label,
      );
      // The edge under the whole line is the flat edge, outside the notch.
      for (final double dx in <double>[line.left, line.center.dx, line.right]) {
        expect(
          path.contains(
            Offset(dx - bar.left, QClientNavBar.createOverhang + 1),
          ),
          isTrue,
          reason: label,
        );
      }
    }
  });

  testWidgets('selected and unselected items share the same navy', (
    WidgetTester tester,
  ) async {
    await pump(tester, selected: 0);
    final Text home = tester.widget<Text>(find.text('Home'));
    final Text others = tester.widget<Text>(find.text('Others'));
    expect(home.style?.color, AppPalette.navy);
    expect(others.style?.color, home.style?.color);
  });

  testWidgets('tapping a tab reports its index', (WidgetTester tester) async {
    final List<int> tapped = <int>[];
    await pump(tester, onSelect: tapped.add);
    await tester.tap(find.text('Others'));
    await tester.tap(find.text('QChat'));
    expect(tapped, <int>[3, 2]);
  });

  group('fade behind the bar', () {
    testWidgets(
      'starts at the bar top edge, behind the bottom of the +, in the page colour',
      (WidgetTester tester) async {
        await pump(tester);
        final Finder fade = find.byKey(QClientNavBar.fadeKey);
        expect(fade, findsOneWidget);
        final Rect fadeRect = tester.getRect(fade);
        final Rect button = tester.getRect(find.byKey(QClientNavBar.createKey));
        expect(
          fadeRect.top,
          closeTo(button.top + QClientNavBar.createOverhang, 0.01),
        );
        final DecoratedBox box = tester.widget<DecoratedBox>(fade);
        final LinearGradient g =
            (box.decoration as BoxDecoration).gradient! as LinearGradient;
        expect(g.colors.first.a, 0);
        expect(g.colors.last.withValues(alpha: 1), AppPalette.white);
        expect(g.colors.last.a, greaterThanOrEqualTo(0.9));
        expect(
          find.ancestor(of: fade, matching: find.byType(IgnorePointer)),
          findsWidgets,
        );
      },
    );

    testWidgets('does not block taps on content behind it', (
      WidgetTester tester,
    ) async {
      int taps = 0;
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          home: Scaffold(
            extendBody: true,
            body: Align(
              alignment: Alignment.bottomCenter,
              child: Padding(
                padding: const EdgeInsets.only(bottom: 56),
                child: TextButton(
                  key: const Key('behind'),
                  onPressed: () => taps++,
                  child: const Text('Behind'),
                ),
              ),
            ),
            bottomNavigationBar: QClientNavBar(
              destinations: items,
              selectedIndex: 0,
              onDestinationSelected: (int _) {},
              onCreate: () {},
              createSemanticLabel: 'New request',
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      final Rect fadeRect = tester.getRect(find.byKey(QClientNavBar.fadeKey));
      final Rect behind = tester.getRect(find.byKey(const Key('behind')));
      expect(
        behind.overlaps(fadeRect),
        isTrue,
        reason: 'the button is behind the fade',
      );
      await tester.tap(find.byKey(const Key('behind')));
      expect(taps, 1);
    });
  });
}
