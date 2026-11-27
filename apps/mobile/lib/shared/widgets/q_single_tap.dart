import 'dart:async';

import 'package:flutter/material.dart';

import 'package:mobile/shared/widgets/q_tap_scope.dart';

/// What a control does when it is activated: finished by the time it returns, or still
/// working and answering a `Future` while it is.
///
/// **Wider than [VoidCallback] on purpose.** A callback that answers nothing is a callback
/// nobody can wait for, which is how an async action — opening a conversation, sending a
/// request — becomes one the library cannot protect from a second tap. An existing
/// synchronous `() { … }` is still a `QAction`, so no caller had to change for this.
typedef QAction = FutureOr<void> Function();

/// Activates [action] once, and ignores the taps that land while it is still working.
///
/// **Why the library owns this and not each screen.** A control whose work takes a visible
/// moment invites a second tap — the first one looked like it did nothing — and every
/// async action behind one is a request that is not idempotent: a tapped "Chat with us"
/// opens a conversation, a tapped row pushes a screen. Spamming the Help screen's chat
/// control opened a thread and pushed a conversation screen **per tap**, which is a stack
/// of identical screens for the user and a pile of openings for the team at the other end.
/// Left to screens, the guard is written at some call sites and forgotten at the rest; the
/// one that is forgotten is the one that is found in production.
///
/// Only an action that answers a `Future` is guarded. A synchronous action has already
/// finished when it returns, so there is no window to guard and nothing changes for it —
/// which is what keeps "once per tap" true for every control that was already instant.
///
/// The guard is "while it is running" rather than a debounce: a time window has to guess
/// how long the work takes, and in flight is the real question. It is nonetheless
/// **bounded** by [QTapGate.safetyWindow], because a `Future` is not a promise — a
/// `go_router` push whose stack is replaced with `go` is never completed at all, and a
/// control held by one of those would be dead for the life of the screen.
///
/// Appearance is still the caller's business, but the caller can now see the state:
/// [QTapBusy.of] answers whether the control built by [builder] is working, which is how
/// `QCard` dims a row that is opening something. A control with its own loading state
/// (`QButton.isLoading`) keeps using that, because it says more.
class QSingleTap extends StatefulWidget {
  const QSingleTap({super.key, required this.action, required this.builder});

  /// The action to run. Null disables the control — [builder] is handed a null activation.
  final QAction? action;

  /// Builds the control around the activation it should call.
  final Widget Function(BuildContext context, VoidCallback? activate) builder;

  @override
  State<QSingleTap> createState() => _QSingleTapState();
}

class _QSingleTapState extends State<QSingleTap> {
  /// Whether the last accepted activation is still running.
  ///
  /// Drawn from, since [QTapBusy] publishes it — so this is `setState`-managed now. The
  /// rebuild is one control's, and only when a tap is actually accepted.
  bool _working = false;

  /// Releases the hold if the action never answers. See the class note.
  Timer? _safety;

  /// The screen's gate, while this control is working.
  ///
  /// **Listened to, so an abandoned action cannot leave the control stuck.** The gate is
  /// cleared once the user has navigated away (`QTapScopeHost`), and this control's own
  /// hold has to go with it — otherwise a `Future` nobody completes leaves the control
  /// disabled and dimmed with no way back. Reported on a quote-ready row: pressing it and
  /// coming back left the card "disabled or dimmed or something i cant click it", because
  /// the quote screen's Back does `go(documents)` and `go` abandons the push.
  QTapGate? _held;

  @override
  void dispose() {
    _safety?.cancel();
    _safety = null;
    final QTapGate? gate = _held;
    _held = null;
    gate?.removeListener(_gateChanged);
    // Left mid-action: the screen's gate must not keep waiting for a control that is no
    // longer there.
    //
    // **Deferred out of this frame.** Releasing notifies the gate's listeners, and
    // `dispose` runs while the tree is locked — notifying from here threw "setState()
    // called when widget tree was locked" as the screen that is listening tried to
    // rebuild. A microtask lands after the frame, and `QTapGate` ignores a release that
    // arrives after its own screen has gone.
    if (gate != null) scheduleMicrotask(gate.leave);
    super.dispose();
  }

  /// The gate let go, so this control does too — however its own action ended up.
  void _gateChanged() {
    final QTapGate? gate = _held;
    if (gate == null || gate.isBusy) return;
    _release(releaseGate: false);
  }

  void _release({bool releaseGate = true}) {
    _safety?.cancel();
    _safety = null;
    final QTapGate? gate = _held;
    _held = null;
    gate?.removeListener(_gateChanged);
    // The gate belongs to the screen, so it is released even if this control is long
    // gone; skipped when the gate is what released us.
    if (releaseGate) gate?.leave();
    if (!_working) return;
    if (mounted) {
      setState(() => _working = false);
    } else {
      _working = false;
    }
  }

  void _activate() {
    if (_working) return;
    // **The screen's gate, not only this control's** (`QTapScope`). Three different
    // buttons are three `QSingleTap`s, so a spam across them used to run all three — one
    // tap each, every guard satisfied, three screens pushed. The gate is shared by every
    // control on the screen, so the second control refuses while the first is working.
    //
    // Absent for a component pumped outside a route, where this behaves exactly as it did
    // before the gate existed.
    final QTapGate? gate = QTapScope.maybeOf(context);
    if (gate != null && gate.isBusy) {
      // Told, not ignored. A refused press that does nothing at all is the complaint the
      // gate created ("i dont see any ui or something after i press"); the screen answers
      // it once, briefly, and gets out of the way.
      gate.refuse();
      return;
    }
    final QAction? action = widget.action;
    if (action == null) return;
    final FutureOr<void> result = action();
    // Nothing to wait for: the action is already done, so the next tap is a new one — and
    // nothing else on the screen was ever made to wait for it.
    if (result is! Future) return;
    setState(() => _working = true);
    _held = gate;
    gate?.enter();
    gate?.addListener(_gateChanged);
    _safety?.cancel();
    _safety = Timer(QTapGate.safetyWindow, _release);
    // `whenComplete` and not `then`: a failing action releases the control, because the
    // retry is the user's tap. The error travels on as it did before this widget existed
    // — it is the caller's to handle or to surface, and swallowing it here would hide a
    // failure the screen is responsible for showing.
    result.whenComplete(_release);
  }

  @override
  Widget build(BuildContext context) => QTapBusy(
    isWorking: _working,
    // A `Builder`, so the context handed to [QSingleTap.builder] sits *below* the
    // [QTapBusy] and can therefore read it.
    child: Builder(
      builder: (BuildContext context) =>
          widget.builder(context, widget.action == null ? null : _activate),
    ),
  );
}

/// Whether the control being built is running its action.
///
/// **Published rather than drawn here.** What "working" looks like differs per control —
/// a button swaps in its loading label, a card dims — and this library's rule is that the
/// component owns its appearance. This only answers the question.
class QTapBusy extends InheritedWidget {
  const QTapBusy({super.key, required this.isWorking, required super.child});

  final bool isWorking;

  /// Whether the nearest enclosing control is working. False where there is none, so a
  /// component built outside a [QSingleTap] reads exactly as it always did.
  static bool of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<QTapBusy>()?.isWorking ??
      false;

  @override
  bool updateShouldNotify(QTapBusy oldWidget) =>
      oldWidget.isWorking != isWorking;
}
