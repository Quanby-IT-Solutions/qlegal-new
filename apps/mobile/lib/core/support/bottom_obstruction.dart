import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'bottom_obstruction.g.dart';

/// How much of the bottom of the screen is already occupied by app chrome (`WN-098`).
///
/// **FND-4's affordance is mounted above the Navigator**, which is what lets it float over
/// modals, camera capture and the video session (FR-SUP-01). The cost of that placement is
/// that it cannot see anything a route puts below it — and NAV-1's navigation bar is exactly
/// that: a `Scaffold.bottomNavigationBar`, outside the body and outside the `SafeArea` the
/// gutter reservation works through (`WN-097`).
///
/// So the obstruction is published upwards instead. The shell measures its own bar and
/// reports the height; [SupportScope] lifts the affordance clear of it.
///
/// Zero when no shell is mounted, which is every onboarding and auth screen.
@Riverpod(keepAlive: true)
class BottomObstruction extends _$BottomObstruction {
  @override
  double build() => 0;

  /// Reports the height of the chrome at the bottom of the current route.
  ///
  /// Idempotent: the shell reports after every layout, and an unchanged value must not
  /// notify or the affordance would rebuild on every frame.
  void report(double height) {
    if ((state - height).abs() < 0.5) return;
    state = height;
  }
}

/// Measures its child and publishes the height as the current bottom obstruction.
///
/// A widget rather than a call in the shell's `build`, because the height is only known
/// after layout — and reading it from `build` would be reading a size that does not exist
/// yet.
class QBottomObstructionReporter extends ConsumerStatefulWidget {
  const QBottomObstructionReporter({super.key, required this.child});

  final Widget child;

  @override
  ConsumerState<QBottomObstructionReporter> createState() =>
      _QBottomObstructionReporterState();
}

class _QBottomObstructionReporterState
    extends ConsumerState<QBottomObstructionReporter> {
  final GlobalKey _key = GlobalKey();

  /// Held rather than read on demand.
  ///
  /// `dispose` needs to clear the obstruction, and `ref` is no longer usable by then — so
  /// the notifier is captured while the widget is still alive. The provider is `keepAlive`
  /// at app scope, so it outlives this widget and the reference stays valid.
  BottomObstruction? _notifier;

  void _publish() {
    final RenderObject? box = _key.currentContext?.findRenderObject();
    if (box is! RenderBox || !box.hasSize) return;
    _notifier?.report(box.size.height);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _notifier = ref.read(bottomObstructionProvider.notifier);
  }

  @override
  void dispose() {
    // The bar goes away with the route, so the affordance must drop back down — otherwise
    // it floats in mid-air on every screen outside the shell.
    //
    // **Synchronously, not on the next frame.** A post-frame callback outlives the
    // container that owns the provider — in a test the container is torn down first and
    // the callback throws `UnmountedRefException`; in an app it is a write to a scope that
    // may already be gone. Here the container is still alive by construction.
    _notifier?.report(0);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    WidgetsBinding.instance.addPostFrameCallback((Duration _) {
      if (mounted) _publish();
    });
    return KeyedSubtree(key: _key, child: widget.child);
  }
}
