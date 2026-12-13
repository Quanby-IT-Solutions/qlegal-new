import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_card.dart';

/// The single-choice list row used by Annex A screen 3 ("What would you like to do
/// today?") and Annex A-2 screen 2 ("I already have my document").
///
/// A row is one whole target, not an icon plus a chevron plus a label competing for the
/// same tap (SF-10, SF-12 — one task per screen, one action per row).
///
/// **Reflows rather than shrinks (SF-03).** A row that keeps its icon, two lines of text
/// and a status badge side by side overflows on the smallest supported screen somewhere
/// between 100% and 150% font scale. SF-03 requires layouts to "reflow and scroll rather
/// than shrink text", so past [_reflowTextScale] the trailing element moves below the
/// text instead of competing with it for the same horizontal space.
class QOptionTile extends StatelessWidget {
  const QOptionTile({
    super.key,
    required this.title,
    required this.onTap,
    required this.semanticLabel,
    this.description,
    this.icon,
    this.leadingIcon,
    this.trailing,
    this.compact = false,
    this.selected = false,
  }) : assert(title != '', 'An option needs a name.');

  /// The scale past which the row stacks instead of running side by side.
  ///
  /// 1.3 rather than 1.5: the failure is a function of label length as well as scale, and
  /// the longest strings in the Copy Deck overflow before the 150% evidence step.
  static const double _reflowTextScale = 1.3;

  /// The choice, from the LOC-1 catalogue.
  final String title;

  /// Optional second line explaining the choice.
  final String? description;

  /// Optional leading icon. Always paired with [title] — never alone (DES-27).
  final IconData? icon;

  /// A leading icon that is not a Material glyph — `QIcon`, for the domain set (`WN-136`).
  ///
  /// Separate from [icon] rather than replacing it: most rows in this app lead with a
  /// platform glyph and should keep doing so, and a single `Widget` parameter would invite
  /// arbitrary widgets into a slot whose size and colour this row controls.
  final Widget? leadingIcon;

  /// Defaults to a forward chevron; pass a [QStatusBadge] or similar to replace it.
  final Widget? trailing;

  /// Uses the same accessible target and semantics with tighter visual rhythm.
  /// Intended for dense, reference-led menus where several choices must remain visible.
  final bool compact;

  final VoidCallback onTap;

  /// Web's picked radio card: a primary border over a faint primary wash.
  final bool selected;

  /// What the row announces as a single node — usually title plus description, so the
  /// screen reader does not read four fragments per row (SF-30).
  final String semanticLabel;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final bool stacked =
        MediaQuery.textScalerOf(context).scale(1) > _reflowTextScale;

    final Widget text = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        Text(
          title,
          style: compact
              ? theme.textTheme.labelLarge?.copyWith(
                  fontWeight: FontWeight.w700,
                )
              : theme.textTheme.titleMedium,
        ),
        if (description != null) ...<Widget>[
          const SizedBox(height: AppSpacing.xxs),
          Text(
            description!,
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
        ],
      ],
    );

    // One container for both kinds, so a domain icon and a platform glyph are the same
    // size, tint and tile — the difference between them is what they depict, and nothing
    // else (`WN-136`).
    final Widget? glyph = leadingIcon ?? (icon == null ? null : Icon(icon));
    final Widget? leading = glyph == null
        ? null
        : DecoratedBox(
            decoration: BoxDecoration(
              color: theme.colorScheme.primaryContainer,
              borderRadius: AppRadius.mdAll,
            ),
            child: Padding(
              padding: EdgeInsets.all(compact ? AppSpacing.xxs : AppSpacing.xs),
              child: IconTheme.merge(
                data: IconThemeData(
                  size: compact ? AppSizing.iconSm : AppSizing.iconMd,
                  color: theme.colorScheme.primary,
                ),
                child: glyph,
              ),
            ),
          );

    final Widget end =
        trailing ??
        Icon(
          Icons.chevron_right,
          size: AppSizing.iconMd,
          color: theme.colorScheme.onSurfaceVariant,
        );

    final Widget card = QCard(
      onTap: onTap,
      semanticLabel: semanticLabel,
      padding: EdgeInsets.all(compact ? AppSpacing.sm : AppSpacing.md),
      child: stacked
          ? Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                if (leading != null) ...<Widget>[
                  leading,
                  const SizedBox(height: AppSpacing.sm),
                ],
                text,
                const SizedBox(height: AppSpacing.sm),
                Align(alignment: Alignment.centerLeft, child: end),
              ],
            )
          : Row(
              children: <Widget>[
                if (leading != null) ...<Widget>[
                  leading,
                  SizedBox(width: compact ? AppSpacing.sm : AppSpacing.md),
                ],
                Expanded(child: text),
                const SizedBox(width: AppSpacing.xs),
                end,
              ],
            ),
    );
    if (!selected) return card;
    return DecoratedBox(
      position: DecorationPosition.foreground,
      decoration: BoxDecoration(
        color: theme.colorScheme.primary.withValues(alpha: 0.05),
        border: Border.all(color: theme.colorScheme.primary, width: 2),
        borderRadius: AppRadius.cardAll,
      ),
      child: card,
    );
  }
}
