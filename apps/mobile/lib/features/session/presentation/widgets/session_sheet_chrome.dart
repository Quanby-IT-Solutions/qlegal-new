import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The top of an in-session sheet, as the web's compact meeting draws it: a drag
/// handle, an icon chip, the title, and a close button where there is one to give.
class SessionSheetHeader extends StatelessWidget {
  const SessionSheetHeader({
    super.key,
    required this.icon,
    required this.title,
    this.onClose,
    this.closeTooltip,
    this.hasClose = false,
    this.showHandle = true,
  });

  /// A [QIcons] asset.
  final String icon;
  final String title;
  final VoidCallback? onClose;
  final String? closeTooltip;

  /// Keeps the close button drawn, disabled, while [onClose] is null.
  final bool hasClose;
  final bool showHandle;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        if (showHandle)
          ExcludeSemantics(
            child: Padding(
              padding: const EdgeInsets.only(top: AppSpacing.xs),
              child: Center(
                child: Container(
                  width: AppSpacing.xl,
                  height: AppSpacing.xxs,
                  decoration: BoxDecoration(
                    color: theme.colorScheme.outlineVariant,
                    borderRadius: AppRadius.pillAll,
                  ),
                ),
              ),
            ),
          ),
        ConstrainedBox(
          constraints: const BoxConstraints(
            minHeight: AppSizing.minTouchTarget,
          ),
          child: Padding(
            padding: const EdgeInsetsDirectional.only(
              start: AppSpacing.sm,
              end: AppSpacing.xs,
            ),
            child: Row(
              children: <Widget>[
                DecoratedBox(
                  decoration: BoxDecoration(
                    color: theme.colorScheme.primary.withValues(alpha: 0.1),
                    borderRadius: AppRadius.controlAll,
                  ),
                  child: Padding(
                    padding: const EdgeInsets.all(AppSpacing.xxs),
                    child: QIcon(
                      icon,
                      size: AppSizing.iconSm,
                      color: theme.colorScheme.primary,
                    ),
                  ),
                ),
                const SizedBox(width: AppSpacing.xs),
                Expanded(
                  child: Semantics(
                    header: true,
                    child: Text(title, style: theme.textTheme.titleMedium),
                  ),
                ),
                if (onClose != null || hasClose)
                  QTapTarget(
                    child: IconButton(
                      onPressed: onClose,
                      icon: const Icon(Icons.close),
                      tooltip: closeTooltip,
                    ),
                  ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
