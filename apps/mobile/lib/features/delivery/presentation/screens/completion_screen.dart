import 'package:flutter/material.dart';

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
      child: Material(
        type: MaterialType.transparency,
        child: SafeArea(
          child: SingleChildScrollView(
            padding: AppLayout.pagePadding,
            child: QReadableWidth(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  // Annex A-2 draws the Qee mascot with confetti here. Placeholder and blank
                  // for now, per the standing instruction — and decorative either way, so a
                  // screen reader is not made to describe an owl to someone waiting to hear
                  // whether their document is done.
                  const SizedBox(height: AppSpacing.xxl),
                  Semantics(
                    header: true,
                    child: Text(
                      l10n.delCompletedTitle,
                      style: theme.textTheme.headlineMedium,
                      textAlign: TextAlign.center,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Text(
                    l10n.delCompletedBody,
                    style: theme.textTheme.bodyLarge,
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: AppSpacing.xl),
                  QButton.primary(
                    label: l10n.delViewDocument,
                    onPressed: onViewDocument,
                    analyticsAction: 'delivery_view_document',
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  // Annex A-2 draws Download and Share side by side. Kept side by side, but
                  // each half is `Expanded` — at 200% the two labels together are wider than
                  // the smallest supported screen, and an unconstrained Row overflows.
                  Row(
                    children: <Widget>[
                      Expanded(
                        child: QButton.secondary(
                          label: l10n.delDownload,
                          icon: Icons.download_outlined,
                          onPressed: isDownloadAvailable ? onDownload : null,
                          disabledReason: isDownloadAvailable
                              ? null
                              : l10n.delDownloadUnavailableTitle,
                          analyticsAction: 'delivery_download',
                        ),
                      ),
                      const SizedBox(width: AppSpacing.xs),
                      Expanded(
                        child: QButton.secondary(
                          label: l10n.delShare,
                          icon: Icons.share_outlined,
                          onPressed: isShareAvailable ? onShare : null,
                          disabledReason: isShareAvailable
                              ? null
                              : l10n.delShareUnavailableTitle,
                          analyticsAction: 'delivery_share',
                        ),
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
    );
  }
}
