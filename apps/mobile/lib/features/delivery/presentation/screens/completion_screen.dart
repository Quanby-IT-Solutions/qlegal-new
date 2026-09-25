import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Annex A-2 screen 9 — "You're all set!" (DEL-1, FR-DEL-01, FR-DEL-03).
class CompletionScreen extends StatelessWidget {
  const CompletionScreen({
    super.key,
    required this.onViewDocument,
    required this.onBackToHome,
    this.onDownload,
    this.onShare,
    this.isViewAvailable = true,
    this.isDownloadAvailable = true,
    this.isShareAvailable = true,
    this.unavailableReason,
    this.onRetry,
  });

  /// Whether the document can be viewed at all yet.
  ///
  /// False while the sealed PDF is still being fetched, or after a fetch that failed —
  /// [unavailableReason] says which, so the disabled control carries its own explanation
  /// rather than leaving the user to guess at a dead button.
  final bool isViewAvailable;

  /// Why the document cannot be reached, when it cannot.
  ///
  /// Stands in for every "unavailable" reason the three controls would otherwise give
  /// separately: there is one fetch behind all of them, so there is one reason.
  final String? unavailableReason;

  /// Asks for the document again after a failure (`PAL-20`).
  ///
  /// **Null where retrying cannot help.** A named refusal — the session-fee gate, say —
  /// never becomes true by asking again, so no button is drawn for it.
  final VoidCallback? onRetry;

  final VoidCallback onViewDocument;

  /// Keeps the document on the phone. Null where there is nothing to keep.
  final VoidCallback? onDownload;

  /// Hands the document to the system sheet. Null where there is nothing to share.
  final VoidCallback? onShare;
  final VoidCallback onBackToHome;

  final bool isDownloadAvailable;
  final bool isShareAvailable;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'delivery',
      step: 'completed',
      index: 1,
      count: 2,
      child: SizedBox.expand(
        key: const Key('completion-root'),
        child: Material(
          type: MaterialType.transparency,
          child: SafeArea(
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.xl,
                AppSpacing.sm,
                AppSpacing.xl,
                AppSpacing.sm,
              ),
              child: QReadableWidth(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: <Widget>[
                    Center(
                      child: QIllustration(
                        QIllustrations.documentComplete,
                        height: AppSizing.illustrationSm,
                        semantics: QImageSemantics.decorative(),
                      ),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    QCard(
                      key: const Key('completion-card'),
                      tone: QCardTone.tinted,
                      padding: const EdgeInsets.all(AppSpacing.md),
                      child: Column(
                        children: <Widget>[
                          const QIcon(QIcons.success, size: AppSizing.iconLg),
                          const SizedBox(height: AppSpacing.sm),
                          Semantics(
                            header: true,
                            child: Text(
                              l10n.delCompletedTitle,
                              style: theme.textTheme.headlineSmall,
                              textAlign: TextAlign.center,
                            ),
                          ),
                          const SizedBox(height: AppSpacing.xs),
                          Text(
                            l10n.delCompletedBody,
                            style: theme.textTheme.bodyMedium,
                            textAlign: TextAlign.center,
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: AppSpacing.md),
                    QButton.primary(
                      key: const Key('completion-primary-action'),
                      label: l10n.delViewDocument,
                      onPressed: isViewAvailable ? onViewDocument : null,
                      disabledReason: isViewAvailable
                          ? null
                          : (unavailableReason ?? l10n.vidDocumentPreparing),
                      analyticsAction: 'delivery_view_document',
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    Column(
                      key: const Key('completion-delivery-controls'),
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: <Widget>[
                        QButton.secondary(
                          label: l10n.delDownload,
                          icon: Icons.download_outlined,
                          onPressed: isDownloadAvailable ? onDownload : null,
                          disabledReason: isDownloadAvailable
                              ? null
                              : (unavailableReason ??
                                    l10n.delDownloadUnavailableTitle),
                          analyticsAction: 'delivery_download',
                        ),
                        const SizedBox(height: AppSpacing.xs),
                        QButton.secondary(
                          label: l10n.delShare,
                          icon: Icons.share_outlined,
                          onPressed: isShareAvailable ? onShare : null,
                          disabledReason: isShareAvailable
                              ? null
                              : (unavailableReason ??
                                    l10n.delShareUnavailableTitle),
                          analyticsAction: 'delivery_share',
                        ),
                      ],
                    ),
                    const SizedBox(height: AppSpacing.md),
                    // **A retry is a fourth action, not a fifth** (`PAL-20`). Drawn only
                    // when the caller says asking again could help — a named refusal like
                    // the session-fee gate never becomes true by retrying.
                    if (onRetry != null) ...<Widget>[
                      QButton.tertiary(
                        label: l10n.shellRetryAction,
                        onPressed: onRetry,
                        fullWidth: true,
                        analyticsAction: 'delivery_completion_retry',
                      ),
                      const SizedBox(height: AppSpacing.md),
                    ],
                    QButton.tertiary(
                      label: l10n.delBackToHome,
                      onPressed: onBackToHome,
                      fullWidth: true,
                      analyticsAction: 'delivery_back_to_home',
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
