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
      border: tone == QCardTone.neutral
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

    if (onTap == null) return surface;

    return Semantics(
      button: true,
      label: semanticLabel,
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
    );
  }
}
