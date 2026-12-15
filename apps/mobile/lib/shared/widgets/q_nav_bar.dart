import 'dart:math' as math;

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
///   says layouts "reflow and scroll rather than shrink text". This bar used to scroll
///   sideways past the point where the labels stopped fitting (`WN-012`), and at 200% that
///   put Help off the screen with nothing saying it was there (PAL-84). **Decided
///   2026-10-07 (Miguel): four equal cells, no scrolling.** A label wraps between words,
///   and only a single word too wide for its cell is scaled, by exactly enough to fit
///   ([QWordSafeText], the NTF-22 rule), because a hidden tab or a split word is worse than
///   one slightly smaller word.
///
/// NAV-1 owns the route registry and assembles the destinations; LOC-1 supplies their
/// labels. FND-1 owns only the bar.
class QNavBar extends StatelessWidget {
  const QNavBar({
    super.key,
    required this.destinations,
    required this.selectedIndex,
    required this.onDestinationSelected,
    this.scaleLabelsToFit = false,
  }) : assert(
         destinations.length >= 2 && destinations.length <= 5,
         'A navigation bar carries 2–5 destinations. Beyond five, each share of the '
         'width falls below the SF-10 target floor on the smallest supported screen.',
       ),
       assert(
         selectedIndex >= -1 && selectedIndex < destinations.length,
         'selectedIndex must address one of the destinations, or -1 for none.',
       );

  final List<QNavDestination> destinations;

  /// -1 when the page showing is not one of [destinations].
  final int selectedIndex;
  final ValueChanged<int> onDestinationSelected;

  /// The lawyer bar's labels: one line, scaled down to fit its cell. Off, labels wrap
  /// between words ([QWordSafeText]). Every destination is visible at once either way.
  final bool scaleLabelsToFit;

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
              final _LabelSize labelSize = _LabelSize.resolve(
                context,
                labels: <String>[
                  for (final QNavDestination d in destinations) d.label,
                ],
                cellWidth: constraints.maxWidth / destinations.length,
                // Inside the cell: the bar's own gap on each side (wrapping bar only)
                // and the destination's horizontal padding.
                inset:
                    2 * AppSpacing.xxs +
                    (scaleLabelsToFit ? 0 : 2 * AppSpacing.xxs),
                wholeLabel: scaleLabelsToFit,
              );
              if (scaleLabelsToFit) {
                return Row(
                  children: [
                    for (int i = 0; i < destinations.length; i++)
                      Expanded(
                        child: _Destination(
                          destination: destinations[i],
                          isSelected: i == selectedIndex,
                          onTap: () => onDestinationSelected(i),
                          fitLabel: true,
                          labelSize: labelSize,
                        ),
                      ),
                  ],
                );
              }

              // Equal cells, labels wrapped between words (PAL-84). Aligned to the top so
              // the icons stay in one line when one label takes two.
              return Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  for (int i = 0; i < destinations.length; i++)
                    Expanded(
                      child: Padding(
                        // SF-11: real non-interactive space between neighbours.
                        padding: EdgeInsets.symmetric(
                          horizontal: AppSpacing.xxs,
                        ),
                        child: _Destination(
                          destination: destinations[i],
                          isSelected: i == selectedIndex,
                          onTap: () => onDestinationSelected(i),
                          labelSize: labelSize,
                        ),
                      ),
                    ),
                ],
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
    required this.labelSize,
    this.fitLabel = false,
  });

  final QNavDestination destination;
  final bool isSelected;
  final VoidCallback onTap;
  final bool fitLabel;
  final _LabelSize labelSize;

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
                // Narrow sides: the label is the part that needs the width, and the
                // bar's own gap between cells already separates neighbours (SF-11).
                padding: const EdgeInsets.symmetric(
                  horizontal: AppSpacing.xxs,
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
                    // One size for every label (UI pass 2026-10-14): see [_LabelSize].
                    Text(
                      destination.label,
                      textAlign: TextAlign.center,
                      maxLines: fitLabel ? 1 : null,
                      textScaler: labelSize.scaler,
                      style: theme.textTheme.labelSmall
                          ?.copyWith(color: colour)
                          .copyWith(
                            fontSize: labelSize.fontSize,
                            // AC-A-02: a label reduced to fit is drawn heavier so its
                            // thinner strokes still read at full contrast.
                            fontWeight: labelSize.fontSize == null
                                ? null
                                : FontWeight.w600,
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

/// The one label size the whole bar shares.
///
/// **Labels used to be sized one at a time**, so "Notifications" (the longest word) was
/// drawn smaller than Home, Requests and Help beside it. The size is now decided once for
/// the bar: the user's text size, reduced only as far as the widest label needs to fit its
/// cell, and applied to every label so they always match. Unreduced, the labels wrap
/// between words at the user's size.
@immutable
class _LabelSize {
  const _LabelSize(this.scaler, this.fontSize);

  /// The user's scaler, or none once the size below already includes it.
  final TextScaler scaler;

  /// Null leaves the theme's size.
  final double? fontSize;

  static _LabelSize resolve(
    BuildContext context, {
    required List<String> labels,
    required double cellWidth,
    required double inset,
    required bool wholeLabel,
  }) {
    final TextScaler scaler = MediaQuery.textScalerOf(context);
    final TextStyle base =
        Theme.of(context).textTheme.labelSmall ?? const TextStyle();
    final double available = cellWidth - inset;
    double widest = 0;
    for (final String label in labels) {
      // The wrapping bar breaks between words, so only its widest word must fit; the
      // lawyer bar is one line, so the whole label must.
      for (final String word
          in wholeLabel ? <String>[label] : label.split(RegExp(r'\s+'))) {
        if (word.isEmpty) continue;
        final TextPainter painter = TextPainter(
          text: TextSpan(text: word, style: base),
          textScaler: scaler,
          textDirection: Directionality.of(context),
          maxLines: 1,
        )..layout();
        widest = math.max(widest, painter.width);
        painter.dispose();
      }
    }
    if (widest <= available || widest == 0) {
      return _LabelSize(scaler, null);
    }
    final double fontSize = base.fontSize ?? 12;
    return _LabelSize(
      TextScaler.noScaling,
      scaler.scale(fontSize) * (available / widest) * 0.98,
    );
  }
}
