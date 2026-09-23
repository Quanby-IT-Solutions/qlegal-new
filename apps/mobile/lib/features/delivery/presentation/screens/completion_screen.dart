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
    required this.onBackToHome,
    this.onDownload,
    this.onShare,
    this.isViewAvailable = true,
    this.isDownloadAvailable = true,
    this.isShareAvailable = true,
    this.unavailableReason,
    this.onRetry,
  });

  final VoidCallback onViewDocument;

  /// "Not yet" is expressed through [isDownloadAvailable] rather than a null handler, so
  /// the disabled state carries SF-08's required reason. **Null means this surface has no
  /// such action at all, and the button is not drawn** — the direct-link route has no
  /// document bytes to save or share, and showing both permanently disabled was two dead
  /// controls.
  final VoidCallback? onDownload;
  final VoidCallback? onShare;
  final VoidCallback onBackToHome;

  /// Whether the document can actually be opened right now (`PAL-20`).
  ///
  /// True by default: every caller before PAL-20 reached this screen only once the
  /// notarised PDF was already confirmed. The session route sets this false while its
  /// one-time fetch of the sealed bytes is in flight or has been refused.
  final bool isViewAvailable;
  final bool isDownloadAvailable;
  final bool isShareAvailable;

  /// Why, when any of the three above is false (`PAL-20`).
  ///
  /// **One reason for all three**, because they share one cause — still fetching, a
  /// named server refusal, or a failed fetch — so the sentence beneath the disabled
  /// controls says it once. Null keeps each button's own generic title
  /// (`delDownloadUnavailableTitle` / `delShareUnavailableTitle`, or
  /// `vidDocumentPreparing` for View), which is what every caller before this one
  /// relies on.
  final String? unavailableReason;

  /// Tries the fetch again, when the reason it failed is one a retry can fix (`PAL-20`).
  ///
  /// Null when there is nothing to retry: the document is open, still being fetched, or
  /// was refused for a reason a second attempt cannot change.
  final VoidCallback? onRetry;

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
                    onPressed: isViewAvailable ? onViewDocument : null,
                    disabledReason: isViewAvailable
                        ? null
                        : (unavailableReason ?? l10n.vidDocumentPreparing),
                    analyticsAction: 'delivery_view_document',
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  // **Stacked, not side by side** (`PAL-20`, deviating from Annex A-2). The
                  // annex draws Download and Share as a two-up row, and each half used to be
                  // `Expanded` so the row could not overflow. That stopped the overflow but
                  // not the damage: at a larger OS text size half the screen is narrower than
                  // "Download" plus its icon, and the label broke mid-word ("Downloa / d") on
                  // an iPhone 16 Plus. Full width each, the same shape as the live session's
                  // own View / Download controls, holds at every supported scale.
                  if (onDownload != null) ...<Widget>[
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
                  ],
                  if (onShare != null)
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
                  const SizedBox(height: AppSpacing.md),
                  // **A retry is a fourth action, not a fifth** (`PAL-20`). Offered only
                  // when the caller says the failure can be undone by asking again — a
                  // named refusal like the session-fee gate never becomes true by
                  // retrying, so no button is drawn for it.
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
    );
  }
}
