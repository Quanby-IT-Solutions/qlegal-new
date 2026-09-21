import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';

/// One line of a [QCheckmarkList].
@immutable
class QCheckmarkItem {
  const QCheckmarkItem({required this.text, this.state = QCheckmarkState.done})
    : assert(text != '', 'A guidance line must say something.');

  /// The guidance line, verbatim from the Copy Deck (DES-33 makes annex copy verbatim).
  final String text;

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
  const QCheckmarkList({super.key, required this.items, this.semanticsLabel});

  final List<QCheckmarkItem> items;

  /// Announced before the list, so the screen reader introduces the group rather than
  /// reading loose sentences ("Tips for a good photo: …").
  final String? semanticsLabel;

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
        for (final QCheckmarkItem item in items)
          Padding(
            padding: const EdgeInsets.only(bottom: AppSpacing.sm),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Icon(
                  _icon(item.state),
                  size: AppSizing.iconSm,
                  color: _color(item.state, context),
                ),
                const SizedBox(width: AppSpacing.sm),
                // Expanded, never a fixed-width box: at 200% scale a guidance line wraps
                // to three or four lines and must be allowed to (DES-20, SF-03).
                Expanded(
                  child: Text(item.text, style: theme.textTheme.bodyMedium),
                ),
              ],
            ),
          ),
      ],
    );

    if (semanticsLabel == null) return list;
    return Semantics(container: true, label: semanticsLabel, child: list);
  }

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
