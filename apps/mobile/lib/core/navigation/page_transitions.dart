import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/a11y/motion_policy.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_tap_scope.dart';

/// How a route arrives (NAV-1, DES-29, SF-31, `WN-158`).
///
/// **Every route used `builder:`, so every route got the same default push transition** —
/// including the four tab destinations, which slid in from the right as though the user had
/// drilled into them. Lateral movement animated as hierarchy, which is the mismatch that
/// reads as "not smooth": the motion says *deeper* when nothing got deeper.
///
/// Durations and curves come from `AppMotion` and are resolved through `MotionPolicy`, so
/// Reduce Motion is honoured here once rather than per route (SF-31: "non-essential
/// transitions MUST be disabled or replaced with fades").
abstract final class QPage {
  /// A tab, which no longer animates as a route.
  ///
  /// Carries a [QTapScopeHost] like every other route: one gate per screen, so a spam
  /// across three different controls runs one action rather than three.
  ///
  /// The four tabs are `StatefulShellRoute` branches now, kept alive and swapped by
  /// [QBranchSlider]. The route itself must therefore contribute *no* transition, or the
  /// branch would slide while the page underneath it also faded. Stated with a page type
  /// rather than by falling back to `builder:`, so every route in the app still says what
  /// it does on arrival and the absence is deliberate rather than forgotten.
  static Page<void> branch(
    BuildContext context,
    GoRouterState state, {
    required Widget child,
  }) => NoTransitionPage<void>(
    key: state.pageKey,
    name: _nameOf(state),
    child: QTapScopeHost(
      // The router's own delegate: the gate clears once the app has navigated away, which
      // is what keeps a leaked navigation future from holding a tab for ever.
      navigationSignal: GoRouter.maybeOf(context)?.routerDelegate,
      child: child,
    ),
  );

  /// What the route calls itself, for anything reading `route.settings.name` (`WN-267`).
  ///
  /// **No page carried one, and `_SupportContextObserver` reads exactly that.** FND-4
  /// promises "every navigation reports the route into the support context", and the
  /// observer returns early on a null name — so the context never left its initial value
  /// and every support conversation opened with "Opened from unknown", naming the one
  /// thing the note exists to tell the agent.
  ///
  /// The matched location is the fallback: a route without a declared name is still
  /// somewhere, and a path is more use to an agent than nothing.
  static String _nameOf(GoRouterState state) =>
      state.name ?? state.matchedLocation;

  /// A destination one level deeper, or a step in a flow.
  ///
  /// Wrapped in a [QTapScopeHost], so every control on the screen shares one in-flight
  /// gate — see `QTapScope` for why that is per screen and not per app.
  ///
  /// **A `CupertinoPage`, which is what carries the back-swipe** (`WN-159`). The gesture is
  /// not a transition — it is a property of the route type, and a `CustomTransitionPage`
  /// however it is animated has none. Paired with `push` rather than `go`, this is what
  /// makes a screen dismissable by dragging from the left edge.
  ///
  /// The platform's own transition is kept for the same reason: its timing, its parallax
  /// and its interruptibility are what the gesture tracks, and a hand-written slide would
  /// have to reimplement all three to feel like the phone the user is holding.
  ///
  /// Under Reduce Motion it falls back to a fade, because a `CupertinoPage`'s animation is
  /// not the policy's to shorten — SF-31 asks for exactly that substitution, and the
  /// gesture is lost only in the configuration where sliding was refused anyway.
  static Page<void> hierarchical(
    BuildContext context,
    GoRouterState state, {
    required Widget child,
  }) {
    final Widget page = _opaque(
      QTapScopeHost(
        navigationSignal: GoRouter.maybeOf(context)?.routerDelegate,
        child: child,
      ),
    );
    if (MotionPolicy.reduceMotionOf(context)) {
      return CustomTransitionPage<void>(
        key: state.pageKey,
        name: _nameOf(state),
        child: page,
        transitionDuration: AppMotion.fast,
        reverseTransitionDuration: AppMotion.fast,
        transitionsBuilder:
            (
              BuildContext context,
              Animation<double> animation,
              Animation<double> secondary,
              Widget child,
            ) => FadeTransition(opacity: animation, child: child),
      );
    }
    return CupertinoPage<void>(
      key: state.pageKey,
      name: _nameOf(state),
      child: page,
    );
  }

  /// A screen pushed **imperatively**, with `Navigator.push`, rather than by the router.
  ///
  /// **A `CupertinoPageRoute`, so it arrives like every other screen does** — reported
  /// against the tabs: a card's screen "transitions ... not smooth it just like the
  /// content is being delayed", where what was wanted was "the same swipe effect to the
  /// right". These were `MaterialPageRoute`s, and with no `pageTransitionsTheme` set that
  /// is Flutter's `ZoomPageTransitionsBuilder` on Android: the screen fades up and scales
  /// into place, so its content reads as settling late rather than sliding in. Every
  /// *routed* screen uses [hierarchical], which is a `CupertinoPage` — a horizontal slide
  /// with parallax — so the app had two different ideas about what going deeper looks
  /// like, decided by which API happened to push the screen.
  ///
  /// It brings the back-swipe with it, for the reason [hierarchical] gives: the gesture is
  /// a property of the route type, not of the animation.
  ///
  /// **It needs the same screen gate every routed screen gets.** `QTapScopeHost` is
  /// installed by [branch] and [hierarchical], so a `GoRoute` inherits it by existing — but
  /// a route pushed from a screen is built under the `Navigator`, not under the pushing
  /// screen's host, so it had no gate at all. Its controls kept their own per-control
  /// guard and nothing coordinated between them: three different buttons on a document
  /// preview would all fire.
  ///
  /// Twenty-nine routes were pushed this way. A helper rather than twenty-nine wrappers,
  /// for the reason `QSingleTap` gives for living in the library: the one call site that
  /// forgets is the one that is found in production.
  static PageRoute<T> imperative<T>({
    required WidgetBuilder builder,
    bool fullscreenDialog = false,
  }) {
    // **Opaque, exactly as [hierarchical] is** (`WN-103`). Screens here are deliberately
    // transparent `Material`s, so one pushed over another shows it straight through: the
    // list's filter chips, its rows and the navigation bar were all visible through a
    // document preview, and the blend reads as the arriving screen lagging rather than
    // the two screens being legitimately on top of each other. The animation was never
    // the problem — the same conclusion `_opaque` was written for, missed here because
    // this helper was added later.
    Widget page(BuildContext context) => _opaque(
      QTapScopeHost(
        // The router's delegate, as the routed pages pass: a screen whose gate is held by
        // an abandoned future is released once the user has moved on.
        navigationSignal: GoRouter.maybeOf(context)?.routerDelegate,
        child: Builder(builder: builder),
      ),
    );

    // SF-31 asks for the translation to be replaced by a fade, exactly as `hierarchical`
    // does under the same setting. The gesture goes with it, which is the configuration
    // where sliding was refused anyway.
    if (MotionPolicy.reduceMotion) {
      return PageRouteBuilder<T>(
        fullscreenDialog: fullscreenDialog,
        transitionDuration: AppMotion.fast,
        reverseTransitionDuration: AppMotion.fast,
        pageBuilder:
            (
              BuildContext context,
              Animation<double> animation,
              Animation<double> secondary,
            ) => page(context),
        transitionsBuilder:
            (
              BuildContext context,
              Animation<double> animation,
              Animation<double> secondary,
              Widget child,
            ) => FadeTransition(opacity: animation, child: child),
      );
    }

    return CupertinoPageRoute<T>(
      fullscreenDialog: fullscreenDialog,
      builder: page,
    );
  }

  /// Gives a pushed route a surface of its own.
  ///
  /// **A route pushed over another must hide it, and ten of these did not.** The four tabs
  /// get their background from `AppShell`'s `Scaffold`, so the screens inside it can use
  /// `MaterialType.transparency` safely. The full-screen routes — Settings and its four
  /// children, recovery, signing, the invitation and booking-invite screens, the completed
  /// delivery — sit *outside* that shell and had no opaque surface anywhere: not from the
  /// shell, which is gone, and not from themselves.
  ///
  /// So Settings drew its rows straight over a still-visible Home. The complaint reads as a
  /// slow or stuttering transition — "the content shows but the home screen is still there,
  /// like it is overlaid" — and the animation was never the problem: both screens were
  /// legitimately on screen at once, for the whole push and after it settled.
  ///
  /// A `ColoredBox` rather than a `Scaffold`: this owes the route a background and nothing
  /// else. A Scaffold would also bring an app bar slot, a floating-action slot and its own
  /// `SafeArea` behaviour to screens that have already made those decisions for themselves.
  static Widget _opaque(Widget child) => Builder(
    builder: (BuildContext context) => ColoredBox(
      // Read at build time, not captured when the page was created, so the surface follows
      // a theme change rather than freezing at whichever scheme was live on push.
      color: Theme.of(context).colorScheme.surface,
      child: child,
    ),
  );
}

/// The four tabs, all alive, with the one in front sliding into place (NAV-1, `WN-161`).
///
/// **Direction falls out of the arithmetic rather than being tracked.** Each branch sits at
/// `index - currentIndex` screen-widths from centre, so moving right along the bar pushes
/// the outgoing branch left and pulls the incoming one in from the right, and moving back
/// does the reverse. `WN-160` had to keep a static field and read it per frame to make the
/// two halves of one movement agree; here they cannot disagree, because they are the same
/// subtraction.
///
/// Clamped to a single screen-width so a jump from Home to Help crosses one screen rather
/// than three — the animation should say "sideways", not "how far".
class QBranchSlider extends StatelessWidget {
  const QBranchSlider({
    super.key,
    required this.currentIndex,
    required this.children,
  });

  final int currentIndex;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final bool slide = MotionPolicy.allowsTranslation(context);
    return Stack(
      children: <Widget>[
        for (int i = 0; i < children.length; i++) _branch(context, i, slide),
      ],
    );
  }

  /// Where a branch sits in the bottom nav, left to right.
  ///
  /// The branch list is Home, Requests (documents), Notifications, Help, More (others),
  /// QChat (messages). The client bar shows Home, Requests, QChat, More, so the branch
  /// index is not the tab position: More is branch 4 but the last tab, and QChat is
  /// branch 5 but third. Using the branch index made More slide in from the left when
  /// coming from QChat. Notifications and Help are opened from More, so they share
  /// More's position. Lists that are not the six-branch shell keep their own order.
  int _position(int index) {
    if (children.length != 6) return index;
    return switch (index) {
      5 => 2,
      2 || 3 || 4 => 3,
      _ => index,
    };
  }

  Widget _branch(BuildContext context, int index, bool slide) {
    final bool active = index == currentIndex;
    // A kept-alive branch is still a live widget tree, so the three things that leak out of
    // an off-screen screen are stopped explicitly:
    //   * `TickerMode` — otherwise the dashboard's Lottie mascots animate for ever on three
    //     tabs nobody is looking at, which is the cost of keeping them alive.
    //   * `ExcludeSemantics` — a screen reader would otherwise find four screens at once
    //     and read the hidden ones (SF-06).
    //   * `IgnorePointer` — an off-screen control must not be tappable.
    final Widget content = TickerMode(
      enabled: active,
      child: ExcludeSemantics(
        excluding: !active,
        child: IgnorePointer(ignoring: !active, child: children[index]),
      ),
    );

    // SF-31 — Reduce Motion refuses the translation, and the cross-fade is what is left to
    // say the screen changed.
    if (!slide) {
      return AnimatedOpacity(
        opacity: active ? 1 : 0,
        duration: AppMotion.fast,
        child: content,
      );
    }

    return AnimatedSlide(
      offset: Offset(
        (_position(index) - _position(currentIndex)).clamp(-1, 1).toDouble(),
        0,
      ),
      duration: AppMotion.slow,
      curve: AppMotion.standardCurve,
      child: content,
    );
  }
}
