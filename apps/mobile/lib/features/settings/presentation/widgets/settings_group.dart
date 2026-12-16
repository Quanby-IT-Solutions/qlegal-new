import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/settings/presentation/widgets/compact_settings_switch.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';
import 'package:mobile/core/a11y/semantics_defaults.dart';

class SettingsSectionHeading extends StatelessWidget {
  const SettingsSectionHeading(this.title, {super.key});

  final String title;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: AppSpacing.xs, left: AppSpacing.xs),
    child: Semantics(
      header: true,
      child: Text(title, style: Theme.of(context).textTheme.titleMedium),
    ),
  );
}

/// The grey grouping surface of the settings family (spec §1.1, §4.16): `surfaceContainer`,
/// radius 22, no border and no shadow. A tappable one keeps the app's tap guard
/// ([QSingleTap]) and the 48 dp target, as [QCard] does. [tinted] swaps the fill for the
/// active-row blue (an unread notification). Never around editable fields (§1.2).
class GuardedSoftCard extends StatelessWidget {
  const GuardedSoftCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(AppSpacing.md),
    this.onTap,
    this.semanticLabel,
    this.tinted = false,
  }) : assert(
         onTap == null || semanticLabel != null,
         'SF-30: a tappable card is a control and must carry a label.',
       );

  final Widget child;
  final EdgeInsetsGeometry padding;
  final QAction? onTap;
  final String? semanticLabel;
  final bool tinted;

  @override
  Widget build(BuildContext context) {
    final ColorScheme scheme = Theme.of(context).colorScheme;
    final Color fill = tinted
        ? scheme.primaryContainer
        : scheme.surfaceContainer;
    final Widget content = Padding(padding: padding, child: child);
    if (onTap == null) {
      return Material(
        color: fill,
        borderRadius: AppRadius.cardAll,
        clipBehavior: Clip.antiAlias,
        child: content,
      );
    }
    return Semantics(
      button: true,
      label: semanticLabel,
      excludeSemantics: true,
      child: QTapTarget(
        child: Material(
          color: fill,
          borderRadius: AppRadius.cardAll,
          clipBehavior: Clip.antiAlias,
          child: QSingleTap(
            action: onTap,
            builder: (BuildContext context, VoidCallback? activate) =>
                InkWell(onTap: activate, child: content),
          ),
        ),
      ),
    );
  }
}

class SettingsGroup extends StatelessWidget {
  const SettingsGroup({super.key, required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) => GuardedSoftCard(
    padding: EdgeInsets.zero,
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        for (int index = 0; index < children.length; index++) ...<Widget>[
          if (index > 0)
            Divider(
              height: AppSpacing.xs,
              color: Theme.of(context).colorScheme.outlineVariant,
            ),
          children[index],
        ],
      ],
    ),
  );
}

class SettingsNavigationRow extends StatelessWidget {
  const SettingsNavigationRow({
    super.key,
    required this.icon,
    required this.title,
    required this.onTap,
    this.subtitle,
  });

  final String icon;
  final String title;
  final String? subtitle;

  /// Null makes the row information only: no chevron, not announced as a button, and
  /// a tap does nothing (MQA-13 P, Language with one language).
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final bool stacked = MediaQuery.textScalerOf(context).scale(1) > 1.3;
    final Widget text = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Text(
          title,
          style: theme.textTheme.titleMedium?.copyWith(
            fontWeight: FontWeight.w600,
          ),
        ),
        if (subtitle != null) ...<Widget>[
          const SizedBox(height: AppSpacing.xxs),
          Text(
            subtitle!,
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
        ],
      ],
    );

    final bool leads = onTap != null;
    return Semantics(
      button: leads,
      label: QSemantics.spoken(<String?>[title, subtitle]),
      excludeSemantics: true,
      child: QTapTarget(
        child: Material(
          type: MaterialType.transparency,
          child: InkWell(
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.symmetric(
                horizontal: AppSpacing.md,
                vertical: AppSpacing.sm,
              ),
              // Full width when stacked (MQA-9 F3): [QTapTarget] centres its child, so a
              // column only as wide as a short title ("Language") sat indented, and the
              // row's tap area shrank to that width.
              child: stacked
                  ? Align(
                      alignment: AlignmentDirectional.topStart,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          SettingsRowIcon(icon),
                          const SizedBox(height: AppSpacing.xs),
                          text,
                          if (leads) ...<Widget>[
                            const SizedBox(height: AppSpacing.xs),
                            QIcon(
                              QIcons.next,
                              color: theme.colorScheme.onSurfaceVariant,
                            ),
                          ],
                        ],
                      ),
                    )
                  : Row(
                      children: <Widget>[
                        SettingsRowIcon(icon),
                        const SizedBox(width: AppSpacing.sm),
                        Expanded(child: text),
                        if (leads) ...<Widget>[
                          const SizedBox(width: AppSpacing.xs),
                          QIcon(
                            QIcons.next,
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                        ],
                      ],
                    ),
            ),
          ),
        ),
      ),
    );
  }
}

class SettingsRowIcon extends StatelessWidget {
  const SettingsRowIcon(this.icon, {super.key});

  final String icon;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return DecoratedBox(
      decoration: BoxDecoration(
        color: theme.colorScheme.primaryContainer,
        borderRadius: AppRadius.controlAll,
      ),
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.xs),
        child: QIcon(
          icon,
          size: AppSizing.iconMd,
          color: theme.colorScheme.primary,
        ),
      ),
    );
  }
}

class SettingsSwitchRow extends StatelessWidget {
  const SettingsSwitchRow({
    super.key,
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.value,
    required this.onChanged,
  });

  final String icon;
  final String title;
  final String subtitle;
  final bool value;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final bool stacked = MediaQuery.textScalerOf(context).scale(1) > 1.3;

    return Material(
      type: MaterialType.transparency,
      child: stacked
          ? Padding(
              padding: const EdgeInsets.all(AppSpacing.md),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  SettingsRowIcon(icon),
                  const SizedBox(height: AppSpacing.xs),
                  // NTF-19 finding 6: the visible words are read once, on the switch,
                  // instead of as two loose text nodes ahead of a switch with no name.
                  ExcludeSemantics(
                    child: QWordSafeText(
                      title,
                      style: theme.textTheme.titleMedium,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xxs),
                  ExcludeSemantics(
                    child: Text(
                      subtitle,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ),
                  MergeSemantics(
                    child: Semantics(
                      label: QSemantics.spoken(<String?>[title, subtitle]),
                      child: SwitchListTile.adaptive(
                        value: value,
                        onChanged: onChanged,
                        contentPadding: EdgeInsets.zero,
                        title: const SizedBox.shrink(),
                      ),
                    ),
                  ),
                ],
              ),
            )
          : CompactSettingsSwitch(
              title: title,
              subtitle: subtitle,
              value: value,
              onChanged: onChanged,
              leading: SettingsRowIcon(icon),
            ),
    );
  }
}
