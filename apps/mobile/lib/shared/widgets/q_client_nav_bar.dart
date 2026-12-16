import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/shared/widgets/q_nav_bar.dart';

/// The client bottom bar (VD-26): Home, Requests, a centre +, QChat and Others.
///
/// Compact white bar with a soft shadow above it. A concave notch is cut down into
/// the bar's top edge around a solid brand-blue circle with a white +, which carries no
/// label and sticks up slightly above the bar; nothing else rises above the top edge.
/// Every item is drawn in navy, selected or not; the selected tab is marked by a short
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
    this.createIsClose = false,
  }) : assert(destinations.length == 4, 'Home, Requests, QChat and Others.');

  final List<QNavDestination> destinations;
  final int selectedIndex;
  final ValueChanged<int> onDestinationSelected;
  final VoidCallback onCreate;
  final String createSemanticLabel;

  /// VD-29 mockup v3: while the + fan is open the centre button shows an X.
  final bool createIsClose;

  /// How far the + button sticks up above the bar's top edge.
  static const double createOverhang = 18;

  /// Gap between the + button and the notch around it.
  static const double notchGap = 6;

  /// The + button's diameter.
  static const double createSize = 52;

  static Color _pageColour(ThemeData theme) =>
      theme.brightness == Brightness.dark
      ? theme.colorScheme.surfaceContainerLowest
      : AppPalette.white;

  static const double _barHeight = 58;
  static const double _iconSize = 21;
  static const double _labelSize = 11;

  /// Key of the active indicator, for tests.
  static const Key indicatorKey = Key('client-nav-indicator');

  /// Key of the centre + button, for tests.
  static const Key createKey = Key('client-nav-create');

  /// Key of the notched bar background, for tests.
  static const Key notchKey = Key('client-nav-notch');

  /// Key of the fade behind the bar, for tests.
  static const Key fadeKey = Key('client-nav-fade');

  /// Where the fade starts: the bar's notched top edge. Above it, beside the raised +,
  /// the page stays fully visible (VD-26); from there down the fade hides content
  /// scrolling behind the bottom of the + and the notch.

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
        height: createOverhang + _barHeight + bottomInset,
        child: LayoutBuilder(
          builder: (BuildContext context, BoxConstraints constraints) {
            final double width = constraints.maxWidth;
            final double cell = width / 5;
            return Stack(
              clipBehavior: Clip.none,
              children: <Widget>[
                // A soft fade of the page colour behind the bar and the + button, so
                // content scrolling behind them is much less visible. Painted first, so
                // it sits under the bar, and never takes a tap.
                Positioned(
                  left: 0,
                  right: 0,
                  top: createOverhang,
                  bottom: 0,
                  child: IgnorePointer(
                    child: DecoratedBox(
                      key: fadeKey,
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          begin: Alignment.topCenter,
                          end: Alignment.bottomCenter,
                          colors: <Color>[
                            _pageColour(theme).withValues(alpha: 0),
                            _pageColour(theme).withValues(alpha: 0.9),
                            _pageColour(theme).withValues(alpha: 0.9),
                          ],
                          stops: const <double>[0, 0.45, 1],
                        ),
                      ),
                    ),
                  ),
                ),
                Positioned.fill(
                  child: CustomPaint(
                    key: notchKey,
                    painter: QClientNavNotchPainter(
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
                    top: createOverhang,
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
                  top: createOverhang,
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
                  top: 0,
                  left: width / 2 - createSize / 2,
                  child: Semantics(
                    button: true,
                    label: createSemanticLabel,
                    excludeSemantics: true,
                    child: Material(
                      key: createKey,
                      color: AppPalette.royalBlue,
                      shape: const CircleBorder(),
                      elevation: 3,
                      shadowColor: AppPalette.navy.withValues(alpha: 0.3),
                      child: InkWell(
                        customBorder: const CircleBorder(),
                        onTap: onCreate,
                        child: SizedBox.square(
                          dimension: createSize,
                          child: AnimatedSwitcher(
                            duration: const Duration(milliseconds: 200),
                            transitionBuilder:
                                (Widget child, Animation<double> a) =>
                                    RotationTransition(
                                      turns: Tween<double>(
                                        begin: 0.75,
                                        end: 1,
                                      ).animate(a),
                                      child: FadeTransition(
                                        opacity: a,
                                        child: child,
                                      ),
                                    ),
                            child: Icon(
                              createIsClose ? Icons.close : Icons.add,
                              key: ValueKey<bool>(createIsClose),
                              color: AppPalette.white,
                              size: 28,
                            ),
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

/// The bar's background: a rectangle starting [QClientNavBar.createOverhang] below the
/// top, with a concave notch cut down into its top edge around the + button. The notch
/// is Material's [CircularNotchedRectangle], which gives it smooth shoulders; the shadow
/// is cast from the same path, so it follows the notch.
class QClientNavNotchPainter extends CustomPainter {
  const QClientNavNotchPainter({required this.color, required this.shadow});

  final Color color;
  final Color shadow;

  /// The button's rect within a bar of [size], in the same coordinates as [pathFor].
  static Rect buttonRect(Size size) => Rect.fromLTWH(
    size.width / 2 - QClientNavBar.createSize / 2,
    0,
    QClientNavBar.createSize,
    QClientNavBar.createSize,
  );

  /// The notched outline of a bar of [size].
  static Path pathFor(Size size) {
    const double top = QClientNavBar.createOverhang;
    final Rect host = Rect.fromLTRB(0, top, size.width, size.height);
    final Rect guest = buttonRect(size).inflate(QClientNavBar.notchGap);
    return const CircularNotchedRectangle().getOuterPath(host, guest);
  }

  @override
  void paint(Canvas canvas, Size size) {
    final Path path = pathFor(size);
    canvas.drawShadow(path, shadow, 6, false);
    canvas.drawPath(path, Paint()..color = color);
  }

  @override
  bool shouldRepaint(QClientNavNotchPainter old) =>
      old.color != color || old.shadow != shadow;
}
