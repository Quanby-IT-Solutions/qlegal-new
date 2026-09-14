import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/widgets/request_fee_card.dart';
import 'package:mobile/shared/widgets/widgets.dart';

class RequestReviewStep extends StatelessWidget {
  const RequestReviewStep({
    super.key,
    required this.draft,
    required this.fee,
    required this.onConfirm,
    this.isSubmitting = false,
  });

  final RequestDraft draft;
  final FeeBreakdown? fee;
  final VoidCallback? onConfirm;
  final bool isSubmitting;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QFormLayout(
      padding: AppLayout.pagePadding.copyWith(
        bottom: AppSpacing.xxl + MediaQuery.paddingOf(context).bottom,
      ),
      primaryAction: QButton.primary(
        key: const Key('request-review-action'),
        label: l10n.reqReviewSend,
        onPressed: isSubmitting || !draft.isReadyForReview ? null : onConfirm,
        disabledReason: !draft.isReadyForReview
            ? l10n.reqInstrumentIntro
            : (isSubmitting || onConfirm == null)
            ? l10n.shellLoadingBody
            : null,
        analyticsAction: 'request_submitted',
      ),
      children: <Widget>[
        Text(l10n.reqReviewTitle, style: theme.textTheme.headlineMedium),
        const SizedBox(height: AppSpacing.md),
        KeyedSubtree(
          key: const Key('request-review-summary'),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              _ReviewRow(
                label: l10n.reqReviewDocument,
                value: draft.documentTitle,
                icon: QIcons.file,
              ),
              _ReviewRow(
                label: l10n.reqReviewAct,
                value: draft.act?.labelOf(l10n),
                icon: QIcons.notary,
              ),
              _ReviewRow(
                label: l10n.reqReviewMode,
                value: draft.mode?.labelOf(l10n),
                icon: QIcons.videoSession,
              ),
              _ReviewRow(
                label: l10n.reqReviewNotary,
                value: draft.notaryName ?? l10n.reqNotaryAssignedTitle,
                icon: QIcons.lawyer,
              ),
              _ReviewRow(
                label: l10n.reqReviewWhen,
                value: draft.isOnDemand
                    ? l10n.reqScheduleOnDemand
                    : draft.scheduledAt == null
                    ? null
                    : PhFormats.dateTime(draft.scheduledAt!),
                icon: QIcons.calendar,
              ),
              _ReviewRow(
                label: l10n.reqReviewParties,
                value: <String>[
                  l10n.reqReviewYou,
                  ...draft.signers.map(
                    (AdditionalSigner signer) => signer.name,
                  ),
                ].join('\n'),
                icon: QIcons.inviteSigner,
              ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.lg),
        if (fee == null)
          QCard(
            tone: QCardTone.tinted,
            child: Text(
              l10n.reqReviewFeeUnavailable,
              style: theme.textTheme.bodyLarge,
            ),
          )
        else
          RequestFeeCard(key: const Key('request-review-fee'), fee: fee!),
      ],
    );
  }
}

class _ReviewRow extends StatelessWidget {
  const _ReviewRow({
    required this.label,
    required this.value,
    required this.icon,
  });

  final String label;
  final String? value;
  final String icon;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    if (value == null) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.xs),
      child: Semantics(
        label: '$label: $value',
        excludeSemantics: true,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            QIcon(icon, size: AppSizing.iconMd),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              flex: 4,
              child: Text(
                label,
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              flex: 5,
              child: Text(
                value!,
                style: theme.textTheme.bodyMedium?.copyWith(
                  fontWeight: FontWeight.w600,
                ),
                textAlign: TextAlign.end,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
