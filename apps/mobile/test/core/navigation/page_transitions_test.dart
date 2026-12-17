import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/navigation/page_transitions.dart';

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
            'defect this fixes — use QPage.branch or QPage.hierarchical',
      );
    });

    test('the tab branches carry no route transition, and nothing else does', () {
      // Siblings have no direction between them; picking one invents a hierarchy the user
      // does not have. Four destinations, because Annex A-2's bar is binding at four.
      expect(
        RegExp('QPage.branch').allMatches(router).length,
        6,
        reason:
            'the tabs are StatefulShellRoute branches — QBranchSlider animates '
            'them, so the routes themselves must add nothing',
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

      // Settings and its sub-pages are the drill-downs: screens with a Back control,
      // which `WN-132` had to add because there was no way out at all. Five of them
      // (appearance, language, notifications, privacy, legal), plus the two places a
      // single legal document is opened from — the list, and the list shown again when a
      // link named a document that does not exist (FR-SET-05).
      expect(
        RegExp(r'context\.push\(AppRoutes\.settings').allMatches(router).length,
        // Six since `WN-290` took "Privacy and my data" out of Settings; seven since
        // SET-2 added the profile, pushed from the account card at the top of it.
        7,
        reason: 'the settings sub-pages are pushed from Settings',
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
        // Seven since `WN-290`: the privacy screen was one of them. Eight since SET-2:
        // the profile comes back to Settings. Nine once Settings itself joined them —
        // every door into it is a `push` (Home's header, the documents list, the
        // notification centre, Help, the ENP tabs), and its `go(home)` dropped a user
        // who opened it from Help onto Home while the swipe popped back to Help.
        //
        // Twelve once the quote, the offers pool and the notarized-document landing
        // joined: `go` there abandoned the push of the row that opened them, and an
        // abandoned push leaves that row held — dimmed and unpressable — because the tap
        // guard releases on the action's future.
        11,
        reason:
            'Settings and its five sub-pages, one legal document, plus DOC-1\'s '
            'add-document screen — every route the user is pushed into and comes back '
            'from. An exact count rather than "at least", so a route added with a bare '
            'context.go is noticed here instead of on a device (`WN-170`).',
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

  /// `WN-161` — the tabs were rebuilt on every switch, so the content arrived late.
  ///
  /// Measured rather than asserted from the source: where a branch sits partway through,
  /// and whether the one left behind is still alive, are questions only a pumped frame can
  /// answer.
  group('the branch slider', () {
    Future<void> pumpAt(WidgetTester tester, int index) async {
      await tester.pumpWidget(
        MaterialApp(
          home: QBranchSlider(
            currentIndex: index,
            children: const <Widget>[
              Text('home'),
              Text('documents'),
              Text('notifications'),
              Text('help'),
            ],
          ),
        ),
      );
    }

    testWidgets('every branch stays mounted, including the ones behind', (
      WidgetTester tester,
    ) async {
      await pumpAt(tester, 0);
      for (final String tab in <String>[
        'home',
        'documents',
        'notifications',
        'help',
      ]) {
        expect(
          find.text(tab),
          findsOneWidget,
          reason:
              'a branch that is not in front must still exist — that is the whole '
              'point of keeping them alive, and it is what stops the content '
              'arriving after the transition',
        );
      }
    });

    testWidgets('moving along the bar carries the screen leftwards', (
      WidgetTester tester,
    ) async {
      await pumpAt(tester, 0);
      final double before = tester.getTopLeft(find.text('documents')).dx;
      await pumpAt(tester, 1);
      await tester.pumpAndSettle();
      final double after = tester.getTopLeft(find.text('documents')).dx;
      expect(
        before,
        greaterThan(100),
        reason:
            'Documents waits off-screen to the right while Home is in front',
      );
      expect(
        after,
        moreOrLessEquals(0, epsilon: 0.5),
        reason: 'and lands centred once selected',
      );
    });

    testWidgets('moving back carries it the other way', (
      WidgetTester tester,
    ) async {
      await pumpAt(tester, 3);
      await tester.pumpAndSettle();
      final double parked = tester.getTopLeft(find.text('home')).dx;
      expect(
        parked,
        lessThan(-100),
        reason:
            'with Help in front, Home waits off-screen to the LEFT — so selecting '
            'it slides in from the left. A single fixed direction would park it on '
            'the right and say "forward" when the user went back.',
      );
    });

    testWidgets('a branch that is not in front is frozen and silent', (
      WidgetTester tester,
    ) async {
      await pumpAt(tester, 0);
      final TickerMode hidden = tester.widget<TickerMode>(
        find
            .ancestor(of: find.text('help'), matching: find.byType(TickerMode))
            .first,
      );
      expect(
        hidden.enabled,
        isFalse,
        reason:
            'otherwise the dashboard mascots animate for ever on three tabs '
            'nobody is looking at, which is what keeping them alive would cost',
      );
      final ExcludeSemantics excluded = tester.widget<ExcludeSemantics>(
        find
            .ancestor(
              of: find.text('help'),
              matching: find.byType(ExcludeSemantics),
            )
            .first,
      );
      expect(
        excluded.excluding,
        isTrue,
        reason: 'a screen reader must not find four screens at once (SF-06)',
      );
    });

    testWidgets(
      'More, the last tab, comes in from the right and leaves back to the right',
      (WidgetTester tester) async {
        const List<Widget> branches = <Widget>[
          Text('home'),
          Text('requests'),
          Text('notifications'),
          Text('help'),
          Text('more'),
          Text('qchat'),
        ];
        Future<void> at(int index) => tester.pumpWidget(
          MaterialApp(
            home: QBranchSlider(currentIndex: index, children: branches),
          ),
        );
        double x(String tab) => tester.getTopLeft(find.text(tab)).dx;

        // QChat (3rd tab) in front: More waits to the right.
        await at(5);
        await tester.pumpAndSettle();
        expect(x('more'), greaterThan(100));
        expect(x('requests'), lessThan(-100));
        expect(x('home'), lessThan(-100));

        // Home and Requests in front: More is to the right too.
        for (final int from in <int>[0, 1]) {
          await at(from);
          await tester.pumpAndSettle();
          expect(x('more'), greaterThan(100));
          expect(x('qchat'), greaterThan(100));
        }

        // More in front: every earlier tab waits to the left.
        await at(4);
        await tester.pumpAndSettle();
        expect(x('more'), moreOrLessEquals(0, epsilon: 0.5));
        for (final String tab in <String>['home', 'requests', 'qchat']) {
          expect(x(tab), lessThan(-100), reason: '$tab is left of More');
        }
        // Notifications and Help are opened from More and sit with it.
        expect(x('notifications'), moreOrLessEquals(0, epsilon: 0.5));
        expect(x('help'), moreOrLessEquals(0, epsilon: 0.5));
      },
    );
  });
}
