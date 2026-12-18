import 'dart:ui' show ImageFilter;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The client bottom bar as a floating pill: a frosted capsule with Home, Requests,
/// QChat and Others, and a frosted + circle to its right.
void main() {
  const Color brandBlue = Color(0xFF1E5BD8);
  const Color lightGrey = Color(0xFFF1F3F7);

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
    bool createIsClose = false,
    double bottomInset = 0,
  }) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        home: Builder(
          builder: (BuildContext context) => MediaQuery(
            data: MediaQuery.of(
              context,
            ).copyWith(padding: EdgeInsets.only(bottom: bottomInset)),
            child: Scaffold(
              bottomNavigationBar: QClientNavBar(
                destinations: items,
                selectedIndex: selected,
                onDestinationSelected: onSelect ?? (int _) {},
                onCreate: onCreate ?? () {},
                createSemanticLabel: createIsClose ? 'Close' : 'New request',
                createIsClose: createIsClose,
              ),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  Rect capsule(WidgetTester tester) =>
      tester.getRect(find.byKey(QClientNavBar.capsuleKey));
  Rect create(WidgetTester tester) =>
      tester.getRect(find.byKey(QClientNavBar.createKey));

  testWidgets('a capsule of four tabs, and the + circle to its right', (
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
    // Left to right: Home, Requests, QChat, Others, then +.
    final List<double> xs = <double>[
      tester.getCenter(find.text('Home')).dx,
      tester.getCenter(find.text('Requests')).dx,
      tester.getCenter(find.text('QChat')).dx,
      tester.getCenter(find.text('Others')).dx,
      create(tester).center.dx,
    ];
    for (int i = 1; i < xs.length; i++) {
      expect(xs[i], greaterThan(xs[i - 1]));
    }
    expect(create(tester).left, greaterThan(capsule(tester).right));
    // The unread badge sits on QChat.
    expect(
      find.descendant(of: find.byType(Badge), matching: find.text('2')),
      findsOneWidget,
    );
  });

  testWidgets('floating: side margins, above the safe area', (
    WidgetTester tester,
  ) async {
    await pump(tester, bottomInset: 34);
    final double width = tester.view.physicalSize.width;
    final double height =
        tester.view.physicalSize.height / tester.view.devicePixelRatio;
    final Rect bar = tester.getRect(find.byType(QClientNavBar));
    expect(capsule(tester).left - bar.left, QClientNavBar.sideMargin);
    expect(bar.right - create(tester).right, QClientNavBar.sideMargin);
    expect(width, greaterThan(0));
    // The capsule floats above the safe-area inset.
    expect(
      height - capsule(tester).bottom,
      closeTo(34 + QClientNavBar.floatGap, 0.01),
    );
    expect(
      height - create(tester).bottom,
      closeTo(34 + QClientNavBar.floatGap, 0.01),
    );
  });

  testWidgets('geometry: + diameter equals the capsule height, pill inset ~4', (
    WidgetTester tester,
  ) async {
    await pump(tester, selected: 1);
    final Rect c = capsule(tester);
    final Rect b = create(tester);
    expect(b.width, closeTo(c.height, 0.01));
    expect(b.height, closeTo(c.height, 0.01));
    expect(c.height, QClientNavBar.capsuleHeight);
    final Rect pill = tester.getRect(find.byKey(QClientNavBar.indicatorKey));
    expect(pill.top - c.top, closeTo(4, 0.5));
    expect(c.bottom - pill.bottom, closeTo(4, 0.5));
    expect(QClientNavBar.indicatorInset, 4);
    // The first tab's pill is ~4 from the capsule's left edge too.
    await pump(tester, selected: 0);
    final Rect first = tester.getRect(find.byKey(QClientNavBar.indicatorKey));
    expect(first.left - capsule(tester).left, closeTo(4, 0.5));
    await pump(tester, selected: 3);
    final Rect last = tester.getRect(find.byKey(QClientNavBar.indicatorKey));
    expect(capsule(tester).right - last.right, closeTo(4, 0.5));
  });

  testWidgets(
    'the active pill is light grey; active tab brand blue, others dark grey',
    (WidgetTester tester) async {
      await pump(tester, selected: 2);
      final DecoratedBox box = tester.widget<DecoratedBox>(
        find.descendant(
          of: find.byKey(QClientNavBar.indicatorKey),
          matching: find.byType(DecoratedBox),
        ),
      );
      final Color pillColour = (box.decoration as BoxDecoration).color!;
      expect(pillColour.withValues(alpha: 1), lightGrey);
      expect(pillColour.a, inInclusiveRange(0.6, 0.7));
      final Rect pill = tester.getRect(find.byKey(QClientNavBar.indicatorKey));
      expect(pill.contains(tester.getCenter(find.text('QChat'))), isTrue);

      expect(tester.widget<Text>(find.text('QChat')).style?.color, brandBlue);
      expect(
        tester.widget<Icon>(find.byIcon(Icons.chat_bubble_outline)).color,
        brandBlue,
      );
      for (final String label in <String>['Home', 'Requests', 'Others']) {
        expect(
          tester.widget<Text>(find.text(label)).style?.color,
          AppPalette.darkGray,
          reason: label,
        );
      }
      expect(
        tester.widget<Icon>(find.byIcon(Icons.home_outlined)).color,
        AppPalette.darkGray,
      );
    },
  );

  testWidgets('the pill slides to the newly selected tab', (
    WidgetTester tester,
  ) async {
    await pump(tester, selected: 0);
    final double start = tester
        .getRect(find.byKey(QClientNavBar.indicatorKey))
        .left;
    // Change the selection without settling, to catch the pill mid-slide.
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        home: Scaffold(
          bottomNavigationBar: QClientNavBar(
            destinations: items,
            selectedIndex: 3,
            onDestinationSelected: (int _) {},
            onCreate: () {},
            createSemanticLabel: 'New request',
          ),
        ),
      ),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 60));
    await tester.pumpAndSettle();
    final double end = tester
        .getRect(find.byKey(QClientNavBar.indicatorKey))
        .left;
    // It is an AnimatedPositioned, so the move between tabs is animated.
    expect(
      tester.widget(find.byKey(QClientNavBar.indicatorKey)),
      isA<AnimatedPositioned>(),
    );
    expect(end, greaterThan(start));
    expect(
      tester.getRect(find.byKey(QClientNavBar.indicatorKey)).center.dx,
      closeTo(tester.getCenter(find.text('Others')).dx, 1),
    );
  });

  testWidgets('no pill when no tab is selected', (WidgetTester tester) async {
    await pump(tester, selected: -1);
    expect(find.byKey(QClientNavBar.indicatorKey), findsNothing);
  });

  testWidgets(
    'VD-44: frosted glass: blur, a subtle blue capsule tint and blue rim, no fade',
    (WidgetTester tester) async {
      await pump(tester);
      final List<BackdropFilter> blurs = tester
          .widgetList<BackdropFilter>(
            find.descendant(
              of: find.byType(QClientNavBar),
              matching: find.byType(BackdropFilter),
            ),
          )
          .toList();
      // One for the capsule, one for the + circle.
      expect(blurs, hasLength(2));
      for (final BackdropFilter b in blurs) {
        expect(b.filter, isA<ImageFilter>());
      }
      expect(QClientNavBar.blurSigma, inInclusiveRange(20, 30));
      final List<BoxDecoration> fills = <BoxDecoration>[
        for (final DecoratedBox d in tester.widgetList<DecoratedBox>(
          find.descendant(
            of: find.byKey(QClientNavBar.capsuleKey),
            matching: find.byType(DecoratedBox),
          ),
        ))
          if (d.decoration is BoxDecoration &&
              (d.decoration as BoxDecoration).color != null &&
              (d.decoration as BoxDecoration).border != null)
            d.decoration as BoxDecoration,
      ];
      final Color fillColour = fills.last.color!;
      expect(fillColour.withValues(alpha: 1), brandBlue);
      expect(fillColour.a, closeTo(QClientNavBar.capsuleTint, 0.01));
      expect(fillColour.a, inInclusiveRange(0.1, 0.3));
      final BorderSide side = fills.last.border!.top;
      expect(side.color.withValues(alpha: 1), brandBlue);
      expect(side.color.a, closeTo(QClientNavBar.capsuleBorder, 0.01));
      expect(find.byKey(const Key('client-nav-fade')), findsNothing);
      expect(find.byKey(const Key('client-nav-notch')), findsNothing);
    },
  );

  testWidgets(
    'the + is a white icon on the darker frosted circle, has no label, is announced',
    (WidgetTester tester) async {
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
      expect(tester.widget<Icon>(find.byIcon(Icons.add)).color, AppPalette.white);
      // VD-44: the + circle keeps its blur, with a darker translucent brand blue.
      final BoxDecoration createFill = tester
          .widgetList<DecoratedBox>(
            find.ancestor(
              of: find.byKey(QClientNavBar.createKey),
              matching: find.byType(DecoratedBox),
            ),
          )
          .map((DecoratedBox d) => d.decoration)
          .whereType<BoxDecoration>()
          .lastWhere(
            (BoxDecoration d) => d.color != null && d.border != null,
          );
      expect(createFill.color!.withValues(alpha: 1), brandBlue);
      expect(createFill.color!.a, closeTo(QClientNavBar.createTint, 0.01));
      expect(createFill.color!.a, lessThan(1));
      expect(createFill.color!.a, greaterThan(QClientNavBar.capsuleTint));
      expect(
        find.ancestor(
          of: find.byKey(QClientNavBar.createKey),
          matching: find.byType(BackdropFilter),
        ),
        findsOneWidget,
      );
      await tester.tap(find.byKey(QClientNavBar.createKey));
      expect(created, 1);
      handle.dispose();
    },
  );

  testWidgets('the + turns into an X while the fan is open, and closes it', (
    WidgetTester tester,
  ) async {
    int taps = 0;
    await pump(tester, createIsClose: true, onCreate: () => taps++);
    expect(find.byIcon(Icons.close), findsOneWidget);
    expect(find.byIcon(Icons.add), findsNothing);
    expect(tester.widget<Icon>(find.byIcon(Icons.close)).color, AppPalette.white);
    await tester.tap(find.byKey(QClientNavBar.createKey));
    expect(taps, 1);
  });

  testWidgets('tapping a tab reports its index', (WidgetTester tester) async {
    final List<int> tapped = <int>[];
    await pump(tester, onSelect: tapped.add);
    await tester.tap(find.text('Others'));
    await tester.tap(find.text('QChat'));
    expect(tapped, <int>[3, 2]);
  });

  testWidgets('taps beside the capsule reach the page behind', (
    WidgetTester tester,
  ) async {
    int taps = 0;
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        home: Scaffold(
          extendBody: true,
          body: Align(
            alignment: Alignment.bottomLeft,
            child: Padding(
              padding: const EdgeInsets.only(bottom: 30),
              child: GestureDetector(
                key: const Key('behind'),
                behavior: HitTestBehavior.opaque,
                onTap: () => taps++,
                child: const SizedBox(width: 12, height: 20),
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
    final Rect behind = tester.getRect(find.byKey(const Key('behind')));
    // In the side margin, beside the capsule.
    expect(behind.right, lessThan(capsule(tester).left));
    expect(behind.overlaps(tester.getRect(find.byType(QClientNavBar))), isTrue);
    await tester.tap(find.byKey(const Key('behind')));
    expect(taps, 1);
  });
}
