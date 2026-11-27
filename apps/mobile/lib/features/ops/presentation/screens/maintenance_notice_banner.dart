import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/ops/data/maintenance_windows.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The advance notice of a planned outage (WIR-3, FR-GEN-10).
///
/// **A banner above the app, not a screen in front of it.** The user is not stopped —
/// nothing has happened yet — so the app stays entirely usable and the notice sits where it
/// can be read while they carry on. OPS-1's maintenance screen is the thing that stops
/// people, and when it is showing this is not.
class MaintenanceNoticeBanner extends StatelessWidget {
  const MaintenanceNoticeBanner({
    super.key,
    required this.window,
    required this.now,
  });

  final MaintenanceWindow window;

  /// Injected so the "has it passed?" decision is testable without waiting.
  final DateTime now;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    // Manila time, 12-hour, at both ends (NFR-LOC-02). A window with only a start tells
    // the user when to stop, not when they can come back.
    final String when = l10n.opsPlannedWindow(
      PhFormats.dateTime(window.startsAt),
      PhFormats.dateTime(window.endsAt),
    );

    return Semantics(
      liveRegion: true,
      // One node: what is happening, when, and the operator's own words. Three fragments
      // read separately is how a screen-reader user hears a time with no subject.
      label: QSemantics.spoken(<String>[
        l10n.opsPlannedTitle,
        when,
        if (window.message.isNotEmpty) window.message,
      ]),
      excludeSemantics: true,
      child: QCard(
        tone: QCardTone.tinted,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            QIcon(
              // An icon as well as the words — never colour alone (SF-07).
              QIcons.clock,
              color: theme.colorScheme.onSurfaceVariant,
            ),
            const SizedBox(width: AppSpacing.xs),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    l10n.opsPlannedTitle,
                    style: theme.textTheme.titleMedium,
                  ),
                  const SizedBox(height: AppSpacing.xxs),
                  Text(when, style: theme.textTheme.bodyMedium),
                  // The operator's own wording, shown as written. This app does not
                  // paraphrase an operational notice it did not author.
                  if (window.message.isNotEmpty) ...<Widget>[
                    const SizedBox(height: AppSpacing.xxs),
                    Text(window.message, style: theme.textTheme.bodyMedium),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
