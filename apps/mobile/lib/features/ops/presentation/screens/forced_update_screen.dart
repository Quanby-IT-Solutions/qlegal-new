import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/ops/presentation/screens/feature_gate.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The forced-update screen (OPS-1, NFR-REL-02).
///
/// The app is unusable below the minimum version — **and help stays reachable**, which the
/// criterion requires and which is the whole reason this is a screen rather than a
/// blocking dialog: a dialog has nothing behind it to reach.
class ForcedUpdateScreen extends StatelessWidget {
  const ForcedUpdateScreen({
    super.key,
    required this.contact,
    required this.onOpenStore,
    required this.onCall,
    this.storeUnavailable = false,
  });

  final SupportContact contact;
  final VoidCallback onOpenStore;
  final VoidCallback onCall;

  /// Set once opening the store has failed, so the fallback appears **after** the attempt
  /// rather than pre-emptively telling every user the button might not work.
  final bool storeUnavailable;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'ops',
      step: 'forced_update',
      index: 1,
      count: 1,
      child: OperationalStateViewport(
        icon: QIcons.warning,
        title: l10n.opsUpdateTitle,
        body: l10n.opsUpdateBody,
        primaryAction: QButton.primary(
          key: const Key('ops-primary-action'),
          label: l10n.opsUpdateAction,
          onPressed: onOpenStore,
          analyticsAction: 'forced_update_open_store',
        ),
        afterPrimary: <Widget>[
          if (storeUnavailable)
            Semantics(
              liveRegion: true,
              child: QCard(
                tone: QCardTone.neutral,
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    const QIcon(QIcons.error),
                    const SizedBox(width: AppSpacing.sm),
                    Expanded(
                      child: Text(
                        l10n.opsUpdateStoreUnavailable,
                        style: theme.textTheme.bodyMedium,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          Semantics(
            header: true,
            child: Text(
              l10n.opsUpdateHelpStillHere,
              style: theme.textTheme.titleMedium,
              textAlign: TextAlign.center,
            ),
          ),
          QButton.secondary(
            label: l10n.opsMaintenanceCall(contact.hotline, contact.hours),
            onPressed: contact.isConfigured ? onCall : null,
            disabledReason: contact.isConfigured
                ? null
                : l10n.opsUpdateStoreUnavailable,
            analyticsAction: 'forced_update_call',
          ),
        ],
      ),
    );
  }
}
