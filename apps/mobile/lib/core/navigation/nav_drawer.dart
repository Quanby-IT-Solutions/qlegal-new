import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';

/// Lets the screen header open the shell's drawer. Absent outside the shell, so a screen
/// shown on its own draws no menu button.
class QNavDrawerScope extends InheritedWidget {
  const QNavDrawerScope({super.key, required this.open, required super.child});

  final VoidCallback open;

  static QNavDrawerScope? maybeOf(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<QNavDrawerScope>();

  @override
  bool updateShouldNotify(QNavDrawerScope oldWidget) => false;
}

class QNavDrawerItem {
  const QNavDrawerItem({
    required this.label,
    required this.icon,
    required this.onTap,
    this.selected = false,
    this.badge = 0,
  });

  final String label;
  final IconData icon;
  final VoidCallback onTap;
  final bool selected;
  final int badge;
}

class QNavDrawerSection {
  const QNavDrawerSection(this.title, this.items);

  final String title;
  final List<QNavDrawerItem> items;
}

/// The web portal's mobile menu: brand and portal name, titled sections split by
/// hairlines, and the open page filled solid.
class QNavDrawer extends StatelessWidget {
  const QNavDrawer({
    super.key,
    required this.portalLabel,
    required this.sections,
  });

  final String portalLabel;
  final List<QNavDrawerSection> sections;

  static const double _width = 288;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return Drawer(
      width: _width,
      backgroundColor: theme.colorScheme.surfaceContainerLowest,
      shape: const RoundedRectangleBorder(),
      child: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(AppSpacing.md),
          children: <Widget>[
            Row(
              children: <Widget>[
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      QBrandLockup(
                        height: AppSizing.iconLg,
                        semantics: QImageSemantics.informative(l10n.appTitle),
                      ),
                      Text(
                        portalLabel,
                        style: theme.textTheme.labelSmall?.copyWith(
                          color: theme.colorScheme.primary,
                        ),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  key: const Key('nav-drawer-close'),
                  tooltip: MaterialLocalizations.of(context).closeButtonTooltip,
                  onPressed: () => Navigator.of(context).pop(),
                  icon: const Icon(Icons.close),
                ),
              ],
            ),
            for (final QNavDrawerSection section in sections) ...<Widget>[
              const Divider(),
              Padding(
                padding: const EdgeInsets.all(AppSpacing.xs),
                child: Text(
                  section.title.toUpperCase(),
                  style: theme.textTheme.labelSmall?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                    letterSpacing: 1.2,
                  ),
                ),
              ),
              for (final QNavDrawerItem item in section.items)
                Padding(
                  padding: const EdgeInsets.only(bottom: AppSpacing.xxs),
                  child: ListTile(
                    selected: item.selected,
                    selectedTileColor: theme.colorScheme.primary,
                    selectedColor: theme.colorScheme.onPrimary,
                    iconColor: theme.colorScheme.onSurface,
                    textColor: theme.colorScheme.onSurface,
                    leading: Icon(item.icon, size: AppSizing.iconSm),
                    title: Text(
                      item.label,
                      style: theme.textTheme.labelLarge?.copyWith(
                        color: item.selected
                            ? theme.colorScheme.onPrimary
                            : theme.colorScheme.onSurface,
                      ),
                    ),
                    trailing: item.badge > 0
                        ? Badge.count(count: item.badge)
                        : null,
                    onTap: () {
                      Navigator.of(context).pop();
                      item.onTap();
                    },
                  ),
                ),
            ],
          ],
        ),
      ),
    );
  }
}
