import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Light or dark, or whatever the device is doing (SET-1, FR-SET-01, DES-30).
///
/// **Built when the appearance became real, not before** (`WN-140`). While open item #11
/// was unanswered `darkAppearanceEnabled` was false, `setThemeMode` asserted rather than
/// no-opping, and no control was drawn — a switch that cannot switch is the defect SF-26
/// names, and `WN-089`, `WN-126` and `WN-132` are each a version of it. #11 was confirmed
/// on 2026-08-31, so the setting exists and now so does its control.
///
/// Mirrors `LanguageScreen` deliberately: the same tile, the same tick, the same spoken
/// selection. Two ways to choose one thing from a list, on adjacent rows of one screen, is
/// how a settings page stops feeling like one product.
class AppearanceScreen extends StatelessWidget {
  const AppearanceScreen({
    super.key,
    required this.selected,
    required this.onSelect,
    required this.onBack,
  });

  final ThemeMode selected;
  final void Function(ThemeMode mode) onSelect;
  final VoidCallback onBack;

  /// The order is deliberate: the default first, then the two explicit choices.
  static const List<ThemeMode> options = <ThemeMode>[
    ThemeMode.system,
    ThemeMode.light,
    ThemeMode.dark,
  ];

  String _labelOf(AppL10n l10n, ThemeMode mode) => switch (mode) {
    ThemeMode.system => l10n.setAppearanceSystem,
    ThemeMode.light => l10n.setAppearanceLight,
    ThemeMode.dark => l10n.setAppearanceDark,
  };

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'settings',
      step: 'appearance',
      index: 1,
      count: 1,
      child: Material(
        key: const Key('settings-detail-viewport'),
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: SingleChildScrollView(
            key: const Key('settings-detail-scroll'),
            padding: AppLayout.pagePadding,
            child: QReadableWidth(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  QBackControl(label: l10n.commonBack, onPressed: onBack),
                  const SizedBox(height: AppSpacing.xs),
                  Semantics(
                    key: const Key('settings-detail-header'),
                    header: true,
                    child: Text(
                      l10n.setAppearanceChoose,
                      style: theme.textTheme.headlineMedium,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Text(
                    l10n.setAppearanceApplies,
                    style: theme.textTheme.bodyMedium,
                  ),
                  const SizedBox(height: AppSpacing.md),
                  Column(
                    key: const Key('appearance-options-group'),
                    children: <Widget>[
                      for (final ThemeMode mode in options)
                        Padding(
                          padding: const EdgeInsets.only(bottom: AppSpacing.xs),
                          child: QOptionTile(
                            title: _labelOf(l10n, mode),
                            onTap: () => onSelect(mode),
                            semanticLabel: mode == selected
                                ? '${_labelOf(l10n, mode)}. ${l10n.commonSelected}'
                                : _labelOf(l10n, mode),
                            icon: mode == selected ? Icons.check : null,
                            compact: true,
                          ),
                        ),
                    ],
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
