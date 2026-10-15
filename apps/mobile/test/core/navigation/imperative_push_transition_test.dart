import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/navigation/page_transitions.dart';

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
}
