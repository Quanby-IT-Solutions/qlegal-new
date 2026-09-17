import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';

/// One line of a [QCheckmarkList].
@immutable
class QCheckmarkItem {
  const QCheckmarkItem({
    required this.text,
    this.detail,
    this.state = QCheckmarkState.done,
  }) : assert(text != '', 'A guidance line must say something.'),
       assert(
         detail != '',
         'An empty detail is a blank line, not a second sentence. Omit it instead.',
       );

  /// The guidance line, verbatim from the Copy Deck (DES-33 makes annex copy verbatim).
  final String text;

  /// The instruction beneath the line, when the annex states one.
  ///
  /// The board writes screen 8's tips as a short claim — "Full ID visible" — with the
  /// thing to do under it. Both halves are one statement: a screen reader gets them as a
  /// single node, because "Full ID visible" read alone is a status, not advice.
  final String? detail;

  final QCheckmarkState state;
}

/// What a line's mark means.
///
/// SF-07 forbids conveying information by colour alone, so each state carries a
/// *different icon shape* as well as a different colour. In a greyscale render the three
/// states remain distinguishable by mark, which is what the AC-A-03 greyscale evidence
/// has to show.
enum QCheckmarkState {
  /// Satisfied, or a piece of guidance to follow — the Annex A screen-8 tick.
  done,

  /// Not yet satisfied.
  pending,

  /// Explicitly wrong — "Avoid glare and shadows" rendered as a prohibition.
  blocked,
}

/// The checkmark guidance list (DES-25).
///
/// DES-25 requires these to be "reproduced exactly as in Annex A in structure,
/// iconography and tone": a vertical list, one line each, a leading mark, no bullet
/// characters, no numbering, body-size text.
class QCheckmarkList extends StatelessWidget {
  const QCheckmarkList({
    super.key,
    required this.items,
    this.semanticsLabel,
    this.dividers = false,
    this.badged = false,
  });

  final List<QCheckmarkItem> items;

  /// Announced before the list, so the screen reader introduces the group rather than
  /// reading loose sentences ("Tips for a good photo: …").
  final String? semanticsLabel;

  /// Hairlines between rows, as the annex draws the screen-8 card.
  ///
  /// Opt-in: a divider says "these are separate entries", which is right for two-line
  /// rows inside a card and wrong for a tight run of one-line ticks.
  final bool dividers;

  /// Sets each mark in a tinted disc, as the annex draws the screen-8 card.
  ///
  /// **Opt-in, and the shape is untouched by it.** SF-07 is satisfied by the mark's
  /// *shape* differing per state, and the disc is a background behind that shape — it
  /// adds emphasis without becoming the thing that carries the meaning, so the greyscale
  /// evidence for every screen already using this list still holds.
  final bool badged;

  @override
  Widget build(BuildContext context) {
    assert(
      items.isNotEmpty,
      'An empty guidance list is a layout gap, not a list.',
    );
    final ThemeData theme = Theme.of(context);

    final Widget list = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        for (int index = 0; index < items.length; index++) ...<Widget>[
          if (dividers && index > 0)
            Divider(
              height: AppSpacing.md,
              thickness: AppSizing.borderWidth,
              color: theme.colorScheme.outlineVariant,
            ),
          Padding(
            // No trailing gap under the last row: inside a card it reads as the card
            // being padded twice.
            padding: index == items.length - 1
                ? EdgeInsets.zero
                : const EdgeInsets.only(bottom: AppSpacing.sm),
            // One node per row: the claim and the instruction under it are a single
            // statement, and read apart the claim sounds like a report on the photo the
            // user has not taken yet.
            child: Semantics(
              container: true,
              label: items[index].detail == null
                  ? items[index].text
                  : '${items[index].text}. ${items[index].detail}',
              excludeSemantics: true,
              child: _Row(item: items[index], badged: badged),
            ),
          ),
        ],
      ],
    );

    if (semanticsLabel == null) return list;
    return Semantics(container: true, label: semanticsLabel, child: list);
  }

  static IconData iconFor(QCheckmarkState state) => _icon(state);

  static IconData _icon(QCheckmarkState state) {
    return switch (state) {
      QCheckmarkState.done => Icons.check_circle,
      QCheckmarkState.pending => Icons.radio_button_unchecked,
      QCheckmarkState.blocked => Icons.cancel,
    };
  }

  static Color _color(QCheckmarkState state, BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return switch (state) {
      QCheckmarkState.done => context.semanticColors.success,
      QCheckmarkState.pending => theme.colorScheme.onSurfaceVariant,
      QCheckmarkState.blocked => theme.colorScheme.error,
    };
  }
}

/// One row: the mark, then the claim with its instruction beneath.
class _Row extends StatelessWidget {
  const _Row({required this.item, required this.badged});

  final QCheckmarkItem item;
  final bool badged;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    // Inside the disc a satisfied tick takes the container's own on-colour, which is what
    // the annex draws and what keeps the pair legible; the states that mean something has
    // gone wrong keep their colour, because a red cancel turning navy would be the one
    // change here that costs information.
    final Color color = badged && item.state == QCheckmarkState.done
        ? theme.colorScheme.onPrimaryContainer
        : QCheckmarkList._color(item.state, context);
    final Widget mark = Icon(
      QCheckmarkList._icon(item.state),
      size: AppSizing.iconSm,
      color: color,
    );

    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        if (badged)
          SizedBox.square(
            // Scales with the text beside it, so the disc does not become a dot next to
            // a three-line instruction at 200%.
            dimension: MediaQuery.textScalerOf(context).scale(AppSizing.iconLg),
            child: DecoratedBox(
              decoration: BoxDecoration(
                color: theme.colorScheme.primaryContainer,
                shape: BoxShape.circle,
              ),
              child: Center(child: mark),
            ),
          )
        else
          mark,
        const SizedBox(width: AppSpacing.sm),
        // Expanded, never a fixed-width box: at 200% scale a guidance line wraps
        // to three or four lines and must be allowed to (DES-20, SF-03).
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              Text(
                item.text,
                style: item.detail == null
                    ? theme.textTheme.bodyMedium
                    : theme.textTheme.titleSmall?.copyWith(
                        color: theme.colorScheme.secondary,
                      ),
              ),
              if (item.detail != null)
                Text(
                  item.detail!,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }
}
