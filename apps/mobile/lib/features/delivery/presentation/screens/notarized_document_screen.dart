import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/delivery/domain/notarized_document.dart';
import 'package:mobile/features/delivery/domain/verification_outcome.dart';
import 'package:mobile/features/delivery/presentation/widgets/notarized_document_details.dart';
import 'package:mobile/features/delivery/presentation/widgets/notarized_document_verification.dart';
import 'package:mobile/shared/widgets/q_continuation_cue.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The notarized document view (DEL-1, FR-DEL-02..05, NFR-OFF-04).
class NotarizedDocumentScreen extends StatelessWidget {
  const NotarizedDocumentScreen({
    super.key,
    required this.document,
    required this.onCopyCode,
    required this.onCheckNow,
    required this.onDownload,
    required this.onShare,
    required this.onBack,
    this.verification,
    this.isChecking = false,
    this.isOffline = false,
    this.isDownloadAvailable = true,
    this.isShareAvailable = true,
    this.justCopied = false,
    this.showSigningNotice = false,
  });

  final NotarizedDocument document;
  final VoidCallback onCopyCode;
  final VoidCallback onCheckNow;
  final VoidCallback onDownload;
  final VoidCallback onShare;
  final VoidCallback onBack;
  final VerificationResult? verification;
  final bool isChecking;
  final bool isOffline;
  final bool isDownloadAvailable;
  final bool isShareAvailable;
  final bool justCopied;
  final bool showSigningNotice;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return QAnalyticsStep(
      flow: 'delivery',
      step: 'notarized_document',
      index: 2,
      count: 2,
      child: Material(
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: LayoutBuilder(
            builder: (BuildContext context, BoxConstraints constraints) =>
                Column(
                  children: <Widget>[
                    Expanded(
                      child: SingleChildScrollView(
                        padding: AppLayout.pagePadding,
                        child: QReadableWidth(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              _openingChapter(
                                context,
                                l10n,
                                constraints.maxHeight,
                              ),
                              if (document.isVerifiable) ...<Widget>[
                                const SizedBox(height: AppSpacing.md),
                                NotarizedDocumentVerification(
                                  code: document.verificationCode!,
                                  result: verification,
                                  isChecking: isChecking,
                                  isOffline: isOffline,
                                  justCopied: justCopied,
                                  onCopy: onCopyCode,
                                  onCheck: onCheckNow,
                                ),
                              ],
                              const SizedBox(height: AppSpacing.md),
                              _deliveryControls(l10n),
                              ..._guidance(l10n),
                              const SizedBox(height: AppSpacing.xl),
                            ],
                          ),
                        ),
                      ),
                    ),
                    if (document.isVerifiable)
                      QReadableWidth(
                        child: Padding(
                          padding: const EdgeInsets.fromLTRB(
                            AppSpacing.xl,
                            AppSpacing.xxs,
                            AppSpacing.xl,
                            AppSpacing.sm,
                          ),
                          child: QContinuationCue(
                            key: const Key(
                              'document-verification-continuation',
                            ),
                            label: l10n.commonContinue,
                          ),
                        ),
                      ),
                  ],
                ),
          ),
        ),
      ),
    );
  }

  Widget _openingChapter(
    BuildContext context,
    AppL10n l10n,
    double viewportHeight,
  ) => ConstrainedBox(
    constraints: BoxConstraints(
      minHeight: viewportHeight - AppLayout.pageGutter * 2,
    ),
    child: IntrinsicHeight(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          QBackControl(label: l10n.commonBack, onPressed: onBack),
          const SizedBox(height: AppSpacing.xs),
          _documentHeader(context, l10n),
          if (isOffline) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            Semantics(
              liveRegion: true,
              child: QCard(
                tone: QCardTone.tinted,
                child: QStatusBadge(
                  label: l10n.delOfflineNotice,
                  tone: QStatusTone.warning,
                ),
              ),
            ),
          ],
          if (document.isDownloaded &&
              document.downloadedAt != null) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            QStatusBadge(
              label: l10n.delDownloadedAt(
                PhFormats.dateTime(document.downloadedAt!),
              ),
              tone: QStatusTone.success,
            ),
          ],
          const SizedBox(height: AppSpacing.md),
          NotarizedDocumentDetails(document: document),
          if (!document.register.isEmpty) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            NotarizedRegisterDetails(entry: document.register),
          ],
        ],
      ),
    ),
  );

  Widget _documentHeader(BuildContext context, AppL10n l10n) => QCard(
    tone: QCardTone.tinted,
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        const QIcon(QIcons.notarizedDocument, size: AppSizing.iconLg),
        const SizedBox(height: AppSpacing.sm),
        QStatusBadge(label: l10n.docStatusNotarized, tone: QStatusTone.success),
        const SizedBox(height: AppSpacing.sm),
        Text(
          l10n.delDocumentTitle,
          style: Theme.of(context).textTheme.labelLarge,
        ),
        const SizedBox(height: AppSpacing.xxs),
        Semantics(
          header: true,
          child: Text(
            document.title,
            style: Theme.of(context).textTheme.headlineMedium,
          ),
        ),
      ],
    ),
  );

  Widget _deliveryControls(AppL10n l10n) => Column(
    key: const Key('document-delivery-controls'),
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: <Widget>[
      QButton.secondary(
        key: const Key('document-download-action'),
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
        key: const Key('document-share-action'),
        label: l10n.delShare,
        icon: Icons.share_outlined,
        onPressed: isShareAvailable ? onShare : null,
        disabledReason: isShareAvailable ? null : l10n.delShareUnavailableTitle,
        analyticsAction: 'delivery_share',
      ),
    ],
  );

  List<Widget> _guidance(AppL10n l10n) => <Widget>[
    if (!isDownloadAvailable) ...<Widget>[
      const SizedBox(height: AppSpacing.md),
      QGuidanceSlot(
        title: l10n.delDownloadUnavailableTitle,
        message: l10n.delDownloadUnavailableBody,
      ),
    ],
    if (isDownloadAvailable && !isShareAvailable) ...<Widget>[
      const SizedBox(height: AppSpacing.md),
      QGuidanceSlot(
        title: l10n.delShareUnavailableTitle,
        message: l10n.delShareUnavailableBody,
      ),
    ],
    if (showSigningNotice) ...<Widget>[
      const SizedBox(height: AppSpacing.md),
      QGuidanceSlot(
        title: l10n.delSignedPending,
        message: l10n.delSignedPendingBody,
      ),
    ],
  ];
}
