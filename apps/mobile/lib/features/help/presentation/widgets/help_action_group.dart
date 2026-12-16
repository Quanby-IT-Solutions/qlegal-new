import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/settings/presentation/widgets/settings_group.dart';
import 'package:mobile/shared/widgets/widgets.dart';

class HelpActionItem {
  const HelpActionItem({
    required this.key,
    required this.title,
    required this.semanticLabel,
    required this.leadingIcon,
    required this.onTap,
    this.description,
  });

  final Key key;
  final String title;
  final String? description;
  final String semanticLabel;
  final Widget leadingIcon;

  /// What the row does. A [QAction] so a row that starts async work — opening a
  /// conversation — is a row the library can keep a second tap out of while it runs
  /// (`WN-297`). Null draws the row as unavailable, which is what a row whose work is
  /// already under way is.
  final QAction? onTap;
}

/// Grey grouped help cards (spec §4.16): `surfaceContainer`, radius 22, `#DCDCDC`
/// dividers — same surface as Settings via [GuardedSoftCard].
class HelpActionGroup extends StatelessWidget {
  const HelpActionGroup({super.key, required this.items});

  final List<HelpActionItem> items;

  // With chat off and no hotline there is nothing to offer, and an empty card would
  // read as something that failed to load (MQA-8 F1).
  @override
  Widget build(BuildContext context) => items.isEmpty
      ? const SizedBox.shrink()
      : GuardedSoftCard(
          padding: EdgeInsets.zero,
          child: Column(
            children: <Widget>[
              for (final (int index, HelpActionItem item)
                  in items.indexed) ...<Widget>[
                if (index > 0)
                  Divider(
                    height: AppSizing.borderWidth,
                    thickness: AppSizing.borderWidth,
                    color: Theme.of(context).colorScheme.outlineVariant,
                    indent: AppSpacing.huge,
                    endIndent: AppSpacing.md,
                  ),
                _HelpActionRow(item: item),
              ],
            ],
          ),
        );
}

class HelpSupportContinuation extends StatelessWidget {
  const HelpSupportContinuation({
    super.key,
    required this.label,
    required this.description,
  });

  final String label;
  final String description;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Row(
          children: <Widget>[
            Expanded(
              child: Semantics(
                header: true,
                child: Text(label, style: theme.textTheme.titleMedium),
              ),
            ),
            Icon(
              Icons.keyboard_arrow_down,
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ],
        ),
        const SizedBox(height: AppSpacing.xs),
        Text(
          description,
          style: theme.textTheme.bodySmall?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
      ],
    );
  }
}

class _HelpActionRow extends StatelessWidget {
  const _HelpActionRow({required this.item});

  final HelpActionItem item;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final bool stacked = MediaQuery.textScalerOf(context).scale(1) > 1.3;
    final Widget icon = DecoratedBox(
      decoration: BoxDecoration(
        color: theme.colorScheme.primaryContainer,
        borderRadius: AppRadius.controlAll,
      ),
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.xxs),
        child: IconTheme.merge(
          data: IconThemeData(
            size: AppSizing.iconSm,
            color: theme.colorScheme.primary,
          ),
          child: item.leadingIcon,
        ),
      ),
    );
    final Widget text = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        Text(
          item.title,
          style: theme.textTheme.labelLarge?.copyWith(
            fontWeight: FontWeight.w700,
          ),
        ),
        if (item.description != null) ...<Widget>[
          const SizedBox(height: AppSpacing.xxs),
          Text(
            item.description!,
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
        ],
      ],
    );
    final Widget chevron = Icon(
      Icons.chevron_right,
      size: AppSizing.iconMd,
      color: theme.colorScheme.onSurfaceVariant,
    );

    return Semantics(
      key: item.key,
      button: true,
      label: item.semanticLabel,
      excludeSemantics: true,
      child: QTapTarget(
        // **Once while it is opening** (`WN-297`). The chat row starts a conversation,
        // which is a request and a pushed screen — so a row tapped five times while the
        // first tap is still in flight is five of each. The guard is the library's, not
        // this screen's, because every row here could grow async work.
        child: QSingleTap(
          action: item.onTap,
          builder: (BuildContext context, VoidCallback? activate) => InkWell(
            onTap: activate,
            child: Padding(
              padding: const EdgeInsets.all(AppSpacing.sm),
              // Filling the row when stacked (MQA-8 F2): [QTapTarget] centres its child, so
              // a column only as wide as a short question ("What is a jurat?") sat
              // indented and took taps only over its text.
              child: stacked
                  ? Align(
                      alignment: AlignmentDirectional.topStart,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          icon,
                          const SizedBox(height: AppSpacing.xs),
                          text,
                          const SizedBox(height: AppSpacing.xs),
                          chevron,
                        ],
                      ),
                    )
                  : Row(
                      children: <Widget>[
                        icon,
                        const SizedBox(width: AppSpacing.sm),
                        Expanded(child: text),
                        const SizedBox(width: AppSpacing.xs),
                        chevron,
                      ],
                    ),
            ),
          ),
        ),
      ),
    );
  }
}
