import 'dart:async';

import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';

/// One action at a time, across every control on a screen.
///
/// **Why a second guard, when [QSingleTap] already refuses a repeated tap.** That guard is
/// per control: three *different* buttons are three independent guards, so a spam across
/// them runs all three. Reported from a device: "i can open everything when i spam click 3
/// buttons" — three rows on My requests, three documents opened, three screens stacked.
/// Nothing in the library coordinated between controls, because nothing was asked to.
///
/// **Scoped to a screen, deliberately, and never to the app.** A route pushed by a tap
/// answers a `Future` that completes when that route is *popped* — so an app-wide gate
/// would hold for as long as the pushed screen is open and freeze the screen the user just
/// arrived at. Per screen it is exactly right: the one being left stops taking taps, and
/// the one in front has a gate of its own.
///
/// **Armed only by an action that answers a `Future`.** A synchronous control — a
/// checkbox, a filter chip, a step-to-step `setState` — has already finished when it
/// returns, so it neither waits nor makes anything else wait. The rule is the one
/// [QSingleTap] already applies, for the same reason.
///
/// **Released by leaving, not by a short clock.** `push` answers a `Future` that completes
/// when the route is popped — and when something replaces the stack with `go` instead, it
/// is never completed at all (measured; see `q_tap_scope_test.dart`). Twenty-odd screens
/// do exactly that, so holding until the future answers once held a screen for ever.
///
/// The answer is not a tight timeout: work *before* a navigation can legitimately run for
/// seconds — a slow attachments read on staging — and giving up on it reopens the window
/// the gate exists to close, which is how two documents were opened 2.5 seconds apart.
/// Instead the gate is cleared shortly after the app navigates somewhere else
/// ([QTapScopeHost]): by then whatever the screen was waiting for is not in the user's
/// way, and a screen returned to is always clean. [safetyWindow] remains only as a last
/// resort, for an action that neither answers nor navigates.
class QTapGate extends ChangeNotifier {
  /// The last resort: how long a screen will wait for an action that neither answers nor
  /// navigates anywhere.
  ///
  /// Long, on purpose. The common leak — a navigation future nobody completes — is handled
  /// by [QTapScopeHost] clearing the gate once the user has moved on, so this no longer
  /// has to be short enough to cover it. A short ceiling was actively harmful: it gave up
  /// on an ordinary slow request and let a second row be opened while the first was still
  /// loading.
  ///
  /// Deliberately not an `AppMotion` token: those are transition durations under DES-29's
  /// 300 ms cap, and this is neither a transition nor anything a user should perceive.
  static const Duration safetyWindow = Duration(seconds: 20);

  /// How long after a navigation the gate is cleared.
  ///
  /// Not immediately: the screen being left stays hit-testable while the new route
  /// animates in, and that is precisely the window a second tap lands in. One step past
  /// the longest transition is enough to be out of it.
  static const Duration settleWindow = Duration(milliseconds: 400);

  int _running = 0;
  Timer? _safety;

  /// Whether the screen this gate belongs to is gone.
  ///
  /// A control released from its own `dispose` defers the release out of the locked frame
  /// (see `QSingleTap`), and by the time that lands the screen may have gone too. Checked
  /// rather than asserted, because arriving late is normal here, not a mistake.
  bool _disposed = false;

  /// Bumped every time a control is refused because something else is still running.
  ///
  /// **An event, not a state.** "The screen is busy" is already [isBusy]; this is "the
  /// user just pressed something and was told no", which is the only moment worth saying
  /// anything out loud. A counter rather than a flag, so two refusals in a row are two
  /// events and the notice re-arms rather than being swallowed as "no change".
  final ValueNotifier<int> refusals = ValueNotifier<int>(0);

  /// Records a tap this gate turned away.
  void refuse() {
    if (_disposed) return;
    refusals.value++;
  }

  /// Whether an action started by some control on this screen is still running.
  bool get isBusy => _running > 0;

  /// Records an action as running. Paired with [leave] in a `whenComplete`.
  ///
  /// Notifies only when the screen *becomes* busy: a second action starting while the
  /// first runs changes nothing anyone is drawing.
  void enter() {
    if (_disposed) return;
    _running++;
    if (_running != 1) return;
    _safety?.cancel();
    _safety = Timer(safetyWindow, _stopWaiting);
    notifyListeners();
  }

  /// Releases one action, however it ended.
  ///
  /// Clamped at zero: the gate outlives the controls that use it, so a control disposed
  /// mid-action still releases, and a double release must not make the screen look busy
  /// for ever.
  void leave() {
    if (_disposed || _running == 0) return;
    _running--;
    if (_running > 0) return;
    _safety?.cancel();
    _safety = null;
    notifyListeners();
  }

  /// Gives up on whatever is still running, so the screen cannot be held hostage by a
  /// `Future` that never answers.
  ///
  /// Called by [QTapScopeHost] once the user has navigated away and settled, and by
  /// [safetyWindow] as a backstop.
  void stopWaiting() => _stopWaiting();

  void _stopWaiting() {
    _safety = null;
    if (_disposed || _running == 0) return;
    _running = 0;
    notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    // Cancelled with the screen, so a route left mid-action leaves no timer behind.
    _safety?.cancel();
    _safety = null;
    refusals.dispose();
    super.dispose();
  }
}

/// Publishes one [QTapGate] to every control on a screen.
///
/// Installed by `QPage` for each route, so a screen inherits it by being routed to rather
/// than by remembering to ask — the same reasoning `QAppShell` is applied by the router.
class QTapScope extends InheritedWidget {
  const QTapScope({super.key, required this.gate, required super.child});

  final QTapGate gate;

  /// The gate for this screen, or null where there is none — a component under test, or a
  /// sheet built outside a route. Null means the per-control guard is the only one, which
  /// is what every caller had before this existed.
  ///
  /// Read with `getInheritedWidgetOfExactType` rather than `dependOnInherited…`: nothing
  /// is drawn from the gate, so a control must not rebuild when it changes.
  static QTapGate? maybeOf(BuildContext context) =>
      context.getInheritedWidgetOfExactType<QTapScope>()?.gate;

  @override
  bool updateShouldNotify(QTapScope oldWidget) => oldWidget.gate != gate;
}

/// Holds a [QTapGate] for the lifetime of one route.
///
/// **It draws nothing.** A full-screen "Just a moment" used to live here, and it was the
/// wrong shape twice over: it reads as a page load when the page is already there, and it
/// turned every leaked `Future` into a frozen screen — reported as "the just a moment were
/// getting this ready for you was stocked loading on my screen". Feedback belongs on the
/// control the finger was on, which is what `QTapBusy` and `QCard` now do, and a slow
/// action says so through the control's own loading state.
class QTapScopeHost extends StatefulWidget {
  const QTapScopeHost({super.key, required this.child, this.navigationSignal});

  final Widget child;

  /// Fires when the app navigates. `QPage` passes the router's own delegate; a component
  /// pumped outside a route passes nothing and relies on [QTapGate.safetyWindow] alone.
  final Listenable? navigationSignal;

  @override
  State<QTapScopeHost> createState() => _QTapScopeHostState();
}

class _QTapScopeHostState extends State<QTapScopeHost> {
  /// One gate per route, created once: a new gate on rebuild would forget what is running.
  final QTapGate _gate = QTapGate();

  Timer? _settle;

  @override
  void initState() {
    super.initState();
    widget.navigationSignal?.addListener(_navigated);
  }

  @override
  void didUpdateWidget(QTapScopeHost oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.navigationSignal == widget.navigationSignal) return;
    oldWidget.navigationSignal?.removeListener(_navigated);
    widget.navigationSignal?.addListener(_navigated);
  }

  /// The app went somewhere. Whatever this screen was waiting for is no longer in the
  /// user's way, so the gate is cleared — after the new route has settled, because the
  /// screen being left is still hit-testable while it animates.
  void _navigated() {
    if (!_gate.isBusy) return;
    _settle?.cancel();
    _settle = Timer(QTapGate.settleWindow, () {
      _settle = null;
      _gate.stopWaiting();
    });
  }

  @override
  void dispose() {
    _settle?.cancel();
    _settle = null;
    widget.navigationSignal?.removeListener(_navigated);
    _gate.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => QTapScope(
    gate: _gate,
    child: Stack(
      children: <Widget>[
        widget.child,
        // Listened to here rather than above the child, so neither a refusal nor the
        // screen becoming busy rebuilds the screen itself.
        Positioned.fill(
          child: ListenableBuilder(
            listenable: Listenable.merge(<Listenable>[_gate, _gate.refusals]),
            builder: (BuildContext context, Widget? _) => _QWaitNotice(
              isBusy: _gate.isBusy,
              refusals: _gate.refusals.value,
            ),
          ),
        ),
      ],
    ),
  );
}

/// Says "just a moment" while the screen is working, and the moment a press is turned
/// away.
///
/// **Two triggers, because there are two things worth saying.** A press that *started*
/// something slow deserves to be acknowledged — that was the original complaint, "i dont
/// see any ui or something after i press" — and a press that was *refused* deserves an
/// explanation, or it reads as the app ignoring you.
///
/// **Late, so a fast press is silent.** Nothing is drawn for the first [_delay]; most
/// presses finish or navigate inside it, and a pill that flashed on every tap would be
/// noise. A refusal shows at once, because by definition nothing else happened.
///
/// **Bounded, so it can never read as a frozen screen.** It hides after [_dwell] however
/// long the work runs — the control itself stays dimmed, which is the honest signal for
/// "still going". This is the mistake the withdrawn full-screen version made: tied to the
/// work with no ceiling, it became the thing it was added to prevent.
///
/// **A pill, like the support affordance.** Same radius, elevation and padding (`WN-097`),
/// so a message that floats over a screen looks like the one thing in this app that
/// already does. Words come from [AppL10n.shellLoadingLabel] — the sentence the app
/// already uses for "working" — rather than a new string nobody has reviewed. It ignores
/// pointers: the refusing is [QTapGate]'s job, and a notice that swallowed taps would
/// swallow Back.
class _QWaitNotice extends StatefulWidget {
  const _QWaitNotice({required this.isBusy, required this.refusals});

  /// Whether some control on this screen is still running its action.
  final bool isBusy;

  /// How many presses this screen has turned away. A change is a trigger of its own.
  final int refusals;

  @override
  State<_QWaitNotice> createState() => _QWaitNoticeState();
}

class _QWaitNoticeState extends State<_QWaitNotice> {
  /// How long the work has to last before it is worth mentioning. Most presses navigate
  /// or finish inside this, and say nothing at all.
  static const Duration _delay = Duration(milliseconds: 250);

  /// How long it stays once shown, however long the work runs.
  ///
  /// Neither of these is an `AppMotion` token: those are transition durations under
  /// DES-29's 300 ms cap, and these are a delay and a dwell.
  static const Duration _dwell = Duration(seconds: 6);

  bool _inTree = false;
  bool _shown = false;
  Timer? _waiting;
  Timer? _expiry;

  @override
  void didUpdateWidget(_QWaitNotice oldWidget) {
    super.didUpdateWidget(oldWidget);

    // A refusal is immediate: the press did nothing, so there is nothing to wait for.
    if (widget.refusals != oldWidget.refusals) {
      _show();
      return;
    }
    // The screen started working. Say so only if it lasts.
    if (widget.isBusy && !oldWidget.isBusy) {
      _waiting?.cancel();
      _waiting = Timer(_delay, () {
        _waiting = null;
        if (mounted && widget.isBusy) _show();
      });
      return;
    }
    // The work finished inside the delay, or at all: nothing more to say.
    if (!widget.isBusy && oldWidget.isBusy) {
      _waiting?.cancel();
      _waiting = null;
      _hide();
    }
  }

  void _show() {
    setState(() {
      _inTree = true;
      _shown = true;
    });
    // Re-wound rather than queued: pressing again does not deserve to be told twice.
    _expiry?.cancel();
    _expiry = Timer(_dwell, () {
      _expiry = null;
      _hide();
    });
  }

  void _hide() {
    _expiry?.cancel();
    _expiry = null;
    if (!mounted || !_shown) return;
    setState(() => _shown = false);
  }

  @override
  void dispose() {
    _waiting?.cancel();
    _waiting = null;
    _expiry?.cancel();
    _expiry = null;
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (!_inTree) return const SizedBox.shrink();
    final ThemeData theme = Theme.of(context);

    return IgnorePointer(
      child: Align(
        alignment: AlignmentDirectional.bottomCenter,
        child: Padding(
          padding: EdgeInsets.only(
            bottom: AppSpacing.xl + MediaQuery.paddingOf(context).bottom,
            left: AppSpacing.md,
            right: AppSpacing.md,
          ),
          child: AnimatedOpacity(
            opacity: _shown ? 1 : 0,
            duration: AppMotion.fast,
            onEnd: () {
              if (!_shown && _inTree) setState(() => _inTree = false);
            },
            child: Semantics(
              container: true,
              liveRegion: true,
              label: context.l10n.shellLoadingLabel,
              excludeSemantics: true,
              child: Material(
                color: theme.colorScheme.inverseSurface,
                shape: const RoundedRectangleBorder(
                  borderRadius: AppRadius.pillAll,
                ),
                elevation: AppElevation.raised,
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: AppSpacing.md,
                    vertical: AppSpacing.sm,
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      SizedBox.square(
                        dimension: AppSizing.iconSm,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: theme.colorScheme.onInverseSurface,
                        ),
                      ),
                      const SizedBox(width: AppSpacing.sm),
                      Flexible(
                        child: Text(
                          context.l10n.shellLoadingLabel,
                          style: theme.textTheme.bodyMedium?.copyWith(
                            color: theme.colorScheme.onInverseSurface,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
