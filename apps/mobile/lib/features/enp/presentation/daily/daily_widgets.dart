import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_single_tap.dart';

/// A section heading with an optional trailing link ("View all"), 16/700 navy.
class DailySectionHeader extends StatelessWidget {
  const DailySectionHeader({
    super.key,
    required this.title,
    this.action,
    this.onAction,
  });

  final String title;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.only(top: AppSpacing.xl, bottom: AppSpacing.sm),
      child: Row(
        children: <Widget>[
          Expanded(
            child: Semantics(
              header: true,
              child: Text(
                title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: theme.textTheme.titleMedium?.copyWith(
                  color: AppPalette.navy,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ),
          if (action != null && onAction != null)
            TextButton(
              onPressed: onAction,
              child: Text(action!),
            ),
        ],
      ),
    );
  }
}

/// A white date block (36-40 dp, radius 12) for rows inside grey cards.
class DailyDateBlock extends StatelessWidget {
  const DailyDateBlock({super.key, required this.top, required this.bottom});

  final String top;
  final String bottom;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Container(
      width: 52,
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.xs),
      decoration: BoxDecoration(
        color: theme.colorScheme.surfaceContainerLowest,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(
              top,
              style: theme.textTheme.titleMedium?.copyWith(
                color: AppPalette.navy,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
          FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(
              bottom,
              style: theme.textTheme.labelSmall?.copyWith(
                color: AppPalette.royalBlue,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// A 48 dp round grey header button.
class DailyRoundButton extends StatelessWidget {
  const DailyRoundButton({
    super.key,
    required this.icon,
    required this.label,
    required this.onPressed,
  });

  final IconData icon;
  final String label;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: label,
    excludeSemantics: true,
    child: Material(
      color: Theme.of(context).colorScheme.surfaceContainer,
      shape: const CircleBorder(),
      child: InkWell(
        customBorder: const CircleBorder(),
        onTap: onPressed,
        child: SizedBox.square(
          dimension: AppSizing.minTouchTarget,
          child: Icon(icon, color: AppPalette.navy),
        ),
      ),
    ),
  );
}

/// A tinted notice (info / warning) used for banners and the practice status.
class DailyNotice extends StatelessWidget {
  const DailyNotice({
    super.key,
    required this.icon,
    required this.child,
    this.background,
    this.iconColor,
    this.onTap,
    this.semanticLabel,
  });

  final IconData icon;
  final Widget child;
  final Color? background;
  final Color? iconColor;
  final VoidCallback? onTap;
  final String? semanticLabel;

  @override
  Widget build(BuildContext context) {
    final Widget body = Padding(
      padding: const EdgeInsets.all(AppSpacing.md),
      child: Row(
        children: <Widget>[
          Icon(icon, color: iconColor ?? AppPalette.royalBlue),
          const SizedBox(width: AppSpacing.sm),
          Expanded(child: child),
          if (onTap != null)
            const Icon(
              Icons.chevron_right,
              size: AppSizing.iconSm,
              color: AppPalette.royalBlue,
            ),
        ],
      ),
    );
    return Material(
      color: background ?? Theme.of(context).colorScheme.surfaceContainer,
      borderRadius: AppRadius.cardAll,
      clipBehavior: Clip.antiAlias,
      child: onTap == null
          ? body
          : Semantics(
              button: true,
              label: semanticLabel,
              child: InkWell(onTap: onTap, child: body),
            ),
    );
  }
}

/// A grey card holding a list of rows split by hairlines. Unlike `QEntityRow` the rows are
/// bare, so a group reads as one card (mockups 02 and 03).
class DailyGroup extends StatelessWidget {
  const DailyGroup({super.key, required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Material(
      color: theme.colorScheme.surfaceContainer,
      borderRadius: AppRadius.cardAll,
      clipBehavior: Clip.antiAlias,
      child: Column(
        children: <Widget>[
          for (final (int i, Widget row) in children.indexed) ...<Widget>[
            if (i > 0)
              Divider(
                height: 1,
                thickness: 1,
                color: theme.colorScheme.outlineVariant,
              ),
            row,
          ],
        ],
      ),
    );
  }
}

/// One tappable row of a [DailyGroup]: a leading block, a column of content, a chevron or
/// a custom trailing widget.
class DailyRow extends StatelessWidget {
  const DailyRow({
    super.key,
    required this.leading,
    required this.child,
    required this.onTap,
    required this.semanticLabel,
    this.trailing,
  });

  final Widget leading;
  final Widget child;
  final QAction onTap;
  final String semanticLabel;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: semanticLabel,
    excludeSemantics: true,
    child: QSingleTap(
      action: onTap,
      builder: (BuildContext context, VoidCallback? tap) => InkWell(
        onTap: tap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(
            minHeight: AppSizing.minTouchTarget,
          ),
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.sm),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                leading,
                const SizedBox(width: AppSpacing.sm),
                Expanded(child: child),
                trailing ??
                    const Padding(
                      padding: EdgeInsets.only(top: AppSpacing.xs),
                      child: Icon(
                        Icons.chevron_right,
                        size: AppSizing.iconSm,
                        color: AppPalette.royalBlue,
                      ),
                    ),
              ],
            ),
          ),
        ),
      ),
    ),
  );
}
