import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/settings/domain/data_right.dart';
import 'package:mobile/shared/widgets/widgets.dart';

class PrivacyDataSummary extends StatelessWidget {
  const PrivacyDataSummary({
    super.key,
    required this.areConsentsAvailable,
    this.consents,
    this.receipt,
    this.onWithdraw,
  });

  /// Withdraws one recorded consent (FR-SET-05).
  ///
  /// Null where withdrawal cannot be offered — the rights endpoint being unavailable is
  /// the usual case — which draws no control rather than one the server would refuse.
  final void Function(ConsentRecordSummary consent)? onWithdraw;

  final bool areConsentsAvailable;
  final List<ConsentRecordSummary>? consents;
  final DataRightReceipt? receipt;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        if (receipt != null) ...<Widget>[
          PrivacyReceipt(receipt: receipt!),
          const SizedBox(height: AppSpacing.md),
        ],
        if (areConsentsAvailable && consents != null) ...<Widget>[
          for (final ConsentRecordSummary consent in consents!)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.xs),
              child: QCard(
                semanticLabel:
                    '${consent.purpose}. '
                    '${l10n.setConsentRecordedOn(PhFormats.date(consent.agreedAt))}',
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(consent.purpose, style: theme.textTheme.titleMedium),
                    const SizedBox(height: AppSpacing.xxs),
                    Text(
                      l10n.setConsentRecordedOn(
                        PhFormats.date(consent.agreedAt),
                      ),
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                    if (onWithdraw != null) ...<Widget>[
                      const SizedBox(height: AppSpacing.xs),
                      QButton.secondary(
                        label: l10n.setConsentWithdraw,
                        onPressed: () => onWithdraw!(consent),
                        analyticsAction: 'privacy_withdraw_consent',
                      ),
                    ],
                  ],
                ),
              ),
            ),
          const SizedBox(height: AppSpacing.md),
        ] else ...<Widget>[
          QGuidanceSlot(message: l10n.setConsentsUnavailable),
          const SizedBox(height: AppSpacing.xs),
        ],
      ],
    );
  }
}

class PrivacyRightCard extends StatelessWidget {
  const PrivacyRightCard({
    super.key,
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

class PrivacyReceipt extends StatelessWidget {
  const PrivacyReceipt({super.key, required this.receipt});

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
