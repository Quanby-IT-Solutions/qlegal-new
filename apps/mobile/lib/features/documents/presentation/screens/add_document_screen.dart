import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/documents/domain/upload_constraints.dart';
import 'package:mobile/features/documents/domain/upload_limit.dart';
import 'package:mobile/features/documents/domain/upload_task.dart';
import 'package:mobile/features/documents/presentation/widgets/upload_progress_card.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Three plainly-labelled routes on one screen (DOC-1, FR-DOC-01, FR-DOC-03).
///
/// **The limits are stated here, before anything is chosen** — AC 3 says "BEFORE any
/// upload attempt", and the earliest honest moment is before the picker opens. A user who
/// spends two minutes finding a file only to be told it is the wrong kind has been failed
/// by the screen, not by the file.
///
/// **Which is a statement about position, and it was only ever true on a big phone.** The
/// notice shipped as the last widget in the column, below all three routes, where on the
/// smallest supported screen it sat below the fold at every font scale. `DOC1-T07` asserts
/// the geometry so the intent above cannot drift from the layout again.
class AddDocumentScreen extends StatelessWidget {
  const AddDocumentScreen({
    super.key,
    required this.onChoose,
    required this.onBack,
    this.constraints = const UploadConstraints.undecided(),
    this.rejection,
    this.rejectedTotalBytes,
    this.uploadLimit,
    this.onBuyUploadLimit,
    this.upload,
    this.onRetryUpload,
    this.isCameraDenied = false,
    this.onOpenSettings,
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

  /// What the refused set came to, so the refusal can name it (NPR-1).
  final int? rejectedTotalBytes;

  /// The server's cap and the upgrades it offers, when an upgrade is worth showing (NPR-1).
  ///
  /// **Null unless the server both refused this set for size and named a tier to sell.**
  /// An upgrade offered at any other moment would be the client inventing a reason to
  /// charge, and one offered without the server's own option list would be inventing the
  /// price too.
  final UploadLimitStatus? uploadLimit;

  /// Buys one server-offered tier. Null while another action is in flight.
  final void Function(UploadLimitUpgrade upgrade)? onBuyUploadLimit;

  /// True once the OS has told us the camera is refused (QA-DOC-1 AC5).
  ///
  /// **On the screen, not in a snackbar.** The route reported this through
  /// `ScaffoldMessenger`, and a pushed page here owns no `Scaffold` — `QPage.hierarchical`
  /// wraps it in a `Builder` and a `ColoredBox`, and neither of this feature's screens is
  /// one. The message went to the request wizard's `Scaffold` underneath, behind an opaque
  /// full-screen page, so tapping "Take photos of paper pages" with the camera off did
  /// nothing observable at all.
  final bool isCameraDenied;

  /// Opens the OS settings page for the app. AC5's one-tap recovery.
  final VoidCallback? onOpenSettings;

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
    UploadConstraints constraints, {
    int? attemptedTotalBytes,
  }) => switch (rejection) {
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
    // NPR-1 — names both numbers, because which remedy helps depends on the gap.
    UploadRejection.aggregateTooLarge =>
      constraints.aggregateMaxBytes == null
          ? l10n.docRejectUnsupported
          : l10n.docRejectAggregateTooLarge(
              PhFormats.fileSize(attemptedTotalBytes ?? 0),
              PhFormats.fileSize(constraints.aggregateMaxBytes!),
            ),
  };

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String? refusal = rejectionMessage(
      l10n,
      rejection,
      constraints,
      attemptedTotalBytes: rejectedTotalBytes,
    );
    final UploadLimitStatus? limit = uploadLimit;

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
                padding: AppLayout.pagePadding,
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
                          QIllustrations.scanDocument,
                          height: AppSizing.illustrationMd,
                          semantics: const QImageSemantics.decorative(),
                        ),
                      ),
                      const SizedBox(height: AppSpacing.md),
                      Text(
                        l10n.docAddTitle,
                        style: theme.textTheme.headlineMedium,
                      ),
                      const SizedBox(height: AppSpacing.xs),
                      Text(
                        l10n.docAddIntro,
                        style: theme.textTheme.bodyLarge?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.lg),

                      if (upload case final UploadTask task) ...<Widget>[
                        UploadProgressCard(task: task, onRetry: onRetryUpload),
                        const SizedBox(height: AppSpacing.md),
                      ],

                      // **AC5's recovery, above the routes.** Two of the three routes
                      // need no camera at all, so the state is never a dead end (SF-26):
                      // the copy names Settings and names them.
                      if (isCameraDenied) ...<Widget>[
                        Semantics(
                          liveRegion: true,
                          child: QCard(
                            tone: QCardTone.tinted,
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: <Widget>[
                                Row(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: <Widget>[
                                    Icon(
                                      Icons.no_photography_outlined,
                                      color: theme.colorScheme.error,
                                    ),
                                    const SizedBox(width: AppSpacing.xs),
                                    Expanded(
                                      child: Text(
                                        l10n.docCameraDeniedTitle,
                                        style: theme.textTheme.titleMedium,
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: AppSpacing.xs),
                                Text(
                                  l10n.docCameraDeniedBody,
                                  style: theme.textTheme.bodyMedium,
                                ),
                                if (onOpenSettings
                                    case final VoidCallback open) ...<Widget>[
                                  const SizedBox(height: AppSpacing.sm),
                                  QButton.secondary(
                                    label: l10n.docCameraOpenSettings,
                                    onPressed: open,
                                    icon: Icons.settings_outlined,
                                    analyticsAction:
                                        'open_settings_after_camera_denial',
                                  ),
                                ],
                              ],
                            ),
                          ),
                        ),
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

                      // **The remedy, directly under the refusal it answers** (NPR-1).
                      //
                      // Every number here is the server's: the tiers and their prices come
                      // from `upgradeOptions`, and the balance from `availableBalancePhp`.
                      // Where the wallet does not cover a tier the row says so instead of
                      // offering a debit the server would refuse — a doomed payment is a
                      // worse answer than an honest limitation.
                      if (limit != null && limit.offersUpgrade) ...<Widget>[
                        QCard(
                          tone: QCardTone.tinted,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              Text(
                                l10n.docUploadLimitUpgradeTitle,
                                style: theme.textTheme.titleMedium,
                              ),
                              const SizedBox(height: AppSpacing.sm),
                              for (final UploadLimitUpgrade upgrade
                                  in limit.upgrades)
                                Padding(
                                  padding: const EdgeInsets.only(
                                    bottom: AppSpacing.xs,
                                  ),
                                  child: limit.canAfford(upgrade)
                                      ? QButton.secondary(
                                          label: l10n
                                              .docUploadLimitUpgradeOption(
                                                PhFormats.fileSize(
                                                  upgrade.targetBytes,
                                                ),
                                                PhFormats.currency(
                                                  upgrade.amountPhp,
                                                ),
                                              ),
                                          // SF-08 / SF-30 — the only reason this control
                                          // goes quiet is a debit already in flight, and a
                                          // busy control must say what it is doing rather
                                          // than sit dead with a reason bolted on.
                                          isLoading: onBuyUploadLimit == null,
                                          loadingLabel: l10n.shellLoadingBody,
                                          onPressed: onBuyUploadLimit == null
                                              ? null
                                              : () =>
                                                    onBuyUploadLimit!(upgrade),
                                          analyticsAction:
                                              'document_upload_limit_upgrade',
                                        )
                                      : Text(
                                          l10n.docUploadLimitInsufficientBalance(
                                            PhFormats.currency(
                                              limit.availableBalancePhp ?? 0,
                                            ),
                                          ),
                                          style: theme.textTheme.bodyMedium,
                                        ),
                                ),
                            ],
                          ),
                        ),
                        const SizedBox(height: AppSpacing.md),
                      ],

                      // **Above the routes, not under them** (QA-DOC-1 AC1). The notice
                      // was the last thing in the column, and on a 375x667 screen — the
                      // smallest TS-02 supports — that put it 10 logical pixels below the
                      // fold at 100% and 694 below at 200%. So a user tapped a source and
                      // the OS picker opened over a sentence they had never seen, which is
                      // the one thing the criterion asks for. This screen's own comment
                      // already said the limits are stated "before anything is chosen";
                      // only the placement disagreed.
                      //
                      // Under the refusal on purpose: when a file has just been turned
                      // away, "what you can add" is the answer to the question the refusal
                      // raises.
                      QCard(
                        tone: QCardTone.tinted,
                        child: Text(
                          limitsFor(l10n, constraints),
                          style: theme.textTheme.bodyMedium,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.md),

                      for (final DocumentSource source in DocumentSource.values)
                        Padding(
                          padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                          child: QOptionTile(
                            title: titleFor(l10n, source),
                            description: subtitleFor(l10n, source),
                            icon: iconFor(source),
                            semanticLabel:
                                '${titleFor(l10n, source)}. '
                                '${subtitleFor(l10n, source)}',
                            onTap: () => onChoose(source),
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
