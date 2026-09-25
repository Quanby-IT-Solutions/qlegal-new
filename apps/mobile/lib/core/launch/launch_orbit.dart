import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/shared/widgets/q_brand_orbit.dart';

/// The launch moment (`NPH-OB-8`): the brand orbit turns once, briefly, over the first
/// screen, then fades away and is gone for the rest of the session.
///
/// **It never delays the app.** [child] — the router, and whatever route it resolves —
/// is built from the first frame underneath this layer, so the orbit only covers work
/// that is happening anyway. It is not a gate in the sense of waiting on anything.
///
/// **Its first frame is the native launch image.** iOS and Android can only show a still
/// image before Flutter starts; that image is the stacked lockup centred on the page
/// colour at [lockupShareOfWidth] of the screen width. This layer starts from exactly that
/// (the mark alone, [QBrandOrbit.reveal] at 0, same size, same centre, same colour), so
/// the hand-over is invisible, and only then fades the rings in and turns the chips.
///
/// **Motion is one of the settings it honours.** With the platform's reduce-motion
/// setting on, the chips do not travel: the rings and labels dissolve in and out, which
/// is the substitute Apple's guidance names for movement.
class LaunchOrbitGate extends StatefulWidget {
  const LaunchOrbitGate({super.key, required this.child});

  final Widget child;

  /// The orbit's diameter as a share of the screen width.
  ///
  /// About the size the welcome hero draws it (72% of the content column), and small
  /// enough that a chip at three o'clock still clears the screen edge while it turns.
  static const double orbitShareOfWidth = 0.64;

  /// The mark's width as a share of the screen width: [orbitShareOfWidth] times the
  /// orbit's own lockup factor (0.55). The native launch screens are sized from this
  /// number; change one and the other must follow, or the hand-over jumps.
  static const double lockupShareOfWidth = 0.352;

  /// The whole moment, from the native hand-over to the first screen showing.
  static const Duration duration = Duration(milliseconds: 1500);

  /// How far the ring turns in [duration]: the web's full circle takes 28 seconds, which
  /// in a moment this short would not read as motion at all. A twelfth of a turn does,
  /// and no chip travels further than about a finger's width.
  static const double sweep = math.pi / 6;

  @override
  State<LaunchOrbitGate> createState() => _LaunchOrbitGateState();
}

class _LaunchOrbitGateState extends State<LaunchOrbitGate>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(
    vsync: this,
    duration: LaunchOrbitGate.duration,
  );

  static final Animatable<double> _reveal = CurveTween(
    curve: const Interval(0.1, 0.45, curve: Curves.easeOut),
  );
  static final Animatable<double> _fadeOut = CurveTween(
    curve: const Interval(0.75, 1, curve: Curves.easeIn),
  );

  bool _done = false;

  @override
  void initState() {
    super.initState();
    _controller.addStatusListener((AnimationStatus status) {
      if (status == AnimationStatus.completed && mounted) {
        setState(() => _done = true);
      }
    });
    _controller.forward();
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    // **Always the same `Stack`, with the child first.** Returning the bare child once
    // the moment ends would change its parent, and Flutter would rebuild what this wraps
    // from scratch: AppShell, SupportScope and OperationalGate lose their state. (The
    // router's Navigator would survive, because it carries a GlobalKey; they do not.)
    if (_done) {
      return Stack(fit: StackFit.expand, children: <Widget>[widget.child]);
    }

    final bool still = MediaQuery.disableAnimationsOf(context);
    final ThemeData theme = Theme.of(context);

    return Stack(
      fit: StackFit.expand,
      children: <Widget>[
        widget.child,
        Positioned.fill(
          key: const Key('launch-orbit'),
          // Nothing under the launch moment can be tapped by accident, and a screen
          // reader hears the app's name once rather than the screen being built below.
          child: AbsorbPointer(
            child: BlockSemantics(
              child: Semantics(
                container: true,
                label: context.l10n.appTitle,
                child: ExcludeSemantics(
                  child: AnimatedBuilder(
                    animation: _controller,
                    builder: (BuildContext context, Widget? _) {
                      final double t = _controller.value;
                      return Opacity(
                        opacity: 1 - _fadeOut.transform(t),
                        child: ColoredBox(
                          color: theme.colorScheme.surface,
                          // Centred on the whole screen, not the safe area: the native
                          // launch image is, and the two must coincide.
                          child: Center(
                            child: QBrandOrbit(
                              diameter:
                                  MediaQuery.sizeOf(context).width *
                                  LaunchOrbitGate.orbitShareOfWidth,
                              reveal: _reveal.transform(t),
                              turn: still ? 0 : LaunchOrbitGate.sweep * t,
                            ),
                          ),
                        ),
                      );
                    },
                  ),
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }
}
