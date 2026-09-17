import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/shared/widgets/widgets.dart';

class RequestFeeCard extends StatelessWidget {
  const RequestFeeCard({super.key, required this.fee});

  final FeeBreakdown fee;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QCard(
      tone: QCardTone.tinted,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Semantics(
            header: true,
            child: Text(
              l10n.reqQuoteFeesTitle,
              style: theme.textTheme.titleLarge,
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
          if (fee.isConsistent) ...<Widget>[
            _FeeLine(
              label: l10n.reqReviewFeeNotarial,
              amountPhp: fee.notarialFeePhp,
            ),
            _FeeLine(
              label: l10n.reqReviewFeeConvenience,
              amountPhp: fee.convenienceFeePhp,
            ),
            _FeeLine(
              label: fee.processingFeeLabel ?? l10n.reqReviewFeeProcessing,
              amountPhp: fee.processingFeePhp,
            ),
            _FeeLine(label: l10n.reqReviewFeeVat, amountPhp: fee.vatPhp),
            const Divider(),
          ],
          Semantics(
            key: const Key('request-fee-final-content'),
            label:
                '${l10n.reqReviewTotal}: ${PhFormats.currency(fee.totalPhp)}. '
                '${l10n.reqReviewTotalInclusive}',
            excludeSemantics: true,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                const QIcon(QIcons.payment, size: AppSizing.iconLg),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(
                        l10n.reqReviewTotal,
                        style: theme.textTheme.titleMedium,
                      ),
                      const SizedBox(height: AppSpacing.xxs),
                      Text(
                        PhFormats.currency(fee.totalPhp),
                        style: theme.textTheme.headlineMedium?.copyWith(
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.xxs),
                      Text(
                        l10n.reqReviewTotalInclusive,
                        style: theme.textTheme.bodyMedium,
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _FeeLine extends StatelessWidget {
  const _FeeLine({required this.label, required this.amountPhp});

  final String label;
  final int amountPhp;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: AppSpacing.xxs),
    child: Row(
      children: <Widget>[
        Expanded(
          child: Text(label, style: Theme.of(context).textTheme.bodyMedium),
        ),
        Text(
          PhFormats.currency(amountPhp),
          style: Theme.of(context).textTheme.bodyMedium,
        ),
      ],
    ),
  );
}
