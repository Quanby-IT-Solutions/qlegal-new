import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/settings/domain/data_right.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Privacy and data-subject rights (SET-1, FR-SET-04, FR-SET-06, SEC-12).
class PrivacyScreen extends StatelessWidget {
  const PrivacyScreen({
    super.key,
    required this.onExercise,
    required this.onContact,
    required this.onEditLegalName,
    required this.onBack,
    required this.onWithdraw,
    this.consents,
    this.areRightsAvailable = false,
    this.areConsentsAvailable = false,
    this.receipt,
  });

  /// Runs a right. Erasure is confirmed first — see [DataRight.isDestructive].
  final void Function(DataRight right) onExercise;
  final VoidCallback onContact;
  final VoidCallback onEditLegalName;
  final VoidCallback onBack;

  /// Withdraws one consent row (BEN-3). Only ever called for a row the server has already
  /// marked [ConsentRecordSummary.isWithdrawable] — see [_ConsentCard].
  final void Function(ConsentRecordSummary consent) onWithdraw;

  final List<ConsentRecordSummary>? consents;

  /// Whether the data-rights transport exists. False today (Sec. 3.5 gap).
  final bool areRightsAvailable;
  final bool areConsentsAvailable;

  /// The last accepted request's receipt (FR-SET-04).
  final DataRightReceipt? receipt;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'settings',
      step: 'privacy',
      index: 1,
      count: 1,
      child: Material(
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: SingleChildScrollView(
            padding: AppLayout.pagePadding,
            child: QReadableWidth(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  QBackControl(label: l10n.commonBack, onPressed: onBack),
                  const SizedBox(height: AppSpacing.xs),
                  Semantics(
                    header: true,
                    child: Text(
                      l10n.setSectionPrivacy,
                      style: theme.textTheme.headlineMedium,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),

                  if (receipt != null) ...<Widget>[
                    _Receipt(receipt: receipt!),
                    const SizedBox(height: AppSpacing.md),
                  ],

                  // The consents ONB-7 recorded (SEC-08), each with its own withdraw
                  // control now (BEN-3) — the server decides per row, never the client.
                  if (areConsentsAvailable && consents != null) ...<Widget>[
                    for (final ConsentRecordSummary consent in consents!)
                      Padding(
                        padding: const EdgeInsets.only(bottom: AppSpacing.xs),
                        child: _ConsentCard(
                          consent: consent,
                          onWithdraw: () => onWithdraw(consent),
                        ),
                      ),
                    const SizedBox(height: AppSpacing.md),
                  ] else ...<Widget>[
                    // **Not an empty list.** An empty consent list renders as "you have
                    // agreed to nothing", which is false and is exactly the reassuring lie a
                    // privacy screen must never tell.
                    QGuidanceSlot(message: l10n.setConsentsUnavailable),
                    const SizedBox(height: AppSpacing.md),
                  ],

                  Semantics(
                    header: true,
                    child: Text(
                      l10n.setRightsHeading,
                      style: theme.textTheme.titleMedium,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xs),

                  // Every right is listed whether or not the transport exists. The right
                  // exists under RA 10173 regardless of whether our button does, and hiding
                  // it would be the app deciding the user has fewer rights than they have.
                  for (final DataRight right in DataRight.values)
                    Padding(
                      padding: const EdgeInsets.only(bottom: AppSpacing.xs),
                      child: _RightCard(
                        right: right,
                        isAvailable: areRightsAvailable,
                        onExercise: () => onExercise(right),
                      ),
                    ),

                  if (!areRightsAvailable) ...<Widget>[
                    const SizedBox(height: AppSpacing.xs),
                    QGuidanceSlot(
                      title: l10n.setRightsUnavailableTitle,
                      message: l10n.setRightsUnavailableBody,
                      action: QButton.secondary(
                        label: l10n.setContact,
                        onPressed: onContact,
                        analyticsAction: 'privacy_contact_support',
                      ),
                    ),
                  ],

                  const SizedBox(height: AppSpacing.md),
                  // FR-SET-06 — the legal-name edit, with its warning attached to the
                  // control rather than discovered after the change.
                  QCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text(
                          l10n.setLegalNameEdit,
                          style: theme.textTheme.titleMedium,
                        ),
                        const SizedBox(height: AppSpacing.xxs),
                        Text(
                          l10n.setLegalNameWarning,
                          style: theme.textTheme.bodyMedium,
                        ),
                        const SizedBox(height: AppSpacing.xs),
                        QButton.secondary(
                          label: l10n.setLegalNameEdit,
                          onPressed: onEditLegalName,
                          analyticsAction: 'privacy_edit_legal_name',
                        ),
                      ],
                    ),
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

class _RightCard extends StatelessWidget {
  const _RightCard({
    required this.right,
    required this.isAvailable,
    required this.onExercise,
  });

  final DataRight right;
  final bool isAvailable;
  final VoidCallback onExercise;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String label = right.labelOf(l10n);
    final String consequence = right.consequenceOf(l10n);

    return QCard(
      semanticLabel: '$label. $consequence',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(label, style: theme.textTheme.titleMedium),
          const SizedBox(height: AppSpacing.xxs),
          // FR-SET-04's required plain consequence, on the card with the control it
          // describes — a consequence in a paragraph at the top of the screen is one the
          // user has scrolled past by the time they tap.
          Text(consequence, style: theme.textTheme.bodyMedium),
          const SizedBox(height: AppSpacing.xs),
          if (right.isDestructive)
            QButton.destructive(
              label: label,
              onPressed: isAvailable ? onExercise : null,
              disabledReason: isAvailable
                  ? null
                  : l10n.setRightsUnavailableTitle,
              analyticsAction: 'privacy_right_${right.name}',
            )
          else
            QButton.secondary(
              label: label,
              onPressed: isAvailable ? onExercise : null,
              disabledReason: isAvailable
                  ? null
                  : l10n.setRightsUnavailableTitle,
              analyticsAction: 'privacy_right_${right.name}',
            ),
        ],
      ),
    );
  }
}

/// One consent, with the withdraw control the server's own answer allows (BEN-3, SEC-08).
///
/// **Exactly one of three trailing states, decided by the server — never guessed here.**
/// Already withdrawn beats blocked beats withdrawable, because `withdrawnAt` is the
/// strongest fact available: a row the server marked withdrawn stays "Withdrawn on …" even
/// if it also happens to read as blocked (e.g. a notarization that started afterwards).
class _ConsentCard extends StatelessWidget {
  const _ConsentCard({required this.consent, required this.onWithdraw});

  final ConsentRecordSummary consent;

  /// Fires only from the Withdraw button, which only ever renders when
  /// [ConsentRecordSummary.isWithdrawable] is true.
  final VoidCallback onWithdraw;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String dateLine = l10n.setConsentRecordedOn(
      PhFormats.date(consent.agreedAt),
    );
    final DateTime? withdrawnAt = consent.withdrawnAt;
    final String? blockedReason = consent.blockedReason;

    final String? trailingLine = withdrawnAt != null
        ? l10n.setConsentWithdrawnOn(PhFormats.date(withdrawnAt))
        : (consent.isWithdrawable ? null : blockedReason);

    return QCard(
      semanticLabel: trailingLine == null
          ? '${consent.purpose}. $dateLine'
          : '${consent.purpose}. $dateLine. $trailingLine',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(consent.purpose, style: theme.textTheme.titleMedium),
          const SizedBox(height: AppSpacing.xxs),
          Text(
            dateLine,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
          if (withdrawnAt != null) ...<Widget>[
            const SizedBox(height: AppSpacing.xxs),
            Text(
              l10n.setConsentWithdrawnOn(PhFormats.date(withdrawnAt)),
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ] else if (consent.isWithdrawable) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            QButton.tertiary(
              label: l10n.setConsentWithdraw,
              onPressed: onWithdraw,
              analyticsAction: 'privacy_consent_withdraw',
            ),
          ] else if (blockedReason != null) ...<Widget>[
            const SizedBox(height: AppSpacing.xxs),
            Text(blockedReason, style: theme.textTheme.bodyMedium),
          ],
        ],
      ),
    );
  }
}

class _Receipt extends StatelessWidget {
  const _Receipt({required this.receipt});

  final DataRightReceipt receipt;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return Semantics(
      liveRegion: true,
      child: QCard(
        tone: QCardTone.tinted,
        semanticLabel:
            '${l10n.setReceiptTitle}. ${l10n.setReceiptBody(receipt.reference)}',
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(
              l10n.setReceiptTitle,
              style: theme.textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.w600,
              ),
            ),
            const SizedBox(height: AppSpacing.xxs),
            // Selectable: a reference a person has to quote back is a reference they need
            // to be able to copy, not retype from a screenshot.
            SelectableText(
              l10n.setReceiptBody(receipt.reference),
              style: theme.textTheme.bodyMedium,
            ),
          ],
        ),
      ),
    );
  }
}
