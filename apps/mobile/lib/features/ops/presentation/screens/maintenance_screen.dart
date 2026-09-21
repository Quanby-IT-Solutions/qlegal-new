import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_tokens.dart';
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
      child: Material(
        type: MaterialType.transparency,
        child: SafeArea(
          child: SingleChildScrollView(
            padding: AppLayout.pagePadding,
            child: QReadableWidth(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  // The proposed design places the Qee mascot here. Placeholder and blank,
                  // and decorative either way — a screen reader should reach the reassurance
                  // about documents, not a description of an owl.
                  const SizedBox(height: AppSpacing.xxl),
                  Semantics(
                    header: true,
                    child: Text(
                      l10n.opsMaintenanceTitle,
                      style: theme.textTheme.headlineMedium,
                      textAlign: TextAlign.center,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),
                  Text(
                    l10n.opsMaintenanceBody,
                    style: theme.textTheme.bodyLarge,
                    textAlign: TextAlign.center,
                  ),
                  if (operatorMessage != null &&
                      operatorMessage!.trim().isNotEmpty) ...<Widget>[
                    const SizedBox(height: AppSpacing.md),
                    Text(
                      operatorMessage!,
                      style: theme.textTheme.bodyMedium,
                      textAlign: TextAlign.center,
                    ),
                  ],
                  const SizedBox(height: AppSpacing.xl),

                  // FR-GEN-10 — "with support contact details". Not a link to a help screen
                  // the maintenance gate has already replaced: the number itself, here.
                  QCard(
                    semanticLabel:
                        '${l10n.opsMaintenanceUrgent}. '
                        '${_contactLine(l10n, contact)}',
                    onTap: contact.isConfigured ? onCall : null,
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Icon(
                          Icons.call_outlined,
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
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
                                _contactLine(l10n, contact),
                                style: theme.textTheme.bodyMedium,
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),

                  QButton.secondary(
                    label: l10n.opsTryAgain,
                    onPressed: isRetrying ? null : onRetry,
                    disabledReason: isRetrying
                        ? l10n.opsMaintenanceChecking
                        : null,
                    isLoading: isRetrying,
                    loadingLabel: l10n.opsMaintenanceChecking,
                    analyticsAction: 'maintenance_retry',
                  ),
                  const SizedBox(height: AppSpacing.xl),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// The line under "Need something urgently?".
///
/// **Says why, rather than going quiet.** `opsMaintenanceCall` is
/// "Call us: {hotline} · {hours}", and Annex E open item #9 leaves both empty in every
/// environment, production included — so this card rendered "Call us:  ·", a separator
/// with nothing on either side of it, on the screen for the person who needs help now.
/// Unlike the forced-update button this card has no `disabledReason` slot, so the
/// explanation belongs in the card itself.
String _contactLine(AppL10n l10n, SupportContact contact) => contact.isConfigured
    ? l10n.opsMaintenanceCall(contact.hotline, contact.hours)
    : l10n.opsCallNotSetUp;
