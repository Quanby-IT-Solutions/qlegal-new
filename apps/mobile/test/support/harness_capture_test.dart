import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import 'harness.dart';

/// What an evidence screenshot is, asserted rather than trusted (Miguel, 2026-09-16).
///
/// Both properties here were wrong in packs that had already been reviewed, and neither
/// failure is visible from inside a test — they are only visible in the PNG, which is why
/// they survived. The captures themselves cannot assert their own size, so the harness
/// does it here, once.
void main() {
  /// A page taller than the screen, so a capture that took the content extent instead of
  /// the viewport would be caught.
  Widget tallPage() => Scaffold(
    body: ListView(
      children: <Widget>[
        for (int i = 0; i < 40; i++)
          ListTile(title: Text('Row $i')),
      ],
    ),
  );

  testWidgets('the capture boundary is the viewport, not the scroll extent', (
    WidgetTester tester,
  ) async {
    await pumpComponent(tester, tallPage(), chrome: PumpChrome.page);

    expect(
      tester.getSize(find.byKey(kViewportBoundaryKey)),
      kSmallestSupportedScreen,
      reason:
          'the harness used to wrap the widget under test in a boundary that sits inside '
          'its SingleChildScrollView, where height is unbounded — which rendered Settings '
          'as one strip 4,586 pixels tall, a view no user has',
    );
  });

  group('the tabbed shell', () {
    testWidgets('a tabbed route is captured with its navigation bar', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        tallPage(),
        chrome: PumpChrome.page,
        shellLocation: AppRoutes.notifications,
      );

      expect(find.byType(QNavBar), findsOneWidget);
      expect(
        tester.getSize(find.byKey(kViewportBoundaryKey)),
        kSmallestSupportedScreen,
        reason: 'the bar goes inside the phone screen, not below it',
      );
    });

    testWidgets('a pushed route has no bar, because the app gives it none', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        tallPage(),
        chrome: PumpChrome.page,
        shellLocation: AppRoutes.settings,
      );

      expect(
        find.byType(QNavBar),
        findsNothing,
        reason:
            'QAppShell renders no bar for a route that is not a NavDestination, so a '
            'capture of Settings is accurate without one',
      );
    });

    testWidgets('and none at all when the shell is not asked for', (
      WidgetTester tester,
    ) async {
      await pumpComponent(tester, tallPage(), chrome: PumpChrome.page);

      expect(find.byType(QNavBar), findsNothing);
    });
  });
}
