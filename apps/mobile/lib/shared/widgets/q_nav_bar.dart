import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_icon.dart';
import 'package:mobile/shared/widgets/q_tap_target.dart';

/// One navigation destination.
///
/// The label is **required and never optional**: FR-NAV-02 specifies text labels and
/// prohibits icons alone, and DES-27 says the same of icons generally. There is no
/// `showLabel` flag here, because a flag is a way for the rule to be switched off.
@immutable
class QNavDestination {
  const QNavDestination({
    required this.label,
    required this.icon,
    required this.selectedIcon,
    required this.routeName,
    this.useBrandIcon = true,
    this.badgeCount = 0,
    this.semanticLabel,
  }) : assert(
         label != '',
         'FR-NAV-02: navigation destinations carry text labels, never icons alone.',
       ),
       assert(
         badgeCount >= 0,
         'A badge counts something; it is never negative.',
       );

  /// The visible label, from the LOC-1 catalogue.
  final String label;

  /// Unselected icon.
  final IconData icon;

  /// Selected icon. A *different shape*, not merely a different colour — the selected
  /// destination must be identifiable in a greyscale render (SF-07).
  final IconData selectedIcon;

  /// The NAV-1 route-registry name this destination navigates to (FR-NAV-07).
  final String routeName;

  /// Role-specific destinations can use their supplied Material icon.
  final bool useBrandIcon;

  /// A count drawn on the icon (NTF-10). Zero draws no badge at all rather than a "0";
  /// above nine it reads "9+", since a senior user needs to know *that* something is
  /// waiting more than exactly how much.
  final int badgeCount;

  /// What a screen reader says instead of [label], for a destination whose badge carries
  /// information (SF-07: the numeral alone is not a second channel). Null reads [label].
  final String? semanticLabel;
}

/// The navigation bar per Annex A-2 (DES-21..28, FR-NAV-02).
///
/// **Destinations are data, not structure.** Annex A-2 shows four — Home, Documents,
/// Notifications, Help — and that set is binding under DES-01. Annex E open item **#25**
/// asks whether pending invitations get a fifth destination, and `open-items.md` warns
/// that FND-1 must either wait for the answer "or accept a rework".
///
/// Taking [destinations] as a parameter is how that rework is avoided without assuming an
/// answer: whichever way #25 is decided, it changes the list NAV-1 passes in — a data
/// change — and not this component. The same shape the register already blessed for
/// OBS-1's vendor abstraction (#5) and LOC-1's locale set (#10). Raised as `WN-010`.
///
/// **Why this is not Material's `NavigationBar`.** Two of FND-1's own rules fail against
/// it, and both were caught by the FR-GEN-11 measurement rather than by review:
///
/// * **SF-11** — `NavigationBar` divides its width into equal, *flush* destinations, so
///   adjacent tap targets have zero separating space. Here each destination is inset by
///   half of [AppSizing.minNeighbourSpacing], which puts real non-interactive space
///   between neighbours.
/// * **SF-03** — at 200% font scale four labels do not fit across the smallest supported
///   screen, and `NavigationBar` resolves that by clipping. SF-03 forbids truncation and
///   says layouts "reflow and scroll rather than shrink text", so past the point where the
///   labels stop fitting this bar scrolls horizontally instead. That behaviour is
///   submitted for design direction as `WN-012` — a scrolling navigation bar is a
///   senior-usability trade-off, not a free win, and it is not the Developer's to settle.
///
/// NAV-1 owns the route registry and assembles the destinations; LOC-1 supplies their
/// labels. FND-1 owns only the bar.
class QNavBar extends StatelessWidget {
  const QNavBar({
    super.key,
    required this.destinations,
    required this.selectedIndex,
    required this.onDestinationSelected,
    this.scrollable = true,
  }) : assert(
         destinations.length >= 2 && destinations.length <= 5,
         'A navigation bar carries 2–5 destinations. Beyond five, each share of the '
         'width falls below the SF-10 target floor on the smallest supported screen.',
       ),
       assert(
         selectedIndex >= 0 && selectedIndex < destinations.length,
         'selectedIndex must address one of the destinations.',
       );

  final List<QNavDestination> destinations;
  final int selectedIndex;
  final ValueChanged<int> onDestinationSelected;

  /// Fixed role navigation keeps every destination visible at once.
  final bool scrollable;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return Semantics(
      container: true,
      explicitChildNodes: true,
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: theme.colorScheme.surfaceContainerLowest,
          boxShadow: AppShadow.raised(theme.colorScheme.shadow),
        ),
        child: SafeArea(
          top: false,
          child: LayoutBuilder(
            builder: (BuildContext context, BoxConstraints constraints) {
              // Destinations size to their own content and the leftover width is shared
              // evenly between them. Forcing every destination to an equal share would
              // make "Home" as wide as "Notifications", pushing the total past the screen
              // and scrolling a bar that would otherwise have fitted.
              final double gutter = AppSizing.minNeighbourSpacing / 2;

              if (!scrollable) {
                return Row(
                  children: [
                    for (int i = 0; i < destinations.length; i++)
                      Expanded(
                        child: _Destination(
                          destination: destinations[i],
                          isSelected: i == selectedIndex,
                          onTap: () => onDestinationSelected(i),
                          fitLabel: true,
                        ),
                      ),
                  ],
                );
              }

              return SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: ConstrainedBox(
                  constraints: BoxConstraints(minWidth: constraints.maxWidth),
                  child: IntrinsicWidth(
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                      children: <Widget>[
                        for (int i = 0; i < destinations.length; i++)
                          Padding(
                            padding: EdgeInsets.symmetric(horizontal: gutter),
                            child: _Destination(
                              destination: destinations[i],
                              isSelected: i == selectedIndex,
                              onTap: () => onDestinationSelected(i),
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
              );
            },
          ),
        ),
      ),
    );
  }
}

class _Destination extends StatelessWidget {
  const _Destination({
    required this.destination,
    required this.isSelected,
    required this.onTap,
    this.fitLabel = false,
  });

  final QNavDestination destination;
  final bool isSelected;
  final VoidCallback onTap;
  final bool fitLabel;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final Color colour = isSelected
        ? theme.colorScheme.primary
        : theme.colorScheme.onSurfaceVariant;
    final QNavigationIconPair? brandIcons = destination.useBrandIcon
        ? QIcons.navigation[destination.routeName]
        : null;

    return Semantics(
      button: true,
      selected: isSelected,
      label: destination.semanticLabel ?? destination.label,
      excludeSemantics: true,
      child: QTapTarget(
        child: Material(
          type: MaterialType.transparency,
          child: InkWell(
            onTap: onTap,
            borderRadius: AppRadius.mdAll,
            child: ConstrainedBox(
              constraints: const BoxConstraints(
                minWidth: AppSizing.minTouchTarget,
                minHeight: AppSizing.minTouchTarget,
              ),
              child: Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: AppSpacing.xs,
                  vertical: AppSpacing.xs,
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: <Widget>[
                    Badge(
                      isLabelVisible: destination.badgeCount > 0,
                      // Sized to the icon it sits on, which does not scale with text
                      // either: at 200% a scaling numeral covered the bell and was
                      // clipped by the bar's top edge. The count is also spoken through
                      // `semanticLabel`, and the destination's label still scales.
                      label: Text(
                        destination.badgeCount > 9
                            ? '9+'
                            : '${destination.badgeCount}',
                        textScaler: TextScaler.noScaling,
                      ),
                      child: brandIcons == null
                          ? Icon(
                              isSelected
                                  ? destination.selectedIcon
                                  : destination.icon,
                              size: AppSizing.iconMd,
                              color: colour,
                            )
                          : QIcon(
                              isSelected
                                  ? brandIcons.filled
                                  : brandIcons.outline,
                              size: AppSizing.iconMd,
                              color: colour,
                            ),
                    ),
                    const SizedBox(height: AppSpacing.xxs),
                    if (fitLabel)
                      FittedBox(
                        fit: BoxFit.scaleDown,
                        child: Text(
                          destination.label,
                          maxLines: 1,
                          style: theme.textTheme.labelSmall?.copyWith(
                            color: colour,
                          ),
                        ),
                      )
                    else
                      Text(
                        destination.label,
                        textAlign: TextAlign.center,
                        softWrap: false,
                        style: theme.textTheme.labelSmall?.copyWith(
                          color: colour,
                        ),
                      ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
