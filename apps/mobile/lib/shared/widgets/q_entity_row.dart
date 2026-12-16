import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_card.dart';
import 'package:mobile/shared/widgets/q_single_tap.dart';
import 'package:mobile/shared/widgets/q_status_badge.dart';

/// One entity in a list: a tile, a title, a line of detail, status pills, a date and a
/// chevron.
///
/// Extracted from the client home's "recent transaction" row so the client and ENP lists
/// are one component. The default rendering is exactly what that row drew.
///
/// Set [embedded] to put the row inside a [QSoftGroup] without its own card chrome
/// (clean-layout day groups). Default stays a standalone [QCard] for existing callers.
class QEntityRow extends StatelessWidget {
  const QEntityRow({
    super.key,
    required this.title,
    required this.onTap,
    required this.semanticLabel,
    this.detail,
    this.statusLabel,
    this.statusTone = QStatusTone.neutral,
    this.statusIcon,
    this.stamp,
    this.leadingIcon = Icons.description_outlined,
    this.leading,
    this.pills = const <Widget>[],
    this.trailing,
    this.titleMaxLines,
    this.embedded = false,
    this.below,
    this.statusAfterTitle = false,
  });

  final String title;
  final QAction onTap;

  /// Announced in place of the row's separate nodes.
  final String semanticLabel;
  final String? detail;
  final String? statusLabel;
  final QStatusTone statusTone;
  final IconData? statusIcon;

  /// A date or time shown after the pills.
  final String? stamp;
  final IconData leadingIcon;

  /// Replaces the icon tile, for a date block or an avatar.
  final Widget? leading;

  /// Extra pills drawn after the status badge.
  final List<Widget> pills;

  /// Replaces the chevron.
  final Widget? trailing;
  final int? titleMaxLines;

  /// When true, draws as a bare padded row for [QSoftGroup] (no [QCard]).
  final bool embedded;

  /// Optional content under the main row (e.g. an inline primary action).
  final Widget? below;

  /// When true, the status badge sits on the title row (mockup 02); default keeps
  /// the client home order (badge under the detail line).
  final bool statusAfterTitle;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final Widget? statusBadge = statusLabel == null
        ? null
        : QStatusBadge(
            label: statusLabel!,
            tone: statusTone,
            icon: statusIcon,
            wordSafe: true,
          );
    final Widget titleText = Text(
      title,
      maxLines: titleMaxLines,
      overflow: titleMaxLines == null ? null : TextOverflow.ellipsis,
      style: theme.textTheme.titleSmall?.copyWith(
        color: AppPalette.navy,
        fontWeight: FontWeight.w700,
      ),
    );
    final Widget row = Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        leading ??
            Container(
              width: 36,
              height: 36,
              decoration: BoxDecoration(
                color: AppPalette.lightBlue,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Icon(leadingIcon, color: AppPalette.royalBlue),
            ),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              if (statusAfterTitle && statusBadge != null)
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Expanded(child: titleText),
                    const SizedBox(width: AppSpacing.xs),
                    statusBadge,
                  ],
                )
              else
                titleText,
              if (detail != null)
                Text(
                  detail!,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: AppSemanticColors.textSecondary,
                  ),
                ),
              if (!statusAfterTitle || pills.isNotEmpty || stamp != null) ...<
                Widget
              >[
                const SizedBox(height: 2),
                Wrap(
                  spacing: 8,
                  runSpacing: 4,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: <Widget>[
                    if (!statusAfterTitle && statusBadge != null) statusBadge,
                    ...pills,
                    if (stamp != null)
                      Text(
                        stamp!,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: AppSemanticColors.textSecondary,
                        ),
                      ),
                  ],
                ),
              ],
              if (below != null) ...<Widget>[
                const SizedBox(height: AppSpacing.xs),
                below!,
              ],
            ],
          ),
        ),
        trailing ??
            const Icon(
              Icons.chevron_right,
              size: AppSizing.iconSm,
              color: AppPalette.royalBlue,
            ),
      ],
    );

    if (!embedded) {
      return QCard(
        padding: const EdgeInsets.all(12),
        onTap: onTap,
        semanticLabel: semanticLabel,
        child: row,
      );
    }

    return Semantics(
      button: true,
      label: semanticLabel,
      excludeSemantics: true,
      child: Material(
        type: MaterialType.transparency,
        child: QSingleTap(
          action: onTap,
          builder: (BuildContext context, VoidCallback? activate) => InkWell(
            onTap: activate,
            child: Padding(
              padding: const EdgeInsets.all(AppSpacing.sm),
              child: row,
            ),
          ),
        ),
      ),
    );
  }
}
