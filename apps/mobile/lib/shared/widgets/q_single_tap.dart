import 'dart:async';

import 'package:flutter/material.dart';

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
/// The guard is deliberately **not** a time window. A debounce has to guess how long the
/// work takes: too short and the second tap still lands, too long and it refuses a tap the
/// user meant. In flight is the real question, and the `Future` is the real answer.
///
/// Appearance is the caller's business: this holds no visual state and triggers no
/// rebuild, so a control that wants to *look* busy says so itself (`QButton.isLoading`,
/// and the chat row's own notice).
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
  /// Plain field rather than state: nothing here is drawn from it, and a `setState` would
  /// rebuild — and visibly re-animate — every control in the library on every tap.
  bool _working = false;

  void _activate() {
    if (_working) return;
    final QAction? action = widget.action;
    if (action == null) return;
    final FutureOr<void> result = action();
    // Nothing to wait for: the action is already done, so the next tap is a new one.
    if (result is! Future) return;
    _working = true;
    // `whenComplete` and not `then`: a failing action releases the control, because the
    // retry is the user's tap. The error travels on as it did before this widget existed
    // — it is the caller's to handle or to surface, and swallowing it here would hide a
    // failure the screen is responsible for showing.
    result.whenComplete(() => _working = false);
  }

  @override
  Widget build(BuildContext context) =>
      widget.builder(context, widget.action == null ? null : _activate);
}
