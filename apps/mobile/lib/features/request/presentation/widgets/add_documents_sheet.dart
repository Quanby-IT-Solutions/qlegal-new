import 'dart:async';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/features/documents/data/document_intake.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/documents/domain/document_type.dart';
import 'package:mobile/features/documents/domain/upload_constraints.dart';
import 'package:mobile/features/documents/domain/upload_limit.dart';
import 'package:mobile/features/documents/presentation/screens/add_document_screen.dart';
import 'package:mobile/features/documents/presentation/sheet_uploads.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/document_preview_page.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/request/presentation/widgets/upload_options_sheet.dart';

/// VD-29 v6 — asks how to add a document, then picks and uploads it right there, with no
/// page of its own. Records the result on the draft the way the wizard's step did
/// (WN-170, MUL-3). Refusals and failures are said on [context]'s messenger.
Future<void> addDocumentFromOptions(BuildContext context, WidgetRef ref) async {
  final DocumentSource? source = await showUploadOptionsSheet(context);
  if (source == null || !context.mounted) return;
  final ScaffoldMessengerState? messenger = ScaffoldMessenger.maybeOf(context);
  final AppL10n l10n = context.l10n;
  final SheetUploadOutcome outcome = await ref
      .read(sheetUploadsProvider.notifier)
      .add(source);
  switch (outcome) {
    case SheetUploadDone(:final IntakeCompleted added):
      final RequestDraft draft = await ref.read(
        requestDraftControllerProvider.future,
      );
      await ref
          .read(requestDraftControllerProvider.notifier)
          .record(
            draft.withDocument(
              RequestDocument(
                fileObjectIds: added.fileObjectIds,
                title: added.title,
                mimeType: added.storedMimeType,
                sizeBytes: added.sizeBytes,
              ),
            ),
          );
      if (added.hasPriorSignatures) {
        messenger?.showSnackBar(
          SnackBar(content: Text(l10n.docPriorSignaturesNotice)),
        );
      }
    case SheetUploadCancelled():
      break;
    case SheetUploadSourceUnavailable():
      messenger?.showSnackBar(
        SnackBar(content: Text(l10n.docSourceUnavailable)),
      );
    case SheetUploadCameraDenied():
      messenger?.showSnackBar(
        SnackBar(
          content: Text(l10n.docCameraDeniedTitle),
          action: SnackBarAction(
            label: l10n.onbCameraOpenSettings,
            onPressed: () => unawaited(
              ref.read(sheetUploadsProvider.notifier).openCameraSettings(),
            ),
          ),
        ),
      );
    case SheetUploadFailed():
      messenger?.showSnackBar(
        SnackBar(content: Text(l10n.docUploadFailedLabel)),
      );
    case SheetUploadRejected(
      :final UploadRejection reason,
      :final int attemptedTotalBytes,
    ):
      final RequestDraft draft = await ref.read(
        requestDraftControllerProvider.future,
      );
      final String message =
          AddDocumentScreen.rejectionMessage(
            l10n,
            reason,
            UploadConstraints(
              aggregateMaxBytes: draft.aggregateUploadMaxBytes,
              attachedBytes: draft.attachedBytes,
            ),
            attemptedTotalBytes: attemptedTotalBytes,
          ) ??
          l10n.docUploadFailedLabel;
      // NPR-1: a set refused for the request's total may fit the larger cap.
      final bool offerLimit =
          reason == UploadRejection.aggregateTooLarge &&
          draft.effectivePurpose != AppointmentPurpose.consultation &&
          draft.uploadLimitMb < uploadLimitMaxMb;
      messenger?.showSnackBar(
        SnackBar(
          content: Text(message),
          duration: const Duration(seconds: 6),
          action: offerLimit
              ? SnackBarAction(
                  label: l10n.docUploadLimitChoiceAction(
                    PhFormats.fileSize(bytesForUploadLimitMb(uploadLimitMaxMb)),
                  ),
                  onPressed: () => unawaited(
                    ref
                        .read(requestDraftControllerProvider.notifier)
                        .record(
                          draft.copyWith(uploadLimitMb: uploadLimitMaxMb),
                        ),
                  ),
                )
              : null,
        ),
      );
  }
}

/// VD-29 — the notarization "Add your documents" step, drawn inside the top sheet.
class AddDocumentsSheetContent extends ConsumerWidget {
  const AddDocumentsSheetContent({
    super.key,
    required this.topInset,
    required this.onClose,
    required this.onContinue,
    this.onBack,
    this.morphFrom,
    this.morphProgress = 1,
  });

  final double topInset;

  /// VD-29 round 3: the back button, top left, returns to step 1 service
  /// selection inside the flow. The X still exits to Home.
  final VoidCallback? onBack;

  /// Height of the service step's sheet, when this step is replacing it.
  final double? morphFrom;
  final double morphProgress;
  final VoidCallback onClose;
  final VoidCallback onContinue;

  static const double emptyFraction = 0.63;
  static const double maxFraction = 0.75;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final Color brand = theme.colorScheme.primary;
    final double screenHeight = MediaQuery.sizeOf(context).height;
    final double navInset = MediaQuery.paddingOf(context).bottom;
    final RequestDraft draft =
        ref.watch(requestDraftControllerProvider).value ?? const RequestDraft();
    final List<PendingUpload> pending = ref.watch(sheetUploadsProvider);
    // VD-29 A: while the sheet morphs from the service step, it keeps that step's height.
    final double? morphHeight = morphFrom == null
        ? null
        : morphFrom! +
              ((screenHeight * emptyFraction) - morphFrom!) * morphProgress;
    final bool showCards = draft.documents.isNotEmpty || pending.isNotEmpty;
    // v6: purpose is optional, so one finished upload is enough.
    final bool canContinue = draft.documents.isNotEmpty;
    final int limitMb = draft.uploadLimitMb;

    return Stack(
      children: <Widget>[
        Positioned(
          top: 0,
          left: 0,
          right: 0,
          child: AnimatedSize(
            duration: const Duration(milliseconds: 280),
            curve: Curves.easeOutCubic,
            alignment: Alignment.topCenter,
            child: Container(
              key: const Key('add-documents-sheet'),
              width: double.infinity,
              constraints: BoxConstraints(
                minHeight: showCards
                    ? 0
                    : morphHeight ?? screenHeight * emptyFraction,
                maxHeight: morphHeight ?? screenHeight * maxFraction,
              ),
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: <Color>[
                    brand,
                    AppPalette.white,
                    const Color(0xFFDCEBFF),
                  ],
                  stops: const <double>[0, 0.5, 1],
                ),
                borderRadius: const BorderRadius.vertical(
                  bottom: Radius.circular(28),
                ),
                boxShadow: <BoxShadow>[
                  BoxShadow(
                    color: AppPalette.navy.withValues(alpha: 0.12),
                    blurRadius: 24,
                    offset: const Offset(0, 8),
                  ),
                ],
              ),
              child: Padding(
                padding: EdgeInsets.fromLTRB(20, topInset + 8, 20, 24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: <Widget>[
                    Row(
                      children: <Widget>[
                        if (onBack != null)
                          Semantics(
                            button: true,
                            label: l10n.commonBack,
                            child: Material(
                              color: AppPalette.white.withValues(alpha: 0.85),
                              shape: const CircleBorder(),
                              child: InkWell(
                                key: const Key('add-documents-back'),
                                customBorder: const CircleBorder(),
                                onTap: onBack,
                                child: const SizedBox(
                                  width: 40,
                                  height: 40,
                                  child: Icon(
                                    Icons.arrow_back,
                                    color: AppPalette.navy,
                                  ),
                                ),
                              ),
                            ),
                          ),
                        const Spacer(),
                        Semantics(
                          button: true,
                          label: l10n.serviceSelectClose,
                          child: Material(
                            color: AppPalette.white.withValues(alpha: 0.85),
                            shape: const CircleBorder(),
                            child: InkWell(
                              key: const Key('add-documents-close'),
                              customBorder: const CircleBorder(),
                              onTap: onClose,
                              child: const SizedBox(
                                width: 40,
                                height: 40,
                                child: Icon(
                                  Icons.close,
                                  color: AppPalette.navy,
                                ),
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                    if (!showCards) ...<Widget>[
                      const SizedBox(height: 36),
                      Semantics(
                        header: true,
                        child: Column(
                          key: const Key('add-documents-heading'),
                          children: <Widget>[
                            Text(
                              l10n.addDocumentsTitleLine1,
                              textAlign: TextAlign.center,
                              style: theme.textTheme.headlineLarge?.copyWith(
                                fontSize: 40,
                                height: 1.15,
                                color: AppPalette.navy,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            Text(
                              l10n.addDocumentsTitleLine2,
                              textAlign: TextAlign.center,
                              style: theme.textTheme.headlineLarge?.copyWith(
                                fontSize: 40,
                                height: 1.15,
                                color: AppPalette.navy.withValues(alpha: 0.6),
                                fontWeight: FontWeight.w400,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        l10n.addDocumentsSubline(limitMb),
                        key: const Key('add-documents-subline'),
                        textAlign: TextAlign.center,
                        style: theme.textTheme.bodyMedium?.copyWith(
                          fontSize: 15,
                          color: AppPalette.darkGray.withValues(alpha: 0.75),
                        ),
                      ),
                      const SizedBox(height: 48),
                      _DashedUploadTile(
                        key: const Key('add-documents-upload-tile'),
                        label: l10n.addDocumentsUpload,
                        enabled: draft.canAttachMore,
                        onTap: () =>
                            unawaited(addDocumentFromOptions(context, ref)),
                      ),
                    ] else ...<Widget>[
                      const SizedBox(height: 16),
                      Flexible(
                        child: ListView(
                          key: const Key('add-documents-list'),
                          shrinkWrap: true,
                          padding: EdgeInsets.zero,
                          children: <Widget>[
                            for (final (int index, RequestDocument document)
                                in draft.documents.indexed) ...<Widget>[
                              if (index > 0) const SizedBox(height: 10),
                              _SheetDocumentCard(
                                key: Key('add-documents-card-$index'),
                                index: index,
                                document: document,
                                onView: () => unawaited(
                                  Navigator.of(
                                    context,
                                    rootNavigator: true,
                                  ).push<void>(
                                    MaterialPageRoute<void>(
                                      builder: (_) => DocumentPreviewPage(
                                        document: document,
                                      ),
                                    ),
                                  ),
                                ),
                                onRemove: () => unawaited(
                                  ref
                                      .read(
                                        requestDraftControllerProvider.notifier,
                                      )
                                      .record(draft.withoutDocumentAt(index)),
                                ),
                                onPurposeChanged: (String next) {
                                  final List<RequestDocument> documents =
                                      <RequestDocument>[...draft.documents];
                                  documents[index] = documents[index]
                                      .withPurpose(next);
                                  unawaited(
                                    ref
                                        .read(
                                          requestDraftControllerProvider
                                              .notifier,
                                        )
                                        .record(
                                          draft.copyWith(documents: documents),
                                        ),
                                  );
                                },
                              ),
                            ],
                            for (final (int i, PendingUpload upload)
                                in pending.indexed) ...<Widget>[
                              if (draft.documents.isNotEmpty || i > 0)
                                const SizedBox(height: 10),
                              _PendingUploadCard(
                                key: Key('add-documents-pending-${upload.id}'),
                                upload: upload,
                              ),
                            ],
                          ],
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
        ),
        Positioned(
          left: 24,
          right: 24,
          bottom: navInset + 16,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              if (showCards) ...<Widget>[
                _SlimUploadRow(
                  key: const Key('add-documents-upload-another'),
                  label: l10n.addDocumentsUploadAnother,
                  enabled: draft.canAttachMore && pending.isEmpty,
                  onTap: () => unawaited(addDocumentFromOptions(context, ref)),
                ),
                const SizedBox(height: 12),
              ],
              SizedBox(
                height: 56,
                width: double.infinity,
                child: FilledButton(
                  key: const Key('add-documents-continue'),
                  onPressed: canContinue && pending.isEmpty ? onContinue : null,
                  style: FilledButton.styleFrom(
                    backgroundColor: brand,
                    foregroundColor: AppPalette.white,
                    disabledBackgroundColor: brand.withValues(alpha: 0.45),
                    disabledForegroundColor: AppPalette.white,
                    shape: const StadiumBorder(),
                    textStyle: theme.textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  // VD-29: step 2 asks for the preferred appointment before session mode.
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      const Icon(Icons.calendar_month_outlined, size: 20),
                      const SizedBox(width: 8),
                      Flexible(
                        child: Text(
                          l10n.preferredAppointmentButton,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _DashedUploadTile extends StatelessWidget {
  const _DashedUploadTile({
    super.key,
    required this.label,
    required this.enabled,
    required this.onTap,
  });

  final String label;
  final bool enabled;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final Color brand = theme.colorScheme.primary;
    return CustomPaint(
      foregroundPainter: _DashedBorderPainter(
        color: enabled ? brand : brand.withValues(alpha: 0.4),
        radius: 16,
      ),
      child: Material(
        color: AppPalette.white.withValues(alpha: 0.7),
        borderRadius: BorderRadius.circular(16),
        child: InkWell(
          borderRadius: BorderRadius.circular(16),
          onTap: enabled ? onTap : null,
          child: SizedBox(
            height: 110,
            width: double.infinity,
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: <Widget>[
                Icon(Icons.upload_outlined, color: brand, size: 28),
                const SizedBox(width: 12),
                Flexible(
                  child: Text(
                    label,
                    style: theme.textTheme.titleMedium?.copyWith(
                      fontSize: 18,
                      color: brand,
                      fontWeight: FontWeight.w600,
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
}

/// v6: the slim "Upload another document" row on the page, above Continue.
class _SlimUploadRow extends StatelessWidget {
  const _SlimUploadRow({
    super.key,
    required this.label,
    required this.enabled,
    required this.onTap,
  });

  final String label;
  final bool enabled;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final Color brand = theme.colorScheme.primary;
    final Color color = enabled ? brand : brand.withValues(alpha: 0.4);
    return CustomPaint(
      foregroundPainter: _DashedBorderPainter(color: color, radius: 12),
      child: Material(
        color: Colors.transparent,
        borderRadius: BorderRadius.circular(12),
        child: InkWell(
          borderRadius: BorderRadius.circular(12),
          onTap: enabled ? onTap : null,
          child: SizedBox(
            height: 40,
            width: double.infinity,
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: <Widget>[
                Icon(Icons.add, color: color, size: 18),
                const SizedBox(width: 8),
                Flexible(
                  child: Text(
                    label,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      fontSize: 14,
                      color: color,
                      fontWeight: FontWeight.w600,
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
}

class _DashedBorderPainter extends CustomPainter {
  const _DashedBorderPainter({required this.color, required this.radius});

  final Color color;
  final double radius;

  @override
  void paint(Canvas canvas, Size size) {
    final Paint paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.5;
    final Path path = Path()
      ..addRRect(
        RRect.fromRectAndRadius(
          (Offset.zero & size).deflate(0.75),
          Radius.circular(radius),
        ),
      );
    for (final ui.PathMetric metric in path.computeMetrics()) {
      double distance = 0;
      while (distance < metric.length) {
        canvas.drawPath(metric.extractPath(distance, distance + 6), paint);
        distance += 11;
      }
    }
  }

  @override
  bool shouldRepaint(_DashedBorderPainter oldDelegate) =>
      oldDelegate.color != color || oldDelegate.radius != radius;
}

/// The small file-type tile: red "PDF", blue "WO" for Word, an image icon for photos.
class _FileTypeIcon extends StatelessWidget {
  const _FileTypeIcon({required this.mimeType, this.name = ''});

  final String? mimeType;
  final String name;

  @override
  Widget build(BuildContext context) {
    final DocumentType? type =
        DocumentType.fromMime(mimeType) ??
        (RegExp(r'\.docx?$', caseSensitive: false).hasMatch(name)
            ? DocumentType.wordDocument
            : null);
    final bool word = type == DocumentType.wordDocument;
    final bool photo = type == DocumentType.photo;
    final Color tint = word || photo
        ? const Color(0xFF2455CE)
        : const Color(0xFFD71920);
    return Container(
      width: 32,
      height: 36,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: tint.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(6),
      ),
      child: photo
          ? Icon(Icons.image_outlined, color: tint, size: 20)
          : Text(
              word ? 'WO' : 'PDF',
              style: Theme.of(context).textTheme.labelSmall?.copyWith(
                color: tint,
                fontSize: 10,
                fontWeight: FontWeight.w700,
              ),
            ),
    );
  }
}

class _SheetDocumentCard extends StatelessWidget {
  const _SheetDocumentCard({
    super.key,
    required this.index,
    required this.document,
    required this.onView,
    required this.onRemove,
    required this.onPurposeChanged,
  });

  final int index;
  final RequestDocument document;
  final VoidCallback onView;
  final VoidCallback onRemove;
  final ValueChanged<String> onPurposeChanged;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final DocumentType? type = DocumentType.fromMime(document.mimeType);
    final String name = document.title.trim().isEmpty
        ? l10n.vidDocsUnnamed(index + 1)
        : document.title;
    final int pages = document.fileObjectIds.length;
    // The intake strips the extension from the title (WN-178), so a converted Word file
    // is told apart by its stored Word type; a converted photo shows its page count only
    // when it has more than one page.
    final bool word =
        type == DocumentType.wordDocument ||
        RegExp(r'\.docx?$', caseSensitive: false).hasMatch(name.trim());
    final String detail = <String>[
      if (document.sizeBytes > 0) PhFormats.fileSize(document.sizeBytes),
      if (pages > 1)
        l10n.addDocumentsPages(pages)
      else if (word)
        l10n.addDocumentsConverted,
    ].join(' · ');

    return Container(
      padding: const EdgeInsets.fromLTRB(12, 10, 4, 12),
      decoration: BoxDecoration(
        color: AppPalette.white,
        borderRadius: BorderRadius.circular(14),
        boxShadow: <BoxShadow>[
          BoxShadow(
            color: AppPalette.navy.withValues(alpha: 0.08),
            blurRadius: 12,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              _FileTypeIcon(mimeType: document.mimeType, name: name),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.titleSmall?.copyWith(
                        fontSize: 14,
                        color: AppPalette.navy,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    if (detail.isNotEmpty) ...<Widget>[
                      const SizedBox(height: 2),
                      Text(
                        detail,
                        style: theme.textTheme.bodySmall?.copyWith(
                          fontSize: 12,
                          color: AppPalette.darkGray.withValues(alpha: 0.75),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              // v6 mockup: the eye sits just left of the trash.
              IconButton(
                key: Key('add-documents-view-$index'),
                tooltip: l10n.addDocumentsView,
                visualDensity: VisualDensity.compact,
                icon: const Icon(Icons.visibility_outlined, size: 20),
                color: AppPalette.darkGray,
                onPressed: onView,
              ),
              IconButton(
                key: Key('add-documents-remove-$index'),
                tooltip: l10n.reqDocumentRemove,
                visualDensity: VisualDensity.compact,
                icon: const Icon(Icons.delete_outline, size: 20),
                color: AppPalette.darkGray,
                onPressed: onRemove,
              ),
            ],
          ),
          const SizedBox(height: 10),
          Padding(
            padding: const EdgeInsets.only(right: 8),
            child: _SheetPurposeField(
              key: ValueKey<String>(
                'add-documents-purpose-${document.fileObjectIds.join(',')}',
              ),
              index: index,
              initial: document.purpose,
              onChanged: onPurposeChanged,
            ),
          ),
        ],
      ),
    );
  }
}

/// v6: a document still being sent, with its own thin progress bar.
class _PendingUploadCard extends StatelessWidget {
  const _PendingUploadCard({super.key, required this.upload});

  final PendingUpload upload;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final Color brand = theme.colorScheme.primary;
    final bool converts =
        DocumentType.fromMime(upload.mimeType) != DocumentType.pdf;
    final int percent = (upload.progress.clamp(0, 1) * 100).round();
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppPalette.white,
        borderRadius: BorderRadius.circular(14),
        boxShadow: <BoxShadow>[
          BoxShadow(
            color: AppPalette.navy.withValues(alpha: 0.08),
            blurRadius: 12,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Row(
        children: <Widget>[
          _FileTypeIcon(mimeType: upload.mimeType, name: upload.name),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  upload.name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.titleSmall?.copyWith(
                    fontSize: 14,
                    color: AppPalette.navy,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 6),
                ClipRRect(
                  borderRadius: BorderRadius.circular(2),
                  child: LinearProgressIndicator(
                    key: Key('add-documents-progress-${upload.id}'),
                    value: upload.progress.clamp(0, 1),
                    minHeight: 4,
                    color: brand,
                    backgroundColor: brand.withValues(alpha: 0.15),
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  l10n.addDocumentsProgress(
                    percent,
                    converts
                        ? l10n.addDocumentsConverting
                        : l10n.addDocumentsUploading,
                  ),
                  style: theme.textTheme.bodySmall?.copyWith(
                    fontSize: 12,
                    color: AppPalette.darkGray.withValues(alpha: 0.75),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _SheetPurposeField extends StatefulWidget {
  const _SheetPurposeField({
    super.key,
    required this.index,
    required this.initial,
    required this.onChanged,
  });

  final int index;
  final String initial;
  final ValueChanged<String> onChanged;

  @override
  State<_SheetPurposeField> createState() => _SheetPurposeFieldState();
}

class _SheetPurposeFieldState extends State<_SheetPurposeField> {
  late final TextEditingController _text = TextEditingController(
    text: widget.initial,
  );

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final OutlineInputBorder border = OutlineInputBorder(
      borderRadius: BorderRadius.circular(8),
      borderSide: BorderSide(color: AppSemanticColors.borderSubtle),
    );
    final TextStyle? label = theme.textTheme.bodySmall?.copyWith(
      fontSize: 11,
      color: AppPalette.darkGray.withValues(alpha: 0.75),
    );
    return TextField(
      key: Key('add-documents-purpose-field-${widget.index}'),
      controller: _text,
      onChanged: widget.onChanged,
      maxLength: 255,
      textCapitalization: TextCapitalization.sentences,
      style: theme.textTheme.bodyMedium?.copyWith(
        fontSize: 13,
        color: AppPalette.navy,
      ),
      decoration: InputDecoration(
        isDense: true,
        counterText: '',
        labelText: l10n.addDocumentsPurposeOptional,
        floatingLabelBehavior: FloatingLabelBehavior.always,
        // Techlead: the label is centred in the notch (the mockup shows it left).
        floatingLabelAlignment: FloatingLabelAlignment.center,
        labelStyle: label,
        floatingLabelStyle: label,
        hintText: l10n.addDocumentsPurposeExample,
        hintStyle: theme.textTheme.bodyMedium?.copyWith(
          fontSize: 13,
          color: AppPalette.darkGray.withValues(alpha: 0.5),
        ),
        contentPadding: const EdgeInsets.symmetric(
          horizontal: 12,
          vertical: 10,
        ),
        constraints: const BoxConstraints(minHeight: 36),
        border: border,
        enabledBorder: border,
        focusedBorder: border.copyWith(
          borderSide: BorderSide(color: theme.colorScheme.primary),
        ),
      ),
    );
  }
}
