import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart' show ScrollCacheExtent;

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
///
/// **[child] must be a sliver-based scrollable — `ListView`, `CustomScrollView` — never a
/// `SingleChildScrollView`.** On iOS the pull is a `BouncingScrollPhysics` overscroll, a
/// negative `ScrollPosition.pixels`. `SingleChildScrollView`'s viewport clamps any
/// out-of-range offset back into `[minScrollExtent, maxScrollExtent]` on *every* relayout
/// — not just on release — with no scroll notification, so the instant its content
/// relayouts mid-drag (a row resizing, an image resolving, a live-updating list) the
/// overscroll snaps to 0 and the next raw finger delta reapplies on top of that: on device
/// this read as violent jitter, offset stepping -205.3 -> -22.7 -> -47.7 roughly every
/// 80ms. A sliver viewport's own relayout correction is about a sliver reporting
/// `geometry.scrollOffsetCorrection` to preserve what is on screen, not about forcing
/// pixels back into range, so it does not have this failure. Fixed for the four screens
/// that had it (`WN-183` follow-up); proved in `test/shared/widgets/q_refreshable_test.dart`.
///
/// **The sliver switch has its own trade-off: give it [unboundedCacheExtent], or a
/// control below the fold can drop out of the semantics tree.** `SingleChildScrollView`'s
/// semantics clip always spans its whole content, top to bottom — `maxScrollExtent` and
/// `offset.pixels` together cover the full range, so nothing ever left the accessibility
/// tree, only scrolled out of *view* (SF-03's permitted "reflow and scroll", never
/// "vanish"). A sliver viewport clips semantics to the visible viewport plus a `cacheExtent`
/// margin — 250 logical pixels by default — so content further below the fold than that is
/// removed from the tree outright until it scrolls closer. A literal `double.infinity`
/// cache extent cannot be used either: it produces a non-finite semantics rect and Flutter
/// asserts. [unboundedCacheExtent] is a large-but-finite stand-in, generous enough to cover
/// any of these screens' bounded lists (a personal document inbox, a notification centre, a
/// single request's marketplace offers) even at the 310% guard-rail text scale — pass it as
/// `ListView.scrollCacheExtent` on every screen under this widget.
///
/// **Also pass `ListView(addSemanticIndexes: false, ...)`.** Every screen here gives the
/// `ListView` exactly one child — the whole page's `QReadableWidth`-wrapped `Column` — to
/// get sliver behaviour, not because the page is a list of comparable items. With indexing
/// on (the default, meant for a real itemised list), the sliver wraps that one child in an
/// `IndexedSemantics` boundary, and the first descendant with no semantics boundary of its
/// own — typically the page's plain-`Text` subtitle or greeting — gets its label absorbed
/// into *that* boundary instead of remaining its own sibling node, which is a different
/// merged-semantics shape than `SingleChildScrollView` ever produced and broke exact-label
/// assertions (`DOC2-T02`, `NAV1-T01`) even though nothing about the visible page changed.
class QRefreshable extends StatelessWidget {
  const QRefreshable({super.key, required this.onRefresh, required this.child});

  /// Fetches again. Completes when the new data has arrived, which is what keeps the
  /// spinner on screen for as long as the work actually takes.
  final Future<void> Function() onRefresh;

  /// The scrollable beneath. It needs `AlwaysScrollableScrollPhysics`, or a list shorter
  /// than the viewport cannot be pulled and the gesture silently does nothing. It also
  /// needs [unboundedCacheExtent] passed as its `scrollCacheExtent` — see the class doc.
  final Widget child;

  /// A stand-in for "unbounded" a sliver viewport's semantics geometry can actually carry
  /// (see the class doc for why literal `double.infinity` cannot be used). 100,000 logical
  /// pixels is far past what any of these screens' content reaches even at 310% text scale
  /// with a generously long list, while staying finite enough for `SemanticsNode.rect` to
  /// accept.
  static const ScrollCacheExtent unboundedCacheExtent =
      ScrollCacheExtent.pixels(100000);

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
