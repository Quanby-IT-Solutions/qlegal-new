import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// One destination on the meeting's bottom bar.
class SessionTab {
  const SessionTab({
    required this.key,
    required this.icon,
    required this.label,
    required this.spokenLabel,
    required this.onPressed,
    this.isActive = false,
    this.badge = 0,
    this.badgeColor,
    this.glyph,
  });

  final Key key;

  /// A [QIcons] asset.
  final String icon;

  /// The short word under the icon.
  final String label;

  /// What a screen reader says, and the long-press tooltip.
  final String spokenLabel;

  /// Null draws the tab disabled.
  final VoidCallback? onPressed;
  final bool isActive;
  final int badge;

  /// Web's badge colour for this tab; amber when not named.
  final Color? badgeColor;

  /// Drawn instead of [icon] where the brand set has no matching mark.
  final IconData? glyph;
}

/// The web compact meeting's bottom bar: Docs, Chat, People, Sign, More.
class SessionTabBar extends StatelessWidget {
  const SessionTabBar({super.key, required this.tabs});

  final List<SessionTab> tabs;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return DecoratedBox(
      key: const Key('session-tab-bar'),
      decoration: BoxDecoration(
        color: theme.colorScheme.surfaceContainerLowest,
        border: Border(
          top: BorderSide(color: theme.colorScheme.outlineVariant),
        ),
      ),
      child: Row(
        children: <Widget>[
          for (final SessionTab tab in tabs)
            Expanded(child: _item(context, theme, tab)),
        ],
      ),
    );
  }

  Widget _item(BuildContext context, ThemeData theme, SessionTab tab) {
    final bool enabled = tab.onPressed != null;
    final Color ink = tab.isActive
        ? theme.colorScheme.primary
        : theme.colorScheme.onSurfaceVariant.withValues(
            alpha: enabled ? 1 : 0.4,
          );
    return Semantics(
      key: tab.key,
      label: tab.spokenLabel,
      button: true,
      enabled: enabled,
      selected: tab.isActive,
      excludeSemantics: true,
      onTap: tab.onPressed,
      child: Tooltip(
        message: tab.spokenLabel,
        child: InkWell(
          onTap: tab.onPressed,
          child: ConstrainedBox(
            constraints: const BoxConstraints(
              minHeight: AppSizing.minTouchTarget,
            ),
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: AppSpacing.xxs),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  DecoratedBox(
                    decoration: BoxDecoration(
                      color: tab.isActive
                          ? theme.colorScheme.primary.withValues(alpha: 0.1)
                          : null,
                      borderRadius: AppRadius.pillAll,
                    ),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(
                        horizontal: AppSpacing.sm,
                      ),
                      child: Badge(
                        isLabelVisible: tab.badge > 0,
                        backgroundColor:
                            tab.badgeColor ?? context.semanticColors.warning,
                        textColor: tab.badgeColor == null
                            ? context.semanticColors.onWarning
                            : theme.colorScheme.onPrimary,
                        label: Text('${tab.badge}'),
                        child: tab.glyph == null
                            ? QIcon(
                                tab.icon,
                                size: AppSizing.iconMd,
                                color: ink,
                              )
                            : Icon(
                                tab.glyph,
                                size: AppSizing.iconMd,
                                color: ink,
                              ),
                      ),
                    ),
                  ),
                  // Five share the width, so large text shrinks a word
                  // rather than splitting it.
                  QWordSafeText(
                    tab.label,
                    textAlign: TextAlign.center,
                    style: theme.textTheme.labelSmall?.copyWith(color: ink),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
