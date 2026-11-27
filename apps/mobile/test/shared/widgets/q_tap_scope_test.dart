import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/core/shell/q_loading_view.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

/// One action at a time per screen, across **different** controls.
///
/// Reported from a device: "i can open everything when i spam click 3 buttons".
/// `QSingleTap` refuses a repeated tap on the control it wraps, and three buttons are
/// three of those — so one tap each satisfied every guard and ran all three actions.
void main() {
  /// Three primary buttons, optionally sharing a screen gate.
  Future<List<String>> tapAllThree(
    WidgetTester tester, {
    required bool withScope,
    required Completer<void> gate,
    List<String>? ran,
  }) async {
    final List<String> order = ran ?? <String>[];
    QAction act(String name) => () async {
      order.add(name);
      await gate.future;
    };

    final Widget column = Column(
      children: <Widget>[
        QButton.primary(label: 'One', onPressed: act('one')),
        QButton.primary(label: 'Two', onPressed: act('two')),
        QButton.primary(label: 'Three', onPressed: act('three')),
      ],
    );

    await pumpComponent(
      tester,
      withScope ? QTapScopeHost(child: column) : column,
      chrome: PumpChrome.bare,
    );

    await tester.tap(find.text('One'));
    await tester.tap(find.text('Two'));
    await tester.tap(find.text('Three'));
    await tester.pump();
    return order;
  }

  testWidgets('without a screen gate, every control runs its own action', (
    WidgetTester tester,
  ) async {
    final Completer<void> gate = Completer<void>();
    final List<String> ran = await tapAllThree(
      tester,
      withScope: false,
      gate: gate,
    );

    // The defect, stated: this is what a component outside a route still does, and what
    // every screen did before the gate was installed by `QPage`.
    expect(ran, <String>['one', 'two', 'three']);
    gate.complete();
    await tester.pump();
  });

  testWidgets('with the screen gate, the first tap wins and the rest are '
      'refused', (WidgetTester tester) async {
    final Completer<void> gate = Completer<void>();
    final List<String> ran = await tapAllThree(
      tester,
      withScope: true,
      gate: gate,
    );

    expect(
      ran,
      <String>['one'],
      reason: 'three taps across three buttons must open one screen, not three',
    );
    gate.complete();
    await tester.pump();
  });

  testWidgets('and the screen is usable again once the action finishes', (
    WidgetTester tester,
  ) async {
    final Completer<void> first = Completer<void>();
    final List<String> ran = await tapAllThree(
      tester,
      withScope: true,
      gate: first,
    );
    expect(ran, <String>['one']);

    // The action ends — a fetch returns, or the pushed screen is popped — and the screen
    // takes taps again. A gate that did not release would be a dead screen.
    first.complete();
    await tester.pump();

    await tester.tap(find.text('Two'));
    await tester.pump();
    expect(ran, <String>['one', 'two']);
  });

  testWidgets('an action that fails releases the gate', (
    WidgetTester tester,
  ) async {
    // The shape every screen here actually has: the action catches its own failure and
    // turns it into something the user can read, so the future completes. `QSingleTap`
    // releases on `whenComplete`, so the failure path and the success path are the same
    // one as far as the gate is concerned — what matters is that a refused request does
    // not cost the user the screen, because the retry is their tap.
    final List<String> ran = <String>[];
    QAction failing(String name) => () async {
      ran.add(name);
      try {
        throw StateError(name);
      } on StateError {
        // Reported by the screen in the real thing; swallowed here.
      }
    };

    await pumpComponent(
      tester,
      QTapScopeHost(
        child: Column(
          children: <Widget>[
            QButton.primary(label: 'One', onPressed: failing('one')),
            QButton.primary(label: 'Two', onPressed: failing('two')),
          ],
        ),
      ),
      chrome: PumpChrome.bare,
    );

    await tester.tap(find.text('One'));
    await tester.pump();
    await tester.tap(find.text('Two'));
    await tester.pump();

    expect(ran, <String>[
      'one',
      'two',
    ], reason: 'a gate held by a failed action would be a dead screen');
  });

  testWidgets('a synchronous control never makes anything wait', (
    WidgetTester tester,
  ) async {
    // Checkboxes, filter chips, step-to-step `setState`: finished when they return, so
    // they neither wait nor hold the screen. Three taps on three of them are three
    // answers the user meant to give.
    final List<String> ran = <String>[];
    await pumpComponent(
      tester,
      QTapScopeHost(
        child: Column(
          children: <Widget>[
            QButton.primary(label: 'One', onPressed: () => ran.add('one')),
            QButton.primary(label: 'Two', onPressed: () => ran.add('two')),
            QButton.primary(label: 'Three', onPressed: () => ran.add('three')),
          ],
        ),
      ),
      chrome: PumpChrome.bare,
    );

    await tester.tap(find.text('One'));
    await tester.tap(find.text('Two'));
    await tester.tap(find.text('Three'));
    await tester.pump();
    expect(ran, <String>['one', 'two', 'three']);
  });

  /// **Installed by the router, not by each screen.** The gate only works if every route
  /// carries one, and a screen that has to remember to wrap itself is a screen that will
  /// not — the same reasoning `QAppShell` is applied from the registry rather than opted
  /// into. So this asserts `QPage` itself, which is what every route in `app_router` is
  /// built with.
  group('every route carries a gate', () {
    Future<void> pumpRoute(
      WidgetTester tester, {
      required bool hierarchical,
    }) async {
      final GoRouter router = GoRouter(
        routes: <RouteBase>[
          GoRoute(
            path: '/',
            pageBuilder: (BuildContext context, GoRouterState state) =>
                hierarchical
                ? QPage.hierarchical(
                    context,
                    state,
                    child: const Text('screen'),
                  )
                : QPage.branch(context, state, child: const Text('screen')),
          ),
        ],
      );
      addTearDown(router.dispose);

      await tester.pumpWidget(
        MaterialApp.router(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          routerConfig: router,
        ),
      );
      await tester.pumpAndSettle();
    }

    testWidgets('a tab (QPage.branch)', (WidgetTester tester) async {
      await pumpRoute(tester, hierarchical: false);
      expect(find.text('screen'), findsOneWidget);
      expect(
        find.byType(QTapScope),
        findsOneWidget,
        reason: 'My requests is a branch, and it is where this was reported',
      );
    });

    testWidgets('a pushed screen (QPage.hierarchical)', (
      WidgetTester tester,
    ) async {
      await pumpRoute(tester, hierarchical: true);
      expect(find.text('screen'), findsOneWidget);
      expect(find.byType(QTapScope), findsOneWidget);
    });

    testWidgets('a screen pushed with Navigator (QPage.imperative)', (
      WidgetTester tester,
    ) async {
      // The document preview, the certified-copy flow and the ENP screens are pushed
      // this way — under the `Navigator`, not under the pushing screen's host — so they
      // used to arrive with no gate of their own.
      await pumpRoute(tester, hierarchical: false);
      final BuildContext context = tester.element(find.text('screen'));
      unawaited(
        Navigator.of(context).push<void>(
          QPage.imperative<void>(
            builder: (BuildContext _) => const Text('pushed'),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('pushed'), findsOneWidget);
      // Its own, above its own content — the route beneath is offstage once this one
      // covers it, so the gate found here can only be the pushed screen's.
      expect(
        find.ancestor(
          of: find.text('pushed'),
          matching: find.byType(QTapScope),
        ),
        findsOneWidget,
        reason: 'a screen pushed with Navigator needs the gate too',
      );
    });
  });

  /// What the user gets back for a press.
  ///
  /// Reported after the gate landed: "i dont see any ui or something after i press". The
  /// gate refused the extra taps silently, which reads as the app ignoring you.
  ///
  /// **On the control, not over the screen.** A full-screen "Just a moment" was tried and
  /// withdrawn: it reads as a page load when the page is already there, and it turned a
  /// leaked `Future` into a frozen screen. A card dims; a button keeps its own loading
  /// state, which says more.
  group('the control that was pressed says it is working', () {
    testWidgets('a card dims while its tap is running, and comes back', (
      WidgetTester tester,
    ) async {
      final Completer<void> gate = Completer<void>();
      await pumpComponent(
        tester,
        QTapScopeHost(
          child: QCard(
            onTap: () => gate.future,
            semanticLabel: 'Deed of Sale',
            child: const Text('Deed of Sale'),
          ),
        ),
        chrome: PumpChrome.bare,
      );

      double opacity() => tester
          .widget<AnimatedOpacity>(
            find.ancestor(
              of: find.text('Deed of Sale'),
              matching: find.byType(AnimatedOpacity),
            ),
          )
          .opacity;

      expect(opacity(), AppOpacity.full);

      await tester.tap(find.text('Deed of Sale'));
      await tester.pump();
      expect(
        opacity(),
        AppOpacity.working,
        reason:
            'the row the finger was on is the honest place to say "working"',
      );

      gate.complete();
      await tester.pump();
      await tester.pump(AppMotion.fast);
      expect(opacity(), AppOpacity.full);
    });

    testWidgets('a synchronous tap never dims — there is nothing to wait for', (
      WidgetTester tester,
    ) async {
      int taps = 0;
      await pumpComponent(
        tester,
        QTapScopeHost(
          child: QCard(
            onTap: () => taps++,
            semanticLabel: 'Filter',
            child: const Text('Filter'),
          ),
        ),
        chrome: PumpChrome.bare,
      );

      await tester.tap(find.text('Filter'));
      await tester.pump();
      expect(taps, 1);
      expect(
        tester
            .widget<AnimatedOpacity>(
              find.ancestor(
                of: find.text('Filter'),
                matching: find.byType(AnimatedOpacity),
              ),
            )
            .opacity,
        AppOpacity.full,
        reason: 'a flash of dimming on an instant action is noise',
      );
    });

    testWidgets('no screen-wide overlay is drawn for a press', (
      WidgetTester tester,
    ) async {
      // The withdrawn design, asserted absent: `QLoadingView` is the *whole screen*
      // loading state and belongs to a screen that has nothing to show yet, not on top of
      // one that is already drawn (D-02 §2 — a second use of a component for a different
      // job is a defect).
      final Completer<void> gate = Completer<void>();
      await pumpComponent(
        tester,
        QTapScopeHost(
          child: QButton.primary(label: 'Open', onPressed: () => gate.future),
        ),
        chrome: PumpChrome.bare,
      );

      await tester.tap(find.text('Open'));
      await tester.pump();
      await tester.pump(AppMotion.slow);
      await tester.pump(AppMotion.slow);
      // The pill may well be up — that is the point of it. What must never come back is
      // the whole-screen loading state over a screen that is already drawn.
      expect(find.byType(QLoadingView), findsNothing);

      gate.complete();
      await tester.pump();
      await tester.pump(AppMotion.fast);
    });
  });

  /// The notice must never outlive the press that caused it.
  ///
  /// Reported after it shipped: "the just a moment were getting this ready for you was
  /// stocked loading on my screen". The cause is below — a navigation future that is
  /// never completed — and the fix is that the gate stops waiting.
  group('a never-answered action cannot strand the screen', () {
    testWidgets('go() leaves the push pending — the reason the window exists', (
      WidgetTester tester,
    ) async {
      String outcome = 'pending';
      final GoRouter router = GoRouter(
        initialLocation: '/a',
        routes: <RouteBase>[
          GoRoute(path: '/a', builder: (_, _) => const Text('A')),
          GoRoute(path: '/b', builder: (_, _) => const Text('B')),
        ],
      );
      addTearDown(router.dispose);
      await tester.pumpWidget(MaterialApp.router(routerConfig: router));
      await tester.pumpAndSettle();

      unawaited(router.push<void>('/b').then((_) => outcome = 'completed'));
      await tester.pumpAndSettle();
      router.go('/a');
      await tester.pumpAndSettle();
      await tester.pump(const Duration(seconds: 5));

      expect(
        outcome,
        'pending',
        reason:
            'the guard cannot rely on a navigation future completing, which is why the '
            'gate has a ceiling',
      );
    });

    testWidgets('slow work keeps the screen guarded — it does not give up', (
      WidgetTester tester,
    ) async {
      // The reported case, with the staging timing in it: the row's attachments read took
      // seconds, and a ceiling short enough to cover a leak gave up on it and let a
      // second document open. Two `document_preview` events, 2.5 seconds apart.
      final List<String> ran = <String>[];
      final Completer<void> slow = Completer<void>();
      await pumpComponent(
        tester,
        QTapScopeHost(
          child: Column(
            children: <Widget>[
              QButton.primary(
                label: 'One',
                onPressed: () {
                  ran.add('one');
                  return slow.future;
                },
              ),
              QButton.primary(
                label: 'Two',
                onPressed: () {
                  ran.add('two');
                  return slow.future;
                },
              ),
            ],
          ),
        ),
        chrome: PumpChrome.bare,
      );

      await tester.tap(find.text('One'));
      await tester.pump();

      // Five seconds of honest work later, the second control is still refused.
      await tester.pump(const Duration(seconds: 5));
      await tester.tap(find.text('Two'));
      await tester.pump();
      expect(
        ran,
        <String>['one'],
        reason:
            'work that is still running is not a reason to open a second screen',
      );

      slow.complete();
      await tester.pump();
    });

    testWidgets('navigating away clears the gate once the new route settles', (
      WidgetTester tester,
    ) async {
      // What makes the long ceiling safe: the common leak is a navigation future nobody
      // completes, and by the time the user has gone somewhere else the screen's wait is
      // no longer in their way. A screen returned to is therefore always clean.
      final List<String> ran = <String>[];
      final ChangeNotifier navigated = ChangeNotifier();
      addTearDown(navigated.dispose);

      await pumpComponent(
        tester,
        QTapScopeHost(
          navigationSignal: navigated,
          child: Column(
            children: <Widget>[
              QButton.primary(
                label: 'One',
                onPressed: () {
                  ran.add('one');
                  // Never answers — a push whose stack was replaced with `go`.
                  return Completer<void>().future;
                },
              ),
              QButton.primary(
                label: 'Two',
                onPressed: () {
                  ran.add('two');
                  return Completer<void>().future;
                },
              ),
            ],
          ),
        ),
        chrome: PumpChrome.bare,
      );

      await tester.tap(find.text('One'));
      await tester.pump();

      // The app navigates. The screen stays guarded while the new route animates in,
      // because that is exactly when the old one is still hit-testable.
      navigated.notifyListeners();
      await tester.pump();
      await tester.tap(find.text('Two'));
      await tester.pump();
      expect(
        ran,
        <String>['one'],
        reason: 'the screen being left is still tappable during the transition',
      );

      // Once it has settled, the stale wait is dropped.
      await tester.pump(QTapGate.settleWindow);
      await tester.tap(find.text('Two'));
      await tester.pump();
      expect(
        ran,
        <String>['one', 'two'],
        reason:
            'a screen come back to must never be holding an abandoned future',
      );

      // Neither action ever answers, so the backstop is still armed. Let it fire rather
      // than leave a timer behind for the teardown check to find.
      await tester.pump(QTapGate.safetyWindow);
    });

    testWidgets('and the control that started it is usable again too', (
      WidgetTester tester,
    ) async {
      // The same ceiling on the control's own hold: a button held by a `Future` that is
      // never completed would otherwise be dead for the life of the screen.
      int taps = 0;
      await pumpComponent(
        tester,
        QTapScopeHost(
          child: QButton.primary(
            label: 'One',
            onPressed: () {
              taps++;
              return Completer<void>().future;
            },
          ),
        ),
        chrome: PumpChrome.bare,
      );

      await tester.tap(find.text('One'));
      await tester.pump();
      await tester.tap(find.text('One'));
      await tester.pump();
      expect(taps, 1);

      await tester.pump(QTapGate.safetyWindow);
      await tester.tap(find.text('One'));
      await tester.pump();
      expect(taps, 2);

      // As with the test above: neither attempt ever answers, so let the backstop fire
      // rather than leave a timer for the teardown check to find.
      await tester.pump(QTapGate.safetyWindow);
    });

    testWidgets('leaving the screen mid-action leaves no timer behind', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(402, 900));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      await pumpComponent(
        tester,
        QTapScopeHost(
          child: QButton.primary(
            label: 'One',
            onPressed: () => Completer<void>().future,
          ),
        ),
        chrome: PumpChrome.bare,
      );
      await tester.tap(find.text('One'));
      await tester.pump();

      // The route is left while the action is still running. If the gate kept its timer,
      // this test would fail at teardown on a pending timer rather than on anything it
      // asserts — which is the whole assertion.
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump();
    });
  });

  /// What a **refused** press gets back.
  ///
  /// The gate turned extra presses away silently, which reads as the app ignoring you —
  /// the complaint that produced the withdrawn full-screen overlay. This is the same
  /// answer, scoped to the moment it belongs to: the press that was refused.
  group('a refused press is answered', () {
    Future<Completer<void>> pumpTwoControls(WidgetTester tester) async {
      await tester.binding.setSurfaceSize(const Size(402, 900));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      final Completer<void> gate = Completer<void>();
      await pumpComponent(
        tester,
        QTapScopeHost(
          child: Column(
            children: <Widget>[
              QButton.primary(label: 'One', onPressed: () => gate.future),
              QButton.primary(label: 'Two', onPressed: () => gate.future),
              QBackControl(label: 'Back', onPressed: () {}),
            ],
          ),
        ),
        chrome: PumpChrome.bare,
      );
      return gate;
    }

    testWidgets('a press that finishes quickly says nothing', (
      WidgetTester tester,
    ) async {
      // Most presses navigate or return inside the delay, and a pill that flashed on
      // every tap would be noise.
      final List<String> ran = <String>[];
      await tester.binding.setSurfaceSize(const Size(402, 900));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await pumpComponent(
        tester,
        QTapScopeHost(
          child: QButton.primary(
            label: 'Quick',
            onPressed: () async => ran.add('quick'),
          ),
        ),
        chrome: PumpChrome.bare,
      );

      await tester.tap(find.text('Quick'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 300));
      await tester.pump(AppMotion.fast);
      expect(ran, <String>['quick']);
      expect(
        find.text('Just a moment'),
        findsNothing,
        reason: 'an instant press needs no notice',
      );
    });

    testWidgets('a press that takes a moment is acknowledged, then released', (
      WidgetTester tester,
    ) async {
      // The expectation behind "i thought the message should show already": the first
      // press, on work that actually takes time.
      final Completer<void> slow = Completer<void>();
      await tester.binding.setSurfaceSize(const Size(402, 900));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await pumpComponent(
        tester,
        QTapScopeHost(
          child: QButton.primary(label: 'Open', onPressed: () => slow.future),
        ),
        chrome: PumpChrome.bare,
      );

      await tester.tap(find.text('Open'));
      await tester.pump();
      // Nothing yet — the work has not lasted long enough to be worth mentioning.
      expect(find.text('Just a moment'), findsNothing);

      await tester.pump(const Duration(milliseconds: 250));
      await tester.pump(AppMotion.fast);
      expect(
        find.text('Just a moment'),
        findsOneWidget,
        reason: 'the first press is acknowledged once the work lasts',
      );

      // And it lets go rather than sitting there for the length of the work.
      await tester.pump(const Duration(seconds: 6));
      await tester.pump(AppMotion.fast);
      await tester.pump(AppMotion.fast);
      expect(
        find.text('Just a moment'),
        findsNothing,
        reason: 'a notice with no ceiling is the frozen screen it replaced',
      );

      slow.complete();
      await tester.pump();
    });

    testWidgets('and it goes as soon as the work does', (
      WidgetTester tester,
    ) async {
      final Completer<void> slow = Completer<void>();
      await tester.binding.setSurfaceSize(const Size(402, 900));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await pumpComponent(
        tester,
        QTapScopeHost(
          child: QButton.primary(label: 'Open', onPressed: () => slow.future),
        ),
        chrome: PumpChrome.bare,
      );

      await tester.tap(find.text('Open'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 250));
      await tester.pump(AppMotion.fast);
      expect(find.text('Just a moment'), findsOneWidget);

      slow.complete();
      await tester.pump();
      await tester.pump(AppMotion.fast);
      await tester.pump(AppMotion.fast);
      expect(
        find.text('Just a moment'),
        findsNothing,
        reason: 'the notice belongs to the wait, not to the screen',
      );
    });

    testWidgets('a turned-away press is told why, then the notice expires', (
      WidgetTester tester,
    ) async {
      final Completer<void> gate = await pumpTwoControls(tester);

      await tester.tap(find.text('One'));
      await tester.pump();
      await tester.tap(find.text('Two'));
      await tester.pump();
      await tester.pump(AppMotion.fast);

      expect(
        find.text('Just a moment'),
        findsOneWidget,
        reason: 'the press did nothing, so the screen says why',
      );

      // It expires on its own, so it cannot sit there for the length of the work — which
      // is what the full-screen version did wrong. Generous rather than exact: the first
      // press's own delayed acknowledgement re-winds the dwell, and this test is about
      // the ceiling existing, not about where it lands to the millisecond.
      await tester.pump(const Duration(seconds: 8));
      await tester.pump(AppMotion.fast);
      await tester.pump(AppMotion.fast);
      expect(find.text('Just a moment'), findsNothing);

      gate.complete();
      await tester.pump();
    });

    testWidgets('the notice never takes a tap, so Back still works', (
      WidgetTester tester,
    ) async {
      int backs = 0;
      final Completer<void> gate = Completer<void>();
      await tester.binding.setSurfaceSize(const Size(402, 900));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await pumpComponent(
        tester,
        QTapScopeHost(
          child: Column(
            children: <Widget>[
              QButton.primary(label: 'One', onPressed: () => gate.future),
              QButton.primary(label: 'Two', onPressed: () => gate.future),
              QBackControl(label: 'Back', onPressed: () => backs++),
            ],
          ),
        ),
        chrome: PumpChrome.bare,
      );

      await tester.tap(find.text('One'));
      await tester.pump();
      await tester.tap(find.text('Two'));
      await tester.pump();
      await tester.pump(AppMotion.fast);
      expect(find.text('Just a moment'), findsOneWidget);

      await tester.tap(find.text('Back'));
      await tester.pump();
      expect(
        backs,
        1,
        reason: 'the notice explains; leaving the screen must always work',
      );

      gate.complete();
      await tester.pump();
      await tester.pump(const Duration(seconds: 8));
      await tester.pump(AppMotion.fast);
    });
  });

  /// A control cannot be left held by an action nobody finished.
  ///
  /// Reported on a quote-ready row: "once i pressed it already and i go back it seems
  /// disabled or dimmed or something i cant click it". The row's press opened the quote
  /// screen with `push`; that screen's Back used `go`, which abandons the push — so the
  /// row's hold never released, and the dim that was added to acknowledge a press became
  /// a card the user could not use.
  group('an abandoned action never leaves a control held', () {
    testWidgets('the gate letting go releases the control with it', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(402, 900));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      final List<String> opened = <String>[];
      final ChangeNotifier navigated = ChangeNotifier();
      addTearDown(navigated.dispose);

      await pumpComponent(
        tester,
        QTapScopeHost(
          navigationSignal: navigated,
          child: QCard(
            onTap: () {
              opened.add('quote');
              // The push the quote screen's `go` abandons: never completed.
              return Completer<void>().future;
            },
            semanticLabel: 'Quote is ready',
            child: const Text('Quote is ready'),
          ),
        ),
        chrome: PumpChrome.bare,
      );

      double opacity() => tester
          .widget<AnimatedOpacity>(
            find.ancestor(
              of: find.text('Quote is ready'),
              matching: find.byType(AnimatedOpacity),
            ),
          )
          .opacity;

      await tester.tap(find.text('Quote is ready'));
      await tester.pump();
      expect(opened, <String>['quote']);
      expect(opacity(), AppOpacity.working);

      // The user goes to the quote screen and comes back. The push is never completed, so
      // nothing about the action itself will ever release this card.
      navigated.notifyListeners();
      await tester.pump();
      await tester.pump(QTapGate.settleWindow);
      await tester.pump(AppMotion.fast);

      expect(
        opacity(),
        AppOpacity.full,
        reason: 'a card left dimmed is a card the user cannot use',
      );

      await tester.tap(find.text('Quote is ready'));
      await tester.pump();
      expect(opened, <String>[
        'quote',
        'quote',
      ], reason: 'and it must be pressable again, not merely look it');

      await tester.pump(QTapGate.safetyWindow);
    });

    testWidgets('a control disposed mid-action does not leave the screen busy', (
      WidgetTester tester,
    ) async {
      // The other half: the control goes away (a list rebuild, a route change) while its
      // action is still running. The gate belongs to the screen, so it has to be told.
      final List<String> ran = <String>[];
      final Completer<void> never = Completer<void>();
      bool showFirst = true;
      late StateSetter setOuter;

      await pumpComponent(
        tester,
        QTapScopeHost(
          child: StatefulBuilder(
            builder: (BuildContext context, StateSetter setState) {
              setOuter = setState;
              return Column(
                children: <Widget>[
                  // Keyed, or Flutter reconciles the second button onto the first's
                  // element when the first is removed — the removed control is never
                  // disposed and the test measures the wrong thing.
                  if (showFirst)
                    QButton.primary(
                      key: const ValueKey<String>('one'),
                      label: 'One',
                      onPressed: () {
                        ran.add('one');
                        return never.future;
                      },
                    ),
                  QButton.primary(
                    key: const ValueKey<String>('two'),
                    label: 'Two',
                    onPressed: () {
                      ran.add('two');
                      return Future<void>.value();
                    },
                  ),
                ],
              );
            },
          ),
        ),
        chrome: PumpChrome.bare,
      );

      await tester.tap(find.text('One'));
      await tester.pump();
      expect(ran, <String>['one']);

      // The first control is removed while its action is still in flight.
      setOuter(() => showFirst = false);
      await tester.pump();

      await tester.tap(find.text('Two'));
      await tester.pump();
      expect(
        ran,
        <String>['one', 'two'],
        reason:
            'the screen must not stay busy for a control that no longer exists',
      );
    });
  });
}
