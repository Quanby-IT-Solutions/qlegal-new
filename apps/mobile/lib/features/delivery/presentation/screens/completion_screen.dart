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
    required this.onDownload,
    required this.onShare,
    required this.onBackToHome,
    this.isDownloadAvailable = true,
    this.isShareAvailable = true,
  });

  final VoidCallback onViewDocument;

  /// Null-able behaviour is expressed through [isDownloadAvailable] rather than a null
  /// handler, so the disabled state carries SF-08's required reason.
  final VoidCallback onDownload;
  final VoidCallback onShare;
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
                      onPressed: onViewDocument,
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
                              : l10n.delDownloadUnavailableTitle,
                          analyticsAction: 'delivery_download',
                        ),
                        const SizedBox(height: AppSpacing.xs),
                        QButton.secondary(
                          label: l10n.delShare,
                          icon: Icons.share_outlined,
                          onPressed: isShareAvailable ? onShare : null,
                          disabledReason: isShareAvailable
                              ? null
                              : l10n.delShareUnavailableTitle,
                          analyticsAction: 'delivery_share',
                        ),
                      ],
                    ),
                    const SizedBox(height: AppSpacing.md),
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
