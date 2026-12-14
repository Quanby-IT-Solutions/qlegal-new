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
}
