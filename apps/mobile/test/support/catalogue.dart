import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Reads a catalogue straight from its ARB file.
///
/// The generated `AppL10n` exposes one getter per message and no way to enumerate them,
/// so a test that wants to put *every* string through a layout has to read the source. The
/// two are proven equivalent by `catalogue_test.dart`, which resolves a sample through the
/// delegate and compares against these values.
Map<String, String> readCatalogue(String arbFileName) {
  final File file = File('lib/core/l10n/arb/$arbFileName');
  final Map<String, dynamic> raw =
      jsonDecode(file.readAsStringSync()) as Map<String, dynamic>;
  return <String, String>{
    for (final MapEntry<String, dynamic> entry in raw.entries)
      if (!entry.key.startsWith('@')) entry.key: entry.value as String,
  };
}

/// Every message rendered through the containers most likely to clip it.
///
/// AC-A-13 asks for zero truncation "on any screen at 200% font scale". No screens exist
/// yet — LOC-1 lands before ONB-1 by design — so the closest honest equivalent is every
/// string in the catalogue against every FND-1 component that will carry one: a
/// full-width button label, a list-row title with its description, and body copy. Those
/// are the three shapes where a long Filipino string actually breaks a layout.
///
/// Per-screen AC-A-13 evidence accrues as screens land; QA-2 owns that row.
class CatalogueGallery extends StatelessWidget {
  const CatalogueGallery({super.key, required this.messages});

  final Map<String, String> messages;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        for (final MapEntry<String, String> entry
            in messages.entries) ...<Widget>[
          Text(entry.value, style: theme.textTheme.bodyMedium),
          const SizedBox(height: AppSpacing.xs),
          QButton.primary(label: entry.value, onPressed: _noop),
          const SizedBox(height: AppSpacing.xs),
          QOptionTile(
            title: entry.value,
            description: entry.value,
            icon: Icons.description_outlined,
            semanticLabel: entry.value,
            onTap: _noop,
          ),
          const SizedBox(height: AppSpacing.md),
        ],
      ],
    );
  }

  static void _noop() {}
}

/// The four Annex A-2 navigation labels, in the navigation bar itself.
///
/// Split out because the bar is the one component whose fit depends on all four labels at
/// once — the WN-012 finding.
class CatalogueNavBar extends StatelessWidget {
  const CatalogueNavBar({super.key, required this.messages});

  final Map<String, String> messages;

  @override
  Widget build(BuildContext context) {
    return QNavBar(
      selectedIndex: 0,
      onDestinationSelected: (int _) {},
      destinations: <QNavDestination>[
        QNavDestination(
          label: messages['navHome']!,
          icon: Icons.home_outlined,
          selectedIcon: Icons.home,
          routeName: 'home',
        ),
        QNavDestination(
          label: messages['navDocuments']!,
          icon: Icons.description_outlined,
          selectedIcon: Icons.description,
          routeName: 'documents',
        ),
        QNavDestination(
          label: messages['navNotifications']!,
          icon: Icons.notifications_outlined,
          selectedIcon: Icons.notifications,
          routeName: 'notifications',
        ),
        QNavDestination(
          label: messages['navHelp']!,
          icon: Icons.help_outline,
          selectedIcon: Icons.help,
          routeName: 'help',
        ),
      ],
    );
  }
}
