import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/theme/app_tokens.dart';

/// `WN-158` — tabs animated as though the user had drilled into them.
void main() {
  /// The router as written: these assertions are about the file as a whole rather than
  /// about one route, and a widget test cannot see which page type a route chose.
  final String router = File(
    'lib/core/navigation/app_router.dart',
  ).readAsStringSync();

  group('NAV1-T30 — motion matches the movement', () {
    test('no route falls back to the default push transition', () {
      // All 35 routes used `builder:`, so all 35 got the same platform push — including
      // the four tabs, which slid in from the right as though something got deeper.
      expect(
        router.contains('builder: (context, state) =>'),
        isFalse,
        reason:
            'a route left on `builder:` takes the default push transition, which is the '
            'defect this fixes — use QPage.lateral or QPage.hierarchical',
      );
    });

    test('the four tabs are lateral, and nothing else is', () {
      // Siblings have no direction between them; picking one invents a hierarchy the user
      // does not have. Four destinations, because Annex A-2's bar is binding at four.
      expect(
        RegExp('QPage.lateral').allMatches(router).length,
        4,
        reason: 'exactly the tab destinations move laterally',
      );
      expect(
        RegExp('QPage.hierarchical').allMatches(router).length,
        greaterThan(20),
        reason: 'everything else is a drill-down or a step in a flow',
      );
    });

    test('drilling down is pushed, so it can be swiped back', () {
      // **The gesture is a property of the route, not of the animation** (`WN-159`). A
      // `CustomTransitionPage` has no back-swipe however it is animated, and `go` leaves
      // nothing beneath to swipe back to. Both halves are needed, so both are asserted.
      final String transitions = File(
        'lib/core/navigation/page_transitions.dart',
      ).readAsStringSync();
      expect(
        transitions.contains('CupertinoPage'),
        isTrue,
        reason: 'the swipe-back comes from the page type',
      );

      // Settings and its four sub-pages are the drill-downs: screens with a Back control,
      // which `WN-132` had to add because there was no way out at all.
      expect(
        RegExp(r'context\.push\(AppRoutes\.settings').allMatches(router).length,
        4,
        reason: 'the four settings sub-pages are pushed from Settings',
      );
      final String home = File(
        'lib/features/home/presentation/screens/home_route.dart',
      ).readAsStringSync();
      expect(home.contains('context.push(AppRoutes.settings)'), isTrue);
    });

    test('the Back control and the gesture agree', () {
      // A control that navigates sideways while the gesture pops would leave two different
      // ideas of "back" in one screen. `_leave` pops when there is something to pop and
      // falls back to a stated route when the screen was reached cold — by a deep link or
      // a notification tap — so the control is never dead (SF-26).
      expect(
        router.contains('void _leave(BuildContext context, String fallback)'),
        isTrue,
      );
      expect(router.contains('context.canPop()'), isTrue);
      expect(
        RegExp(r'onBack: \(\) => _leave\(context').allMatches(router).length,
        5,
        reason: 'Settings and its four sub-pages',
      );
    });

    test('durations come from FND-1, not from this file', () {
      // DES-29 caps a transition at 300ms and the tokens already encode it. A transition
      // with its own number drifts from every other animation in the app.
      final String transitions = File(
        'lib/core/navigation/page_transitions.dart',
      ).readAsStringSync();

      expect(transitions.contains('AppMotion.fast'), isTrue);
      expect(transitions.contains('AppMotion.standard'), isTrue);
      expect(
        RegExp(r'Duration\(milliseconds:').hasMatch(transitions),
        isFalse,
        reason: 'a hardcoded duration is a second opinion about DES-29',
      );
      expect(AppMotion.slow.inMilliseconds, lessThanOrEqualTo(300));
    });

    test('Reduce Motion is honoured through the policy, not ad hoc', () {
      // SF-31: non-essential transitions are disabled or replaced with fades. The policy
      // already encodes that; a transition reading MediaQuery itself would be a second
      // implementation of the same rule.
      final String transitions = File(
        'lib/core/navigation/page_transitions.dart',
      ).readAsStringSync();

      expect(transitions.contains('MotionPolicy'), isTrue);
      expect(
        transitions.contains('MediaQuery.disableAnimationsOf'),
        isFalse,
        reason: 'MotionPolicy is the one place that reads the OS setting',
      );
    });
  });
}
