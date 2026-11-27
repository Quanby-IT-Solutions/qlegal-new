import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/ops/presentation/screens/feature_gate.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The maintenance screen (OPS-1, FR-GEN-10), from the proposed design.
class MaintenanceScreen extends StatelessWidget {
  const MaintenanceScreen({
    super.key,
    required this.contact,
    required this.onRetry,
    required this.onCall,
    this.operatorMessage,
    this.isRetrying = false,
  });

  /// FND-4's contact details — the criterion requires support details **on this screen**,
  /// and a second hotline constant is one that changes in one place and not the other.
  final SupportContact contact;

  final VoidCallback onRetry;
  final VoidCallback onCall;

  /// The operator's own words, when the server supplies them.
  ///
  /// Shown **in addition to** the approved copy, never instead of it. FR-GEN-10 requires
  /// the *approved* screen; a sentence typed into an admin form has been approved by
  /// nobody, and letting it replace the reassurance about documents being safe is how a
  /// terse operator note becomes the whole message a worried user reads.
  final String? operatorMessage;

  final bool isRetrying;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'ops',
      step: 'maintenance',
      index: 1,
      count: 1,
      child: OperationalStateViewport(
        icon: QIcons.trackStatus,
        title: l10n.opsMaintenanceTitle,
        body: l10n.opsMaintenanceBody,
        tone: QCardTone.tinted,
        bodyDetails: <Widget>[
          if (operatorMessage != null && operatorMessage!.trim().isNotEmpty)
            Text(operatorMessage!, style: theme.textTheme.bodyMedium),
        ],
        beforePrimary: <Widget>[
          // FR-GEN-10 requires the support details on the stop screen itself.
          QCard(
            semanticLabel:
                '${l10n.opsMaintenanceUrgent}. '
                '${l10n.opsMaintenanceCall(contact.hotline, contact.hours)}',
            onTap: contact.isConfigured ? onCall : null,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                QIcon(QIcons.phone, color: theme.colorScheme.onSurfaceVariant),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(
                        l10n.opsMaintenanceUrgent,
                        style: theme.textTheme.titleMedium,
                      ),
                      const SizedBox(height: AppSpacing.xxs),
                      Text(
                        l10n.opsMaintenanceCall(contact.hotline, contact.hours),
                        style: theme.textTheme.bodyMedium,
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ],
        primaryAction: isRetrying
            ? _RetryInProgress(label: l10n.opsMaintenanceChecking)
            : QButton.primary(
                key: const Key('ops-primary-action'),
                label: l10n.opsTryAgain,
                onPressed: onRetry,
                analyticsAction: 'maintenance_retry',
              ),
      ),
    );
  }
}

class _RetryInProgress extends StatelessWidget {
  const _RetryInProgress({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Semantics(
      key: const Key('ops-primary-action'),
      button: true,
      enabled: false,
      liveRegion: true,
      label: label,
      excludeSemantics: true,
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: AppSizing.actionHeight),
        child: QCard(
          tone: QCardTone.neutral,
          padding: const EdgeInsets.all(AppSpacing.md),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: <Widget>[
              SizedBox.square(
                dimension: AppSizing.iconSm,
                child: CircularProgressIndicator(
                  strokeWidth: AppSizing.borderWidthSelected,
                  color: theme.colorScheme.primary,
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
              Flexible(
                child: Text(
                  label,
                  style: theme.textTheme.labelLarge,
                  textAlign: TextAlign.center,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
