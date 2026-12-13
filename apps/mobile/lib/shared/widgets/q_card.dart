import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_single_tap.dart';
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
    this.guardsRepeatTaps = true,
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
  ///
  /// **A [QAction], so a card is as hard to spam as a button.** `QButton` has run its
  /// action through [QSingleTap] since that widget was written; a tappable card was a bare
  /// `InkWell`, and a card *is* a control — Home's Messages card pushes a conversation,
  /// its document rows open a document, the first-notarization hero starts a request.
  /// Three fast taps ran all three three times, which is a stack of identical screens for
  /// the user and three requests for whoever is at the other end (the same defect
  /// `WN-297` fixed on the Help screen's chat row, one widget lower down).
  ///
  /// A synchronous `onTap` is unaffected: it has already finished when it returns, so
  /// there is no window to guard.
  final QAction? onTap;

  /// Whether this card refuses a second tap while [onTap] is still running.
  ///
  /// **Set to false only by a screen that owns a better guard** — and one screen does.
  /// `WN-291`: the add-a-document tiles hand off to the OS picker, which runs in another
  /// activity and sometimes never answers (the activity recreated under memory pressure,
  /// the plugin's `pendingResult` dropped). [QSingleTap] releases on the action's
  /// `Future`, so an action that never answers holds the control for ever — which is the
  /// reported bug, not a fix for it: "when i choose from files again its not working".
  /// That screen's own `_busy` gate clears on an app-lifecycle resume, so leaving the
  /// picker and coming back releases it. A second guard here could only take that away.
  ///
  /// Everywhere else the default stands: an action that answers is one the library can
  /// keep a second tap out of.
  final bool guardsRepeatTaps;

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

    // Web's flat white card has a hairline. Painted over the content rather than set on
    // the decoration, which `Ink` would inset the content by.
    final Widget themedContent = tone == QCardTone.surface
        ? DecoratedBox(
            position: DecorationPosition.foreground,
            decoration: BoxDecoration(
              border: Border.all(color: theme.colorScheme.outlineVariant),
              borderRadius: AppRadius.cardAll,
            ),
            child: content,
          )
        : tone == QCardTone.hero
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
            child: QSingleTap(
              // Null hands the builder the raw action: no hold, and the screen's own
              // guard is what decides whether the tap is accepted.
              action: guardsRepeatTaps ? onTap : null,
              builder: (BuildContext context, VoidCallback? activate) => InkWell(
                onTap: guardsRepeatTaps ? activate : () => onTap?.call(),
                borderRadius: AppRadius.cardAll,
                // **The row that was pressed says it is working.** A tap that opens
                // something takes a moment, and a card has no loading state of its
                // own — so the user got nothing back and pressed it again ("i dont
                // see any ui or something after i press").
                //
                // Dimmed rather than spinning: an indeterminate indicator animates
                // for as long as it exists, which is a ticker on every list in the
                // app and a `pumpAndSettle` that never returns in any test waiting on
                // one. Dimmed rather than greyed-out, because a disabled control says
                // "you cannot" and this one says "I am doing it".
                child: AnimatedOpacity(
                  opacity: QTapBusy.of(context)
                      ? AppOpacity.working
                      : AppOpacity.full,
                  duration: AppMotion.fast,
                  child: Ink(decoration: decoration, child: themedContent),
                ),
              ),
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
