import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The shipped light appearance contract (SET-1, FR-SET-01, DES-30).
///
/// The route remains available so Settings can state the active appearance honestly.
/// Dark and device-derived appearances are not approved, so this screen exposes neither
/// as a choice. The selected Light row stays actionable for API compatibility and can
/// only report [ThemeMode.light].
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
          child: KeyedSubtree(
            key: const Key('settings-detail-scroll'),
            child: SingleChildScrollView(
              primary: false,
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
                        QOptionTile(
                          title: l10n.setAppearanceLight,
                          onTap: () => onSelect(ThemeMode.light),
                          semanticLabel:
                              '${l10n.setAppearanceLight}. ${l10n.commonSelected}',
                          icon: Icons.check,
                          compact: true,
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
