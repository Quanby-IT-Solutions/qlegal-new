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

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return QCard(
      padding: const EdgeInsets.all(12),
      onTap: onTap,
      semanticLabel: semanticLabel,
      child: Row(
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
                Text(
                  title,
                  maxLines: titleMaxLines,
                  overflow: titleMaxLines == null
                      ? null
                      : TextOverflow.ellipsis,
                  style: theme.textTheme.titleSmall?.copyWith(
                    color: AppPalette.navy,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                if (detail != null)
                  Text(
                    detail!,
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: AppSemanticColors.textSecondary,
                    ),
                  ),
                const SizedBox(height: 2),
                Wrap(
                  spacing: 8,
                  runSpacing: 4,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: <Widget>[
                    if (statusLabel != null)
                      QStatusBadge(
                        label: statusLabel!,
                        tone: statusTone,
                        icon: statusIcon,
                        wordSafe: true,
                      ),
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
            ),
          ),
          trailing ??
              const Icon(
                Icons.chevron_right,
                size: AppSizing.iconSm,
                color: AppPalette.royalBlue,
              ),
        ],
      ),
    );
  }
}
