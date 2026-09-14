import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/documents/domain/upload_constraints.dart';
import 'package:mobile/features/documents/domain/upload_task.dart';
import 'package:mobile/features/documents/presentation/widgets/upload_progress_card.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Three plainly-labelled routes on one screen (DOC-1, FR-DOC-01, FR-DOC-03).
///
/// **The limits are stated here, before anything is chosen** — AC 3 says "BEFORE any
/// upload attempt", and the earliest honest moment is before the picker opens. A user who
/// spends two minutes finding a file only to be told it is the wrong kind has been failed
/// by the screen, not by the file.
class AddDocumentScreen extends StatelessWidget {
  const AddDocumentScreen({
    super.key,
    required this.onChoose,
    required this.onBack,
    this.constraints = const UploadConstraints.undecided(),
    this.rejection,
    this.upload,
    this.onRetryUpload,
  });

  final void Function(DocumentSource source) onChoose;
  final VoidCallback onBack;
  final UploadConstraints constraints;

  /// The document currently on its way to the server, when there is one (`WN-220`).
  ///
  /// **This screen used to show nothing at all while an upload ran.** Its route held a
  /// `_busy` flag, used it only to silence the tap handlers, and passed it no further — so
  /// choosing a file closed the picker and returned the user to a screen identical to the
  /// one they left, with a chunked upload running invisibly behind it.
  final UploadTask? upload;

  /// Retries [upload] after a failure. Null while there is nothing to retry.
  final VoidCallback? onRetryUpload;

  /// Set when the last choice was refused (FR-DOC-03). Shown in place, above the routes,
  /// so the next attempt is made with the reason still on screen.
  final UploadRejection? rejection;

  static String titleFor(AppL10n l10n, DocumentSource source) =>
      switch (source) {
        DocumentSource.photos => l10n.docSourcePhotosTitle,
        DocumentSource.deviceFile => l10n.docSourceFileTitle,
        DocumentSource.cloud => l10n.docSourceCloudTitle,
      };

  static String subtitleFor(AppL10n l10n, DocumentSource source) =>
      switch (source) {
        DocumentSource.photos => l10n.docSourcePhotosSubtitle,
        DocumentSource.deviceFile => l10n.docSourceFileSubtitle,
        DocumentSource.cloud => l10n.docSourceCloudSubtitle,
      };

  static IconData iconFor(DocumentSource source) => switch (source) {
    DocumentSource.photos => Icons.photo_camera_outlined,
    DocumentSource.deviceFile => Icons.insert_drive_file_outlined,
    DocumentSource.cloud => Icons.cloud_outlined,
  };

  /// The limits notice. Names a size only when one is configured (open item #8).
  static String limitsFor(AppL10n l10n, UploadConstraints constraints) =>
      constraints.maxBytes == null
      ? l10n.docLimitsTypesOnly
      : l10n.docLimitsWithSize(PhFormats.fileSize(constraints.maxBytes!));

  static String? rejectionMessage(
    AppL10n l10n,
    UploadRejection? rejection,
    UploadConstraints constraints,
  ) => switch (rejection) {
    null => null,
    UploadRejection.unsupportedType => l10n.docRejectUnsupported,
    UploadRejection.legacyWordDocument => l10n.docRejectLegacyWord,
    UploadRejection.empty => l10n.docRejectEmpty,
    UploadRejection.tooLarge =>
      constraints.maxBytes == null
          // Unreachable while no limit is set — the check cannot fire — but mapped so a
          // future caller with its own limit still gets a sentence rather than silence.
          ? l10n.docRejectUnsupported
          : l10n.docRejectTooLarge(PhFormats.fileSize(constraints.maxBytes!)),
  };

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String? refusal = rejectionMessage(l10n, rejection, constraints);

    return QAnalyticsStep(
      flow: 'documents',
      step: 'add_document',
      index: 1,
      count: 2,
      child: SafeArea(
        bottom: false,
        child: Column(
          children: <Widget>[
            Align(
              alignment: Alignment.centerLeft,
              child: Padding(
                padding: const EdgeInsets.only(left: AppSpacing.sm),
                child: QBackControl(label: l10n.commonBack, onPressed: onBack),
              ),
            ),
            Expanded(
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.xl,
                  AppSpacing.sm,
                  AppSpacing.xl,
                  AppSpacing.sm,
                ),
                child: QReadableWidth(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      // Leads the screen, above the title (DOC-1). Decorative: `docAddTitle`
                      // and `docAddIntro` already say what this screen is for, and the three
                      // routes below name themselves — the picture sets the subject, it does
                      // not carry information the copy leaves out.
                      //
                      // **Not on the three source rows.** Those keep their platform glyphs:
                      // a camera, a file and a cloud are concepts the whole world shares, and
                      // `QIcons` exists to say that redrawing them buys unfamiliarity at the
                      // price of drawing them. One illustrated row beside two Material icons
                      // would also read as a half-finished migration.
                      Center(
                        child: QIllustration(
                          QIllustrations.documentUpload,
                          height: AppSizing.illustrationSm,
                          semantics: const QImageSemantics.decorative(),
                        ),
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      Text(
                        l10n.docAddTitle,
                        style: theme.textTheme.headlineSmall,
                      ),
                      const SizedBox(height: AppSpacing.xs),
                      Text(
                        l10n.docAddIntro,
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.md),

                      if (upload case final UploadTask task) ...<Widget>[
                        UploadProgressCard(task: task, onRetry: onRetryUpload),
                        const SizedBox(height: AppSpacing.md),
                      ],

                      if (refusal != null) ...<Widget>[
                        Semantics(
                          liveRegion: true,
                          child: QCard(
                            tone: QCardTone.tinted,
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: <Widget>[
                                Icon(
                                  Icons.error_outline,
                                  color: theme.colorScheme.error,
                                ),
                                const SizedBox(width: AppSpacing.xs),
                                Expanded(
                                  child: Text(
                                    refusal,
                                    style: theme.textTheme.bodyMedium,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                        const SizedBox(height: AppSpacing.md),
                      ],

                      QCard(
                        tone: QCardTone.tinted,
                        padding: const EdgeInsets.all(AppSpacing.md),
                        child: Column(
                          children: <Widget>[
                            const QIcon(
                              QIcons.upload,
                              size: AppSizing.illustrationSm,
                            ),
                            const SizedBox(height: AppSpacing.sm),
                            QButton.primary(
                              key: const Key('upload-primary-picker'),
                              label: titleFor(l10n, DocumentSource.photos),
                              icon: iconFor(DocumentSource.photos),
                              onPressed: () => onChoose(DocumentSource.photos),
                              analyticsAction: 'choose_document_photos',
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      Column(
                        key: const Key('upload-alternatives'),
                        children: <Widget>[
                          for (final DocumentSource source in <DocumentSource>[
                            DocumentSource.deviceFile,
                            DocumentSource.cloud,
                          ])
                            Padding(
                              padding: const EdgeInsets.only(
                                bottom: AppSpacing.sm,
                              ),
                              child: QOptionTile(
                                title: titleFor(l10n, source),
                                description: subtitleFor(l10n, source),
                                icon: iconFor(source),
                                semanticLabel:
                                    '${titleFor(l10n, source)}. '
                                    '${subtitleFor(l10n, source)}',
                                onTap: () => onChoose(source),
                                compact: true,
                              ),
                            ),
                        ],
                      ),

                      const SizedBox(height: AppSpacing.xs),
                      QCard(
                        tone: QCardTone.tinted,
                        padding: const EdgeInsets.all(AppSpacing.md),
                        child: Text(
                          limitsFor(l10n, constraints),
                          style: theme.textTheme.bodySmall,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
