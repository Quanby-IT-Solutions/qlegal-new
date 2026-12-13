import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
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
class AddDocumentScreen extends StatelessWidget {
  const AddDocumentScreen({
    super.key,
    required this.onChoose,
    required this.onBack,
    this.constraints = const UploadConstraints.undecided(),
    this.rejection,
    this.rejectedTotalBytes,
    this.uploadLimitMb,
    this.onChooseUploadLimit,
    this.upload,
    this.onRetryUpload,
    this.isCameraDenied = false,
    this.onOpenSettings,
    this.notice,
    this.isConsultation = false,
  });

  /// A consultation's file is read by a lawyer, not a notary (CON copy sweep).
  final bool isConsultation;

  /// What the refused set came to, so the refusal can name it (NPR-1).
  final int? rejectedTotalBytes;

  /// The aggregate cap chosen for this request, when offering the larger one is the remedy
  /// (NPR-1).
  ///
  /// **Null unless this set was refused for aggregate size.** The cap used to be a tier the
  /// server sold, and the card here listed its prices; it is now a choice between
  /// [uploadLimitBaseMb] and [uploadLimitMaxMb] where the larger adds
  /// [uploadLimitUpgradeQredits] to the notary's quote. Offered at any other moment it would
  /// be the app volunteering a charge nobody asked for, which is the same rule as before
  /// under different billing.
  final int? uploadLimitMb;

  /// Records the larger cap. Null while another action is in flight.
  final void Function(int mb)? onChooseUploadLimit;

  /// True once the OS has told us the camera is refused (QA-DOC-1 AC5).
  ///
  /// **On the screen, not in a snackbar.** A pushed page here owns no `Scaffold`, so a
  /// `ScaffoldMessenger` message went to the wizard's `Scaffold` underneath — behind an
  /// opaque full-screen page — and tapping with the camera off did nothing observable.
  final bool isCameraDenied;

  /// Opens the OS settings page for the app. AC5's one-tap recovery.
  final VoidCallback? onOpenSettings;

  /// What just went wrong, drawn on the page (`WN-291`).
  ///
  /// **The same reason [isCameraDenied] is a field and not a snackbar**, applied to the
  /// other five messages this screen can produce. A pushed page owns no `Scaffold`, so
  /// `ScaffoldMessenger` hands the message to the wizard's one underneath — behind an
  /// opaque full-screen page. A picker that would not open, an upload that failed, a file
  /// the server refused: every one of them was reported into a surface the user cannot
  /// see, which is a tap that does nothing as far as anybody on the phone can tell.
  final String? notice;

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
      };

  static String subtitleFor(
    AppL10n l10n,
    DocumentSource source,
  ) => switch (source) {
    DocumentSource.photos => l10n.docSourcePhotosSubtitle,
    // iCloud is an iPhone source; on Android the line named it anyway (CON-DEV-16).
    DocumentSource.deviceFile =>
      defaultTargetPlatform == TargetPlatform.android
          ? l10n.docSourceFileSubtitleAndroid
          : l10n.docSourceFileSubtitle,
  };

  static IconData iconFor(DocumentSource source) => switch (source) {
    DocumentSource.photos => Icons.photo_camera_outlined,
    DocumentSource.deviceFile => Icons.insert_drive_file_outlined,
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
    UploadRejection.encryptedPdf => l10n.docRejectEncryptedPdf,
    UploadRejection.tooLarge =>
      constraints.maxBytes == null
          // No limit stated on the phone, so this is the server's refusal (CON-21): the
          // per-file limit applied after its own compression. "Unsupported" was the wrong
          // advice for a file whose only problem is its size.
          ? l10n.docRejectTooLargeServer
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

    return QAnalyticsStep(
      flow: 'documents',
      step: 'add_document',
      index: 1,
      count: 2,
      child: SafeArea(
        bottom: false,
        child: Column(
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.symmetric(
                horizontal: AppLayout.pageGutter,
              ),
              child: Row(
                children: <Widget>[
                  QBackControl(
                    label: l10n.commonBack,
                    onPressed: onBack,
                    showLabel: false,
                  ),
                  // Centred on the page rather than on what is left of it, so the back
                  // control's width is held again on the far side.
                  Expanded(
                    child: Center(
                      child: QBrandLockup(
                        height: AppSizing.brandLockupHeight,
                        semantics: QImageSemantics.informative(l10n.appTitle),
                      ),
                    ),
                  ),
                  const SizedBox(width: AppSizing.minTouchTarget),
                ],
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
                      // No eyebrow (`NPH-UI-5`): it read "Add document" over the title
                      // "Add document".
                      Text(
                        l10n.docAddTitle,
                        style: theme.textTheme.displaySmall,
                      ),
                      const SizedBox(height: AppSpacing.xxs),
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

                      // **The cap and the way past it, next to the refusal that named
                      // them** (NPR-1). Drawn only when this set was refused for aggregate
                      // size and the request is not already on the largest cap — a raise
                      // offered at any other moment would be the app volunteering a Qredit
                      // onto the notary's quote.
                      //
                      // **One control, because there is only one move.** The card used to
                      // list the tiers the server sold, with their prices and an
                      // affordability check against the wallet. The cap is no longer bought,
                      // so there is no price to quote and no balance that can refuse it:
                      // from the included cap the only choice is the larger one, and what
                      // it costs is stated in the sentence above it rather than priced in
                      // pesos the client never pays.
                      if (uploadLimitMb case final int current?
                          when uploadLimitRaises(current, uploadLimitMaxMb) &&
                              onChooseUploadLimit != null) ...<Widget>[
                        QCard(
                          tone: QCardTone.tinted,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              Text(
                                l10n.docUploadLimitChoiceTitle,
                                style: theme.textTheme.titleMedium,
                              ),
                              const SizedBox(height: AppSpacing.xs),
                              Text(
                                l10n.docUploadLimitChoiceBody(
                                  PhFormats.fileSize(
                                    uploadLimitMaxBytes(current),
                                  ),
                                  PhFormats.fileSize(
                                    bytesForUploadLimitMb(uploadLimitMaxMb),
                                  ),
                                  uploadLimitUpgradeQredits,
                                ),
                                style: theme.textTheme.bodyMedium,
                              ),
                              const SizedBox(height: AppSpacing.sm),
                              QButton.secondary(
                                label: l10n.docUploadLimitChoiceAction(
                                  PhFormats.fileSize(
                                    bytesForUploadLimitMb(uploadLimitMaxMb),
                                  ),
                                ),
                                // SF-08 / SF-30 — the only reason this control goes quiet
                                // is a write already in flight, and a busy control must say
                                // what it is doing rather than sit dead with a reason
                                // bolted on.
                                isLoading: onChooseUploadLimit == null,
                                loadingLabel: l10n.shellLoadingBody,
                                onPressed: onChooseUploadLimit == null
                                    ? null
                                    : () => onChooseUploadLimit!(
                                        uploadLimitMaxMb,
                                      ),
                                analyticsAction:
                                    'document_upload_limit_upgrade',
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: AppSpacing.md),
                      ],

                      if (notice case final String message) ...<Widget>[
                        Semantics(
                          liveRegion: true,
                          child: QCard(
                            key: const Key('add-document-notice'),
                            tone: QCardTone.tinted,
                            child: Text(
                              message,
                              style: theme.textTheme.bodyMedium,
                            ),
                          ),
                        ),
                        const SizedBox(height: AppSpacing.md),
                      ],

                      // **On the screen, not in a snackbar** (QA-DOC-1 AC5). A pushed
                      // page owns no `Scaffold`, so the message used to land behind this
                      // one and the refused tap did nothing observable at all.
                      if (isCameraDenied) ...<Widget>[
                        Semantics(
                          liveRegion: true,
                          child: QCard(
                            tone: QCardTone.tinted,
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: <Widget>[
                                Text(
                                  l10n.docCameraDeniedTitle,
                                  style: theme.textTheme.titleMedium,
                                ),
                                const SizedBox(height: AppSpacing.xxs),
                                Text(
                                  l10n.docCameraDeniedBody,
                                  style: theme.textTheme.bodyMedium,
                                ),
                                if (onOpenSettings != null) ...<Widget>[
                                  const SizedBox(height: AppSpacing.xs),
                                  QButton.secondary(
                                    label: l10n.docCameraOpenSettings,
                                    onPressed: onOpenSettings,
                                    analyticsAction: 'open_app_settings',
                                  ),
                                ],
                              ],
                            ),
                          ),
                        ),
                        const SizedBox(height: AppSpacing.md),
                      ],

                      // **The reference's tiles, and all three routes.** It draws two —
                      // a file and the camera — and this app also offers the cloud
                      // picker, which is a real destination rather than a variant of the
                      // other two. Laid out as a wrap so a third tile falls onto its own
                      // line instead of squeezing the pair above it.
                      // Web's dropzone: a dashed blue area on a faint blue wash.
                      DecoratedBox(
                        decoration: BoxDecoration(
                          color: theme.colorScheme.primary.withValues(
                            alpha: 0.05,
                          ),
                          borderRadius: AppRadius.cardAll,
                        ),
                        child: QDashedFrame(
                          colour: theme.colorScheme.primary.withValues(
                            alpha: 0.4,
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: <Widget>[
                              Text(
                                l10n.docAttachTitle,
                                style: theme.textTheme.titleMedium,
                              ),
                              Text(
                                l10n.docAttachHelp,
                                style: theme.textTheme.bodySmall,
                              ),
                              const SizedBox(height: AppSpacing.sm),
                              _SourceTiles(
                                key: const Key('upload-alternatives'),
                                onChoose: onChoose,
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      _FactsCard(
                        constraints: constraints,
                        isConsultation: isConsultation,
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

/// The reference's big route tiles: a mark, a name, and what the route does.
class _SourceTiles extends StatelessWidget {
  const _SourceTiles({super.key, required this.onChoose});

  final void Function(DocumentSource source) onChoose;

  /// Above this the tiles take a line each.
  ///
  /// Two tiles across a phone are three words a line at 100%; at 150% they are one, and
  /// SF-03 asks for reflow rather than a pair of ever-narrower columns.
  static const double _stackScale = 1.3;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final bool stacked =
        MediaQuery.textScalerOf(context).scale(1) >= _stackScale;

    final List<Widget> tiles = <Widget>[
      for (final DocumentSource source in DocumentSource.values)
        _SourceTile(
          source: source,
          title: AddDocumentScreen.titleFor(l10n, source),
          description: AddDocumentScreen.subtitleFor(l10n, source),
          onTap: () => onChoose(source),
        ),
    ];

    if (stacked) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          for (final Widget tile in tiles)
            Padding(
              padding: const EdgeInsets.only(
                bottom: AppSizing.minNeighbourSpacing,
              ),
              child: tile,
            ),
        ],
      );
    }
    return LayoutBuilder(
      builder: (BuildContext context, BoxConstraints constraints) {
        final double width =
            (constraints.maxWidth - AppSizing.minNeighbourSpacing) / 2;
        return Wrap(
          spacing: AppSizing.minNeighbourSpacing,
          runSpacing: AppSizing.minNeighbourSpacing,
          children: <Widget>[
            for (final Widget tile in tiles)
              SizedBox(width: width, child: tile),
          ],
        );
      },
    );
  }
}

class _SourceTile extends StatelessWidget {
  const _SourceTile({
    required this.source,
    required this.title,
    required this.description,
    required this.onTap,
  });

  final DocumentSource source;
  final String title;
  final String description;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return QCard(
      key: Key('upload-source-${source.name}'),
      onTap: onTap,
      // `WN-291` — this screen's `_busy` gate is the guard, and it is the only one that
      // can be released when the OS picker never answers. See [QCard.guardsRepeatTaps].
      guardsRepeatTaps: false,
      semanticLabel: '$title. $description',
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          // The platform glyphs stay: a camera, a file and a cloud are concepts the whole
          // world shares, and redrawing them buys unfamiliarity at the price of drawing
          // them.
          Icon(
            AddDocumentScreen.iconFor(source),
            size: AppSizing.illustrationSm,
            color: theme.colorScheme.primary,
          ),
          const SizedBox(height: AppSpacing.sm),
          Text(
            title,
            textAlign: TextAlign.center,
            style: theme.textTheme.titleMedium?.copyWith(
              color: theme.colorScheme.secondary,
            ),
          ),
          const SizedBox(height: AppSpacing.xxs),
          Text(
            description,
            textAlign: TextAlign.center,
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
        ],
      ),
    );
  }
}

/// What the screen can promise about a file, stated before anything is chosen (AC 3).
///
/// **Every row is something the stack actually enforces.** The reference lists five image
/// extensions and a 20 MB ceiling; the server accepts PDF, `.docx` and any image, and its
/// effective ceiling on this route is four gigabytes — the absence of a product limit
/// rather than one (`WN-042`). So the formats row names what the bucket takes, and the
/// size row is drawn only once open item #8 supplies a number.
class _FactsCard extends StatelessWidget {
  const _FactsCard({required this.constraints, this.isConsultation = false});

  final UploadConstraints constraints;
  final bool isConsultation;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final int? maxBytes = constraints.maxBytes;

    return QCard(
      key: const Key('upload-limits'),
      padding: EdgeInsets.zero,
      child: Column(
        children: <Widget>[
          for (final (int index, (String icon, String title, String detail))
              in <(String, String, String)>[
                (
                  QIcons.file,
                  l10n.docFactsFormatsTitle,
                  l10n.docFactsFormatsDetail,
                ),
                if (maxBytes != null)
                  (
                    QIcons.upload,
                    l10n.docFactsSizeTitle,
                    l10n.docFactsSizeDetail(PhFormats.fileSize(maxBytes)),
                  ),
                (
                  QIcons.shieldCheck,
                  isConsultation
                      ? l10n.docFactsSafetyTitleConsultation
                      : l10n.docFactsSafetyTitle,
                  isConsultation
                      ? l10n.docFactsSafetyDetailConsultation
                      : l10n.docFactsSafetyDetail,
                ),
                (
                  QIcons.review,
                  l10n.docFactsClearTitle,
                  l10n.docFactsClearDetail,
                ),
              ].indexed) ...<Widget>[
            if (index > 0)
              Divider(
                height: AppSizing.borderWidth,
                thickness: AppSizing.borderWidth,
                indent: AppSpacing.huge,
                endIndent: AppSpacing.md,
                color: Theme.of(context).colorScheme.outlineVariant,
              ),
            _Fact(icon: icon, title: title, detail: detail),
          ],
        ],
      ),
    );
  }
}

class _Fact extends StatelessWidget {
  const _Fact({required this.icon, required this.title, required this.detail});

  final String icon;
  final String title;
  final String detail;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return Semantics(
      container: true,
      label: '$title. $detail',
      excludeSemantics: true,
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            SizedBox.square(
              dimension: MediaQuery.textScalerOf(
                context,
              ).scale(AppSizing.minTouchTarget),
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: theme.colorScheme.primaryContainer,
                  shape: BoxShape.circle,
                ),
                child: Center(child: QIcon(icon, size: AppSizing.iconMd)),
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  Text(
                    title,
                    style: theme.textTheme.titleSmall?.copyWith(
                      color: theme.colorScheme.secondary,
                    ),
                  ),
                  Text(
                    detail,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
