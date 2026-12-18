import 'dart:ui' show ImageFilter;

import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/shared/widgets/q_nav_bar.dart';

/// Brand blue of the client redesign (#1E5BD8), the same as kClientHomeBrandBlue.
const Color _brandBlue = Color(0xFF1E5BD8);

/// Light grey of the active pill (#F1F3F7).
const Color _lightGrey = Color(0xFFF1F3F7);

/// The client bottom bar as a floating pill (client redesign, style D): a clear-glass
/// capsule holding Home, Requests, QChat and Others, and a separate clear-glass circle
/// with a blue + to its right.
///
/// Both are frosted glass over a background blur, with a soft shadow. VD-44: the
/// capsule has a subtle brand-blue tint (brand blue at 16% over the blur, with a
/// blue-tinted rim) so it reads against white pages; the + circle is a richer, darker
/// brand blue at 78%, still translucent so the blur shows, with a white + and a light
/// glass rim. Page colours scroll behind them and show through, blurred. The active tab sits
/// on a semi-transparent light grey pill, which slides between tabs; its icon and label
/// are brand blue, the others dark grey.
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
    this.createTurn,
  }) : assert(destinations.length == 4, 'Home, Requests, QChat and Others.');

  final List<QNavDestination> destinations;
  final int selectedIndex;
  final ValueChanged<int> onDestinationSelected;
  final VoidCallback onCreate;
  final String createSemanticLabel;

  /// VD-29 mockup v3: while the + fan is open the + button shows an X.
  final bool createIsClose;

  /// Vencent's speed dial: when given, the + rotates into the X (an eighth of a turn)
  /// as this runs 0 to 1, and back as it runs to 0, instead of the switcher.
  final Animation<double>? createTurn;

  /// The capsule's full height, which is also the + circle's diameter.
  static const double capsuleHeight = 64;

  /// Gap between the active pill and the capsule edge.
  static const double indicatorInset = 4;

  /// Side margin between the screen edge and the capsule or the + circle.
  static const double sideMargin = 16;

  /// Gap between the capsule and the + circle.
  static const double createGap = 12;

  /// Space above the capsule, and below it before the safe-area inset.
  static const double floatGap = 10;

  /// Background blur of the frosted material.
  static const double blurSigma = 24;

  /// Brand-blue tint of the capsule glass, at 16% opacity (VD-44).
  static const double capsuleTint = 0.16;

  /// Brand-blue rim of the capsule glass, at 28% opacity.
  static const double capsuleBorder = 0.28;

  /// Brand-blue tint of the + circle, at 78% opacity: darker than the capsule,
  /// still translucent.
  static const double createTint = 0.78;

  /// White glass rim of the + circle, at 45% opacity.
  static const double createBorder = 0.45;

  /// Opacity of the light grey active pill.
  static const double activePillOpacity = 0.65;

  static const double _iconSize = 22;
  static const double _labelSize = 11;

  /// Key of the active pill, for tests.
  static const Key indicatorKey = Key('client-nav-indicator');

  /// Key of the + button, for tests.
  static const Key createKey = Key('client-nav-create');

  /// Key of the capsule, for tests.
  static const Key capsuleKey = Key('client-nav-capsule');

  @override
  Widget build(BuildContext context) {
    final double bottomInset = MediaQuery.paddingOf(context).bottom;
    return Semantics(
      container: true,
      explicitChildNodes: true,
      child: Padding(
        padding: EdgeInsets.fromLTRB(
          sideMargin,
          floatGap,
          sideMargin,
          floatGap + bottomInset,
        ),
        child: SizedBox(
          height: capsuleHeight,
          child: Row(
            children: <Widget>[
              Expanded(
                child: _Frosted(
                  key: capsuleKey,
                  radius: capsuleHeight / 2,
                  fill: _brandBlue.withValues(alpha: capsuleTint),
                  border: _brandBlue.withValues(alpha: capsuleBorder),
                  child: _Tabs(
                    destinations: destinations,
                    selectedIndex: selectedIndex,
                    onDestinationSelected: onDestinationSelected,
                  ),
                ),
              ),
              const SizedBox(width: createGap),
              Semantics(
                button: true,
                label: createSemanticLabel,
                excludeSemantics: true,
                child: _Frosted(
                  radius: capsuleHeight / 2,
                  fill: _brandBlue.withValues(alpha: createTint),
                  border: AppPalette.white.withValues(alpha: createBorder),
                  child: Material(
                    key: createKey,
                    type: MaterialType.transparency,
                    child: InkWell(
                      customBorder: const CircleBorder(),
                      onTap: onCreate,
                      child: SizedBox.square(
                        dimension: capsuleHeight,
                        child: Center(
                          child: createTurn != null
                              ? RotationTransition(
                                  key: const Key('client-nav-create-turn'),
                                  turns: createTurn!.drive(
                                    Tween<double>(
                                      begin: 0,
                                      end: 0.125,
                                    ).chain(CurveTween(curve: Curves.easeOut)),
                                  ),
                                  child: const Icon(
                                    Icons.add,
                                    color: AppPalette.white,
                                    size: 28,
                                  ),
                                )
                              : AnimatedSwitcher(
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
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// The glass material: blur of what is behind, a translucent tint, a thin rim and a
/// soft shadow.
class _Frosted extends StatelessWidget {
  const _Frosted({
    super.key,
    required this.radius,
    required this.child,
    required this.fill,
    required this.border,
  });

  final double radius;
  final Widget child;
  final Color fill;
  final Color border;

  @override
  Widget build(BuildContext context) {
    final BorderRadius shape = BorderRadius.circular(radius);
    final bool dark = Theme.of(context).brightness == Brightness.dark;
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: shape,
        boxShadow: <BoxShadow>[
          BoxShadow(
            color: AppPalette.navy.withValues(alpha: 0.12),
            blurRadius: 20,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      child: ClipRRect(
        borderRadius: shape,
        child: BackdropFilter(
          filter: ImageFilter.blur(
            sigmaX: QClientNavBar.blurSigma,
            sigmaY: QClientNavBar.blurSigma,
          ),
          child: DecoratedBox(
            decoration: BoxDecoration(
              color: dark
                  ? Color.alphaBlend(
                      fill,
                      Theme.of(context).colorScheme.surfaceContainerLowest
                          .withValues(alpha: 0.25),
                    )
                  : fill,
              borderRadius: shape,
              border: Border.all(color: border),
            ),
            child: child,
          ),
        ),
      ),
    );
  }
}

class _Tabs extends StatelessWidget {
  const _Tabs({
    required this.destinations,
    required this.selectedIndex,
    required this.onDestinationSelected,
  });

  final List<QNavDestination> destinations;
  final int selectedIndex;
  final ValueChanged<int> onDestinationSelected;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (BuildContext context, BoxConstraints constraints) {
      const double inset = QClientNavBar.indicatorInset;
      final double cell = (constraints.maxWidth - inset * 2) / 4;
      return Stack(
        children: <Widget>[
          if (selectedIndex >= 0)
            AnimatedPositioned(
              key: QClientNavBar.indicatorKey,
              duration: const Duration(milliseconds: 240),
              curve: Curves.easeOutCubic,
              left: inset + cell * selectedIndex,
              top: inset,
              bottom: inset,
              width: cell,
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: _lightGrey.withValues(
                    alpha: QClientNavBar.activePillOpacity,
                  ),
                  borderRadius: BorderRadius.circular(
                    (QClientNavBar.capsuleHeight - inset * 2) / 2,
                  ),
                ),
              ),
            ),
          Positioned.fill(
            left: inset,
            right: inset,
            child: Row(
              children: <Widget>[
                for (int i = 0; i < destinations.length; i++)
                  Expanded(
                    child: _Item(
                      destination: destinations[i],
                      selected: i == selectedIndex,
                      onTap: () => onDestinationSelected(i),
                    ),
                  ),
              ],
            ),
          ),
        ],
      );
    },
  );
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
    final Color colour = selected ? _brandBlue : AppPalette.darkGray;
    return Semantics(
      button: true,
      selected: selected,
      label: destination.semanticLabel ?? destination.label,
      excludeSemantics: true,
      child: InkWell(
        onTap: onTap,
        customBorder: const StadiumBorder(),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: <Widget>[
            Badge(
              isLabelVisible: destination.badgeCount > 0,
              label: Text(
                destination.badgeCount > 9
                    ? '9+'
                    : destination.badgeCount.toString(),
                textScaler: TextScaler.noScaling,
              ),
              // Thin line icons, as the mockup.
              child: Icon(
                destination.icon,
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
                    fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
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
