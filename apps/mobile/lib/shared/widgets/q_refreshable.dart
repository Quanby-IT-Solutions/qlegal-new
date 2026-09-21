import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';

/// Pull down to fetch again (`WN-183`).
///
/// **The app had no way to ask for fresh data.** Every list fetched once and then held what
/// it had; `WN-161` made that visible by keeping the four tabs alive, which was the right
/// fix for the delay it removed and took away the accidental refetch that came from
/// rebuilding a screen on every tab switch. Nothing replaced it, so a document quoted while
/// the app was open stayed "waiting for a notary" until it was killed and reopened.
///
/// **A shared widget rather than a `RefreshIndicator` per screen**, so the gesture, the
/// distance and the spoken label are the same wherever it appears. A refresh that behaves
/// differently on two screens is two things for the user to learn.
///
/// **Not the only way to refresh, and it must not become one.** A drag is a gesture, and
/// SF-05's audience includes people who find gestures hard; every screen using this keeps
/// whatever explicit control it already had, and the error state keeps its Retry. This adds
/// a way, it does not replace one.
class QRefreshable extends StatelessWidget {
  const QRefreshable({super.key, required this.onRefresh, required this.child});

  /// Fetches again. Completes when the new data has arrived, which is what keeps the
  /// spinner on screen for as long as the work actually takes.
  final Future<void> Function() onRefresh;

  /// The scrollable beneath. It needs `AlwaysScrollableScrollPhysics`, or a list shorter
  /// than the viewport cannot be pulled and the gesture silently does nothing.
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(
      onRefresh: onRefresh,
      // Spoken when the gesture starts, so the action is announced rather than inferred
      // from a spinner nobody can see (SF-06).
      semanticsLabel: context.l10n.commonRefresh,
      child: child,
    );
  }
}
