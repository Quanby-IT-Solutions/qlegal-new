import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/shared/widgets/widgets.dart';

class RequestFeeCard extends StatelessWidget {
  const RequestFeeCard({
    super.key,
    required this.fee,
    this.purpose = AppointmentPurpose.notarization,
    this.outlined = false,
  });

  /// VD-29 Review quote sheet: an outlined summary — label and amount rows, a divider and
  /// a bold Total — with no heading or payment icon.
  final bool outlined;

  final FeeBreakdown fee;

  /// What the fee is for (CON-6). A consultation's first line is the lawyer's fee, not a
  /// notarial fee, and its heading cannot say "Notarial fees".
  final AppointmentPurpose purpose;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final bool isConsultation = purpose == AppointmentPurpose.consultation;
    if (outlined) return _outlined(theme, l10n, isConsultation);

    return QCard(
      tone: QCardTone.tinted,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Semantics(
            header: true,
            child: Text(
              isConsultation
                  ? l10n.reqQuoteFeesTitleConsultation
                  : l10n.reqQuoteFeesTitle,
              style: theme.textTheme.titleLarge,
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
          // **Every part [FeeBreakdown.isConsistent] counts is drawn** (CON-5). The check
          // sums five parts; the card used to draw four, so a quote carrying Qredits passed
          // the check and then showed rows that stopped short of the total. A part that is
          // zero is not drawn: `convenienceFeePhp` is structurally zero on the server
          // ("no longer charged"), and a ₱0 row is noise between rows that carry money.
          if (fee.isConsistent) ...<Widget>[
            _FeeLine(
              label: isConsultation
                  ? l10n.reqConsultationLawyerFee
                  : l10n.reqReviewFeeNotarial,
              amountPhp: fee.notarialFeePhp,
            ),
            // Web's `MeetingFeeBreakdownView` calls this line "Platform fee". The client is
            // not meant to pay Qredits (CON-2); while the server still bills them, the row
            // makes that charge visible where the client pays.
            if (fee.qreditsFeePhp > 0)
              _FeeLine(
                label: l10n.reqReviewFeePlatform,
                amountPhp: fee.qreditsFeePhp,
              ),
            if (fee.convenienceFeePhp > 0)
              _FeeLine(
                label: l10n.reqReviewFeeConvenience,
                amountPhp: fee.convenienceFeePhp,
              ),
            // A zero processing fee is a method that charges none (direct, PayMongo,
            // cash), not a charge: web's breakdown drops zero rows too.
            if (fee.processingFeePhp > 0)
              _FeeLine(
                label: fee.processingFeeLabel ?? l10n.reqReviewFeeProcessing,
                amountPhp: fee.processingFeePhp,
              ),
            // A Non-VAT ENP quotes no VAT at all, so this row is genuinely absent rather
            // than zero: the server sends `vatPhp: 0` and web's breakdown drops the row
            // (`showVat`). Drawing "VAT ₱0" here would state a charge the client is not
            // being asked to pay, and it is the one zero row the card used to draw
            // unconditionally — safe only while every quote carried 12%.
            if (fee.vatPhp > 0)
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

  Widget _outlined(ThemeData theme, AppL10n l10n, bool isConsultation) {
    final TextStyle? bold = theme.textTheme.titleMedium?.copyWith(
      fontWeight: FontWeight.w700,
    );
    return Container(
      key: const Key('request-fee-summary'),
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: theme.colorScheme.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: theme.colorScheme.outlineVariant),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          if (fee.isConsistent) ...<Widget>[
            _FeeLine(
              label: isConsultation
                  ? l10n.reqConsultationLawyerFee
                  : l10n.reqReviewFeeNotarial,
              amountPhp: fee.notarialFeePhp,
            ),
            if (fee.qreditsFeePhp > 0)
              _FeeLine(
                label: l10n.reqReviewFeePlatform,
                amountPhp: fee.qreditsFeePhp,
              ),
            if (fee.convenienceFeePhp > 0)
              _FeeLine(
                label: l10n.reqReviewFeeConvenience,
                amountPhp: fee.convenienceFeePhp,
              ),
            if (fee.processingFeePhp > 0)
              _FeeLine(
                label: fee.processingFeeLabel ?? l10n.reqReviewFeeProcessing,
                amountPhp: fee.processingFeePhp,
              ),
            if (fee.vatPhp > 0)
              _FeeLine(label: l10n.reqReviewFeeVat, amountPhp: fee.vatPhp),
            const Divider(),
          ],
          Semantics(
            key: const Key('request-fee-final-content'),
            label:
                '${l10n.reqQuoteSummaryTotal}: ${PhFormats.currency(fee.totalPhp)}',
            excludeSemantics: true,
            child: Row(
              children: <Widget>[
                Expanded(child: Text(l10n.reqQuoteSummaryTotal, style: bold)),
                Text(
                  PhFormats.currency(fee.totalPhp),
                  key: const Key('request-fee-summary-total'),
                  style: bold,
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

  // One announcement per line — "Platform fee, ₱50" — rather than a label and an
  // amount a screen reader reaches separately and the user has to pair up.
  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: Padding(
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
    ),
  );
}
