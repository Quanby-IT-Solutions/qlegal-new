import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/delivery/domain/verification_outcome.dart';
import 'package:mobile/shared/widgets/widgets.dart';

class NotarizedDocumentVerification extends StatelessWidget {
  const NotarizedDocumentVerification({
    super.key,
    required this.code,
    required this.result,
    required this.isChecking,
    required this.isOffline,
    required this.justCopied,
    required this.onCopy,
    required this.onCheck,
  });

  final String code;
  final VerificationResult? result;
  final bool isChecking;
  final bool isOffline;
  final bool justCopied;
  final VoidCallback onCopy;
  final VoidCallback onCheck;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return QCard(
      key: const Key('document-verification-section'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              const QIcon(QIcons.shieldCheck),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Semantics(
                  header: true,
                  child: Text(
                    l10n.delVerificationHeading,
                    style: theme.textTheme.titleMedium,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.xs),
          Text(
            l10n.delVerificationReference,
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
          SelectableText(code, style: theme.textTheme.titleMedium),
          const SizedBox(height: AppSpacing.xs),
          Text(
            l10n.delVerificationExplainer,
            style: theme.textTheme.bodyMedium,
          ),
          const SizedBox(height: AppSpacing.md),
          QButton.secondary(
            key: const Key('document-copy-action'),
            label: l10n.delCopyReference,
            icon: Icons.copy_outlined,
            onPressed: onCopy,
            analyticsAction: 'delivery_copy_code',
          ),
          const SizedBox(height: AppSpacing.xs),
          QButton.secondary(
            key: const Key('document-check-action'),
            label: l10n.delCheckNow,
            icon: Icons.verified_outlined,
            onPressed: isOffline || isChecking ? null : onCheck,
            disabledReason: isOffline
                ? l10n.delOfflineNotice
                : isChecking
                ? l10n.delChecking
                : null,
            isLoading: isChecking,
            loadingLabel: l10n.delChecking,
            analyticsAction: 'delivery_check_code',
          ),
          if (justCopied) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            Semantics(
              liveRegion: true,
              child: Text(
                l10n.delCopiedConfirmation,
                style: theme.textTheme.bodyMedium,
              ),
            ),
          ],
          if (result != null) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            _VerificationVerdict(result: result!),
          ],
        ],
      ),
    );
  }
}

class _VerificationVerdict extends StatelessWidget {
  const _VerificationVerdict({required this.result});

  final VerificationResult result;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String title = result.outcome.titleOf(l10n);
    final String body = switch (result.outcome) {
      VerificationOutcome.verified => l10n.delVerifiedBody(
        result.notaryName ?? l10n.delDetailNotary,
        result.executedAt == null
            ? l10n.delDetailDate
            : PhFormats.dateLong(result.executedAt!),
      ),
      VerificationOutcome.notVerified => l10n.delNotVerifiedBody,
      VerificationOutcome.couldNotCheck => l10n.delUncheckedBody,
    };
    return Semantics(
      liveRegion: true,
      child: QCard(
        tone: QCardTone.neutral,
        semanticLabel: '$title. $body',
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            QStatusBadge(
              label: title,
              tone: switch (result.outcome) {
                VerificationOutcome.verified => QStatusTone.success,
                VerificationOutcome.notVerified => QStatusTone.error,
                VerificationOutcome.couldNotCheck => QStatusTone.warning,
              },
            ),
            const SizedBox(height: AppSpacing.sm),
            Text(body, style: theme.textTheme.bodyMedium),
          ],
        ),
      ),
    );
  }
}
