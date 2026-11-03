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
    this.documentPassword,
    this.documentPasswordCopied = false,
    this.onCopyDocumentPassword,
    this.forNotary = false,
  });

  /// The notary opening their own sealed session (MQA-10, iOS 11/3). The client words
  /// ("A copy has been saved to your documents", "Back to Home") are Annex A-2's for the
  /// signer; the notary gets their own, and their way back is to the appointments.
  final bool forNotary;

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

  /// Reads the document **in the app**.
  ///
  /// **It used to be the share sheet, and so did [onShare].** Both controls called the
  /// same thing, so the screen offered one errand under two names — and "View document"
  /// did not view anything: it handed a notarial instrument to whatever PDF reader the
  /// phone has, outside the screenshot protection SEC-06 claims for it, in front of a
  /// password prompt the client had to paste into. `NotarizedPdfViewerScreen` renders it
  /// here instead, which is what the documents list has done since `WN-265`.
  ///
  /// [onShare] stays: FR-DEL-03 asks for download *and* share, and sending a copy to
  /// someone is a real errand of the client's own — which is exactly what it now reads as,
  /// rather than as a second name for reading.
  final VoidCallback onViewDocument;

  /// Keeps the document on the phone. Null where there is nothing to keep.
  final VoidCallback? onDownload;

  /// Hands the document to the system sheet (FR-DEL-03). Null where there is nothing to
  /// share.
  final VoidCallback? onShare;
  final VoidCallback onBackToHome;

  final bool isDownloadAvailable;
  final bool isShareAvailable;

  /// The sealed PDF's password, where the session's roster carries one.
  ///
  /// **The screen the act finishes on had none of this** (`WN-251`). A signer whose
  /// session had just ended was handed a locked file and no key; the same panel has been
  /// on the live session screen and the documents list all along. Null for an unprotected
  /// document — the panel is then not drawn rather than drawn empty.
  final String? documentPassword;

  final bool documentPasswordCopied;
  final Future<void> Function(String password)? onCopyDocumentPassword;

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
                              forNotary
                                  ? l10n.delCompletedTitleNotary
                                  : l10n.delCompletedTitle,
                              style: theme.textTheme.headlineSmall,
                              textAlign: TextAlign.center,
                            ),
                          ),
                          const SizedBox(height: AppSpacing.xs),
                          Text(
                            forNotary
                                ? l10n.delCompletedBodyNotary
                                : l10n.delCompletedBody,
                            style: theme.textTheme.bodyMedium,
                            textAlign: TextAlign.center,
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: AppSpacing.md),
                    QButton.primary(
                      key: const Key('completion-primary-action'),
                      // The approved annex's own word, and still the true one: it
                      // views the document — the change is that it does so here rather
                      // than by handing the file to another app.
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
                    // The key to the file, beside the file — the same panel, in the same
                    // place relative to the controls, as the documents list and the live
                    // session both draw it.
                    if (documentPassword
                        case final String password?) ...<Widget>[
                      const SizedBox(height: AppSpacing.sm),
                      QDocumentPasswordPanel(
                        key: const Key('completion-password'),
                        password: password,
                        copied: documentPasswordCopied,
                        onCopy: () async =>
                            onCopyDocumentPassword?.call(password),
                      ),
                    ],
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
                      label: forNotary
                          ? l10n.delBackToAppointments
                          : l10n.delBackToHome,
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
