import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_tap_target.dart';

/// Card surface treatments drawn from Annex A and Annex A-2.
enum QCardTone {
  /// White card on the warm-gray page background.
  surface,

  /// Light-blue information or selected-soft surface.
  tinted,

  /// Warm-gray neutral grouping with a restrained boundary.
  neutral,

  /// Authority-navy trust surface retained for constructor compatibility.
  hero,
}

/// The card (DES-21 — "friendly, rounded and card-based, with the corner radii, soft
/// shadows, card padding and elevation treatment shown in the approved design").
///
/// A tappable card is a control, so it inherits the SF-10 target floor and announces
/// itself as a button with a label rather than as an unlabelled tap region (SF-30).
class QCard extends StatelessWidget {
  const QCard({
    super.key,
    required this.child,
    this.tone = QCardTone.surface,
    this.padding = AppLayout.cardPadding,
    this.onTap,
    this.semanticLabel,
    this.isSelected,
  }) : assert(
         onTap == null || semanticLabel != null,
         'SF-30: a tappable card is a control and must carry a label. '
         'Pass semanticLabel, or make the card non-interactive and put the control inside it.',
       );

  final Widget child;
  final QCardTone tone;
  final EdgeInsetsGeometry padding;

  /// Making the whole card tappable is how both annexes present list rows. When set,
  /// [semanticLabel] is required.
  final VoidCallback? onTap;

  /// Announced in place of the card's rendered contents, which are usually several
  /// separate nodes that read poorly one at a time.
  final String? semanticLabel;

  /// Whether this card is a **choice**, and whether it is the chosen one.
  ///
  /// `null` — the default — means the card is not part of a single-choice set: no ring,
  /// and nothing said about selection. `true` draws the chosen-option ring the onboarding
  /// reference puts around a picked row.
  ///
  /// **A second channel, never the only one.** SF-07 requires selection to survive a
  /// greyscale render, so the ring is thicker as well as differently coloured, the row
  /// that uses it also draws a filled control, and the state is handed to the platform
  /// below — which speaks "selected" in the user's own language rather than in a string
  /// this app would have to translate itself.
  final bool? isSelected;

  /// What the hero surface paints its content in, whatever the ambient theme.
  ///
  /// **Public because a caller cannot always inherit it** (`WN-135`). The
  /// `DefaultTextStyle` below covers text that takes its colour from above, but a `Text`
  /// given `theme.textTheme.titleLarge` carries that style's *own* colour, and a non-null
  /// colour in the widget's style beats the default. The home screen's dominant action did
  /// exactly that and was painted near-black on this authority surface in the dark theme.
  ///
  /// So a caller that must set a text style on a hero card sets this colour with it,
  /// rather than `onPrimary` — which tracks the theme, and this surface does not.
  static const Color heroForeground = AppPalette.white;

  /// What an **inverted** element on the hero surface paints its content in — copy or an
  /// icon sitting on a [heroForeground] fill rather than on the gradient.
  ///
  /// **Fixed for the same reason [heroForeground] is.** Royal blue on white is the
  /// registered SF-06 pairing for an inverted element on this authority surface.
  static const Color heroAccent = AppPalette.royalBlue;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    final Widget content = Padding(padding: padding, child: child);

    final BoxDecoration decoration = BoxDecoration(
      color: switch (tone) {
        QCardTone.surface => theme.colorScheme.surfaceContainerLowest,
        QCardTone.tinted => theme.colorScheme.primaryContainer,
        QCardTone.neutral => theme.colorScheme.surface,
        QCardTone.hero => theme.colorScheme.secondary,
      },
      // The selection ring is painted over the card below, not here: `Ink` insets its
      // child by the border, so a ring that appeared on selection pushed the chosen
      // card's content 2dp sideways (`NPH-OB-2` AC5).
      border: tone == QCardTone.neutral && !(isSelected ?? false)
          ? Border.all(color: theme.colorScheme.outlineVariant)
          : null,
      borderRadius: AppRadius.cardAll,
      boxShadow: tone == QCardTone.surface
          ? AppShadow.card(theme.colorScheme.shadow)
          : null,
    );

    final Widget themedContent = tone == QCardTone.hero
        ? DefaultTextStyle.merge(
            style: const TextStyle(color: heroForeground),
            child: IconTheme.merge(
              data: const IconThemeData(color: heroForeground),
              child: content,
            ),
          )
        : content;

    final Widget surface = DecoratedBox(
      decoration: decoration,
      child: themedContent,
    );

    if (onTap == null) return _ring(theme, surface);

    return _ring(
      theme,
      Semantics(
        button: true,
        label: semanticLabel,
        selected: isSelected,
        inMutuallyExclusiveGroup: isSelected != null,
        excludeSemantics: true,
        child: QTapTarget(
          child: Material(
            type: MaterialType.transparency,
            borderRadius: AppRadius.cardAll,
            child: InkWell(
              onTap: onTap,
              borderRadius: AppRadius.cardAll,
              child: Ink(decoration: decoration, child: themedContent),
            ),
          ),
        ),
      ),
    );
  }

  /// The selection ring, laid over the card so it takes no space in either state.
  Widget _ring(ThemeData theme, Widget card) {
    if (!(isSelected ?? false)) return card;
    return DecoratedBox(
      position: DecorationPosition.foreground,
      decoration: BoxDecoration(
        border: Border.all(
          color: theme.colorScheme.primary,
          width: AppSizing.borderWidthSelected,
        ),
        borderRadius: AppRadius.cardAll,
      ),
      child: card,
    );
  }
}
