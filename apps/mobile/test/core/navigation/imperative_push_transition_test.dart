import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/core/theme/app_theme.dart';

/// A screen pushed with `Navigator.push` arrives like every routed screen does.
///
/// Reported against the tabs: a card's screen "transitions to the next screen its not
/// smooth it just like the content is being delayed", where what was wanted was "the same
/// swipe effect to the right".
///
/// The cause was the route type. `QPage.hierarchical` — every screen the router pushes —
/// is a `CupertinoPage`, which slides in from the right with parallax and carries the
/// back-swipe. The thirty-odd screens pushed imperatively were `MaterialPageRoute`s, and
/// with no `pageTransitionsTheme` set that is Flutter's `ZoomPageTransitionsBuilder` on
/// Android: a fade-and-scale, which reads as content settling late rather than arriving.
void main() {
  testWidgets('it slides, and so brings the back-swipe with it', (
    WidgetTester tester,
  ) async {
    final PageRoute<void> route = QPage.imperative<void>(
      builder: (BuildContext _) => const Text('pushed'),
    );

    expect(
      route,
      isA<CupertinoPageRoute<void>>(),
      reason:
          'the transition and the gesture are both properties of the route type, so the '
          'imperative push has to be the same type the router uses',
    );
  });

  testWidgets('a modal still arrives as a modal', (WidgetTester tester) async {
    // Two callers ask for `fullscreenDialog`; a Cupertino route animates those from the
    // bottom, which is the direction they are dismissed towards.
    final PageRoute<void> route = QPage.imperative<void>(
      fullscreenDialog: true,
      builder: (BuildContext _) => const Text('pushed'),
    );

    expect(route.fullscreenDialog, isTrue);
  });

  testWidgets('and it really is on screen, sliding, when pushed', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (BuildContext context) => Scaffold(
            body: TextButton(
              onPressed: () => Navigator.of(context).push<void>(
                QPage.imperative<void>(
                  builder: (BuildContext _) => const Text('pushed'),
                ),
              ),
              child: const Text('open'),
            ),
          ),
        ),
      ),
    );

    await tester.tap(find.text('open'));
    // Mid-transition: the Cupertino transition is what moves it, so the arriving screen
    // is already built and on its way rather than appearing at the end.
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 120));
    expect(find.byType(CupertinoPageTransition), findsOneWidget);
    expect(find.text('pushed'), findsOneWidget);

    await tester.pumpAndSettle();
    expect(find.text('pushed'), findsOneWidget);
  });

  testWidgets('the arriving screen hides the one underneath', (
    WidgetTester tester,
  ) async {
    // `WN-103`, reached a second time by a different route. Screens here are transparent
    // `Material`s, so a pushed one without a surface of its own shows the screen below
    // straight through — the Requests list's filter chips, its rows and the navigation
    // bar were all legible through a document preview, which reads as the arriving
    // screen lagging rather than as two screens genuinely on top of each other.
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        home: Builder(
          builder: (BuildContext context) => Scaffold(
            body: Column(
              children: <Widget>[
                const Text('underneath'),
                TextButton(
                  onPressed: () => Navigator.of(context).push<void>(
                    QPage.imperative<void>(
                      // A transparent screen, as every screen in this app is.
                      builder: (BuildContext _) => const Material(
                        type: MaterialType.transparency,
                        child: Text('pushed'),
                      ),
                    ),
                  ),
                  child: const Text('open'),
                ),
              ],
            ),
          ),
        ),
      ),
    );

    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();

    final ColoredBox surface = tester.widget<ColoredBox>(
      find
          .ancestor(of: find.text('pushed'), matching: find.byType(ColoredBox))
          .first,
    );
    expect(
      surface.color.a,
      1.0,
      reason: 'a route pushed over another must hide it, not tint it',
    );
  });
}
