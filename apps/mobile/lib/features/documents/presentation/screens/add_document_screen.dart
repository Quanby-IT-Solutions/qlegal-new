import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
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
                      Text(
                        l10n.docAddEyebrow.toUpperCase(),
                        style: theme.extension<QTypography>()!.eyebrow.copyWith(
                          color: theme.colorScheme.primary,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.xxs),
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

                      // **The reference's tiles, and all three routes.** It draws two —
                      // a file and the camera — and this app also offers the cloud
                      // picker, which is a real destination rather than a variant of the
                      // other two. Laid out as a wrap so a third tile falls onto its own
                      // line instead of squeezing the pair above it.
                      _SourceTiles(
                        key: const Key('upload-alternatives'),
                        onChoose: onChoose,
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      _FactsCard(constraints: constraints),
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
  const _FactsCard({required this.constraints});

  final UploadConstraints constraints;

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
                  l10n.docFactsSafetyTitle,
                  l10n.docFactsSafetyDetail,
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
