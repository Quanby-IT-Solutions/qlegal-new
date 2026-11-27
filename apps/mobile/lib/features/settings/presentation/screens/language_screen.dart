import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Language selection (SET-1, FR-SET-02, SF-16).
///
/// A thin caller of LOC-1's `setLocale`. The engine is LOC-1's and the shipped locale set
/// awaits Annex E open item #10 — this screen renders whatever `selectableLocales` offers,
/// so answering #10 changes no code here.
class LanguageScreen extends StatelessWidget {
  const LanguageScreen({
    super.key,
    required this.locales,
    required this.selected,
    required this.onSelect,
    required this.onBack,
    required this.nameOf,
  });

  final List<Locale> locales;
  final Locale selected;
  final void Function(Locale locale) onSelect;
  final VoidCallback onBack;

  /// A language's name **in that language** — "Filipino", not "Tagalog (Philippines)".
  /// Someone looking for their own language recognises its own name first.
  final String Function(Locale locale) nameOf;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'settings',
      step: 'language',
      index: 1,
      count: 1,
      child: Material(
        key: const Key('settings-detail-viewport'),
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: SingleChildScrollView(
            key: const Key('settings-detail-scroll'),
            // The bottom inset as end padding, as Settings has had since MQA-2 F4: the help
            // pill is drawn over pushed screens, and at 200% it covered the last control
            // with no scroll left to clear it (MQA-9, 10/29).
            padding:
                AppLayout.pagePadding +
                EdgeInsets.only(bottom: MediaQuery.paddingOf(context).bottom),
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
                      l10n.setLanguageChoose,
                      style: theme.textTheme.headlineMedium,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Text(
                    l10n.setLanguageApplies,
                    style: theme.textTheme.bodyMedium,
                  ),
                  const SizedBox(height: AppSpacing.md),
                  Column(
                    key: const Key('language-options-group'),
                    children: <Widget>[
                      for (final Locale locale in locales)
                        Padding(
                          padding: const EdgeInsets.only(bottom: AppSpacing.xs),
                          child: QOptionTile(
                            title: nameOf(locale),
                            onTap: () => onSelect(locale),
                            // Selection is announced in words as well as drawn as a tick.
                            semanticLabel: locale == selected
                                ? '${nameOf(locale)}. ${l10n.commonSelected}'
                                : nameOf(locale),
                            icon: locale == selected ? Icons.check : null,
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
