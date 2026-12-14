import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/shared/widgets/q_nav_bar.dart';

/// The client bottom bar (VD-26): Home, Requests, a centre +, QChat and Others.
///
/// White bar with a soft shadow above it. The top edge rises into a smooth white bump
/// that cradles a solid brand-blue circle with a white +, which carries no label. Every
/// item is drawn in navy, selected or not; the selected tab is marked by a short
/// brand-blue line at the bar's top edge above it.
///
/// [destinations] holds the four labelled items in order (Home, Requests, QChat,
/// Others). [selectedIndex] addresses that list, or is negative when none is selected.
class QClientNavBar extends StatelessWidget {
  const QClientNavBar({
    super.key,
    required this.destinations,
    required this.selectedIndex,
    required this.onDestinationSelected,
    required this.onCreate,
    required this.createSemanticLabel,
  }) : assert(destinations.length == 4, 'Home, Requests, QChat and Others.');

  final List<QNavDestination> destinations;
  final int selectedIndex;
  final ValueChanged<int> onDestinationSelected;
  final VoidCallback onCreate;
  final String createSemanticLabel;

  /// How far the bump rises above the bar's top edge.
  static const double bumpHeight = 26;

  /// The + button's diameter.
  static const double createSize = 52;

  static const double _barHeight = 58;
  static const double _iconSize = 21;
  static const double _labelSize = 11;

  /// Key of the active indicator, for tests.
  static const Key indicatorKey = Key('client-nav-indicator');

  /// Key of the centre + button, for tests.
  static const Key createKey = Key('client-nav-create');

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final double bottomInset = MediaQuery.paddingOf(context).bottom;
    final int slot = selectedIndex < 0
        ? -1
        : (selectedIndex < 2 ? selectedIndex : selectedIndex + 1);

    return Semantics(
      container: true,
      explicitChildNodes: true,
      child: SizedBox(
        height: bumpHeight + _barHeight + bottomInset,
        child: LayoutBuilder(
          builder: (BuildContext context, BoxConstraints constraints) {
            final double width = constraints.maxWidth;
            final double cell = width / 5;
            return Stack(
              clipBehavior: Clip.none,
              children: <Widget>[
                Positioned.fill(
                  child: CustomPaint(
                    painter: _BumpBarPainter(
                      color: theme.brightness == Brightness.dark
                          ? theme.colorScheme.surfaceContainerLowest
                          : AppPalette.white,
                      shadow: AppPalette.navy.withValues(alpha: 0.10),
                    ),
                  ),
                ),
                if (slot >= 0)
                  Positioned(
                    key: indicatorKey,
                    top: bumpHeight,
                    left: cell * slot + cell / 2 - 14,
                    child: Container(
                      width: 28,
                      height: 3,
                      decoration: const BoxDecoration(
                        color: AppPalette.royalBlue,
                        borderRadius: BorderRadius.vertical(
                          bottom: Radius.circular(3),
                        ),
                      ),
                    ),
                  ),
                Positioned(
                  top: bumpHeight,
                  left: 0,
                  right: 0,
                  height: _barHeight,
                  child: Row(
                    children: <Widget>[
                      for (int i = 0; i < 5; i++)
                        Expanded(
                          child: i == 2
                              ? const SizedBox.shrink()
                              : _Item(
                                  destination: destinations[i < 2 ? i : i - 1],
                                  selected:
                                      (i < 2 ? i : i - 1) == selectedIndex,
                                  onTap: () =>
                                      onDestinationSelected(i < 2 ? i : i - 1),
                                ),
                        ),
                    ],
                  ),
                ),
                Positioned(
                  top: bumpHeight - createSize / 2 - 4,
                  left: width / 2 - createSize / 2,
                  child: Semantics(
                    button: true,
                    label: createSemanticLabel,
                    excludeSemantics: true,
                    child: Material(
                      key: createKey,
                      color: AppPalette.royalBlue,
                      shape: const CircleBorder(),
                      elevation: 2,
                      shadowColor: AppPalette.navy.withValues(alpha: 0.3),
                      child: InkWell(
                        customBorder: const CircleBorder(),
                        onTap: onCreate,
                        child: const SizedBox.square(
                          dimension: createSize,
                          child: Icon(
                            Icons.add,
                            color: AppPalette.white,
                            size: 28,
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _Item extends StatelessWidget {
  const _Item({
    required this.destination,
    required this.selected,
    required this.onTap,
  });

  final QNavDestination destination;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final Color colour = theme.brightness == Brightness.dark
        ? theme.colorScheme.onSurface
        : AppPalette.navy;
    return Semantics(
      button: true,
      selected: selected,
      label: destination.semanticLabel ?? destination.label,
      excludeSemantics: true,
      child: InkWell(
        onTap: onTap,
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: <Widget>[
            const SizedBox(height: 4),
            Badge(
              isLabelVisible: destination.badgeCount > 0,
              label: Text(
                destination.badgeCount > 9
                    ? '9+'
                    : destination.badgeCount.toString(),
                textScaler: TextScaler.noScaling,
              ),
              child: Icon(
                selected ? destination.selectedIcon : destination.icon,
                size: QClientNavBar._iconSize,
                color: colour,
              ),
            ),
            const SizedBox(height: 2),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 2),
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(
                  destination.label,
                  maxLines: 1,
                  style: theme.textTheme.labelSmall?.copyWith(
                    fontSize: QClientNavBar._labelSize,
                    color: colour,
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// A rectangle whose top edge rises into a smooth bump in the middle.
class _BumpBarPainter extends CustomPainter {
  const _BumpBarPainter({required this.color, required this.shadow});

  final Color color;
  final Color shadow;

  @override
  void paint(Canvas canvas, Size size) {
    const double top = QClientNavBar.bumpHeight;
    final double cx = size.width / 2;
    // Half-width of the bump where it meets the flat edge. The control points make the
    // shoulders ease in and out rather than meet the edge at a corner.
    const double half = 46;
    final Path path = Path()
      ..moveTo(0, top)
      ..lineTo(cx - half, top)
      ..cubicTo(cx - half + 16, top, cx - 34, 0, cx, 0)
      ..cubicTo(cx + 34, 0, cx + half - 16, top, cx + half, top)
      ..lineTo(size.width, top)
      ..lineTo(size.width, size.height)
      ..lineTo(0, size.height)
      ..close();
    canvas.drawShadow(path, shadow, 6, false);
    canvas.drawPath(path, Paint()..color = color);
  }

  @override
  bool shouldRepaint(_BumpBarPainter old) =>
      old.color != color || old.shadow != shadow;
}
