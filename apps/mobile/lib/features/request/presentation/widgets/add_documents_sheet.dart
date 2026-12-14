import 'dart:async';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/features/documents/data/document_intake.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/request/presentation/widgets/upload_options_sheet.dart';
import 'package:mobile/features/documents/domain/document_type.dart';
import 'package:mobile/features/documents/presentation/screens/add_document_route.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Opens the existing add-document flow with [source] already chosen, so the camera or the
/// file picker opens straight away and every upload, conversion and validation rule is the
/// one DOC-1 already applies. Answers what was uploaded, or null.
Future<IntakeCompleted?> openAddDocumentForSource(
  BuildContext context,
  DocumentSource source,
) {
  return Navigator.of(context, rootNavigator: true).push<IntakeCompleted>(
    MaterialPageRoute<IntakeCompleted>(
      fullscreenDialog: true,
      builder: (BuildContext routeContext) => AddDocumentRoute(
        initialSource: source,
        onBack: () => Navigator.of(routeContext).pop(),
        onAdded: (IntakeCompleted added) =>
            Navigator.of(routeContext).pop(added),
      ),
    ),
  );
}

/// VD-29 A — the notarization "Add your documents" step, drawn inside the top sheet.
class AddDocumentsSheetContent extends ConsumerWidget {
  const AddDocumentsSheetContent({
    super.key,
    required this.topInset,
    required this.onClose,
    required this.onContinue,
    this.morphFrom,
    this.morphProgress = 1,
  });

  final double topInset;

  /// Height of the service step's sheet, when this step is replacing it.
  final double? morphFrom;
  final double morphProgress;
  final VoidCallback onClose;
  final VoidCallback onContinue;

  static const double emptyFraction = 0.63;
  static const double maxFraction = 0.75;

  Future<void> _upload(BuildContext context, WidgetRef ref) async {
    final DocumentSource? source = await showUploadOptionsSheet(context);
    if (source == null || !context.mounted) return;
    final IntakeCompleted? added = await openAddDocumentForSource(
      context,
      source,
    );
    if (added == null) return;
    final RequestDraft draft = await ref.read(
      requestDraftControllerProvider.future,
    );
    // The same record the wizard's own add-document step writes (WN-170, MUL-3).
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
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final Color brand = theme.colorScheme.primary;
    final double screenHeight = MediaQuery.sizeOf(context).height;
    final double navInset = MediaQuery.paddingOf(context).bottom;
    final RequestDraft draft =
        ref.watch(requestDraftControllerProvider).value ?? const RequestDraft();
    // VD-29 A: while the sheet morphs from the service step, it keeps that step's height.
    final double? morphHeight = morphFrom == null
        ? null
        : morphFrom! +
              ((screenHeight * emptyFraction) - morphFrom!) * morphProgress;
    final bool hasDocuments = draft.documents.isNotEmpty;
    final bool canContinue = draft.isComplete(RequestStep.document);
    final int limitMb = draft.uploadLimitMb;

    final Widget uploadTile = _DashedUploadTile(
      key: const Key('add-documents-upload-tile'),
      label: hasDocuments
          ? l10n.addDocumentsUploadAnother
          : l10n.addDocumentsUpload,
      enabled: draft.canAttachMore,
      onTap: () => unawaited(_upload(context, ref)),
    );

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
                minHeight: morphHeight ?? screenHeight * emptyFraction,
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
                    Align(
                      alignment: Alignment.centerRight,
                      child: Semantics(
                        button: true,
                        label: l10n.serviceSelectClose,
                        child: Material(
                          color: AppPalette.white.withValues(alpha: 0.35),
                          shape: const CircleBorder(),
                          child: InkWell(
                            key: const Key('add-documents-close'),
                            customBorder: const CircleBorder(),
                            onTap: onClose,
                            child: const SizedBox(
                              width: 40,
                              height: 40,
                              child: Icon(Icons.close, color: AppPalette.navy),
                            ),
                          ),
                        ),
                      ),
                    ),
                    if (!hasDocuments) ...<Widget>[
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
                      uploadTile,
                    ] else ...<Widget>[
                      const SizedBox(height: 24),
                      Flexible(
                        child: ListView(
                          key: const Key('add-documents-list'),
                          shrinkWrap: true,
                          padding: EdgeInsets.zero,
                          children: <Widget>[
                            for (final (int index, RequestDocument document)
                                in draft.documents.indexed) ...<Widget>[
                              _SheetDocumentCard(
                                key: Key('add-documents-card-$index'),
                                index: index,
                                document: document,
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
                              const SizedBox(height: 16),
                            ],
                            uploadTile,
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
          bottom: navInset + 24,
          child: SizedBox(
            height: 56,
            child: FilledButton(
              key: const Key('add-documents-continue'),
              onPressed: canContinue ? onContinue : null,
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
              child: Text(l10n.commonContinue),
            ),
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

class _DashedBorderPainter extends CustomPainter {
  const _DashedBorderPainter({required this.color});

  final Color color;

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
          const Radius.circular(16),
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
      oldDelegate.color != color;
}

class _SheetDocumentCard extends StatelessWidget {
  const _SheetDocumentCard({
    super.key,
    required this.index,
    required this.document,
    required this.onRemove,
    required this.onPurposeChanged,
  });

  final int index;
  final RequestDocument document;
  final VoidCallback onRemove;
  final ValueChanged<String> onPurposeChanged;

  /// The draft keeps only the stored type, so a Word file or photo that was converted is
  /// recognised by the extension of the name the user gave the original file.
  static bool _convertedFromName(String title) => RegExp(
    r'\.(docx?|jpe?g|png|heic|heif|webp)$',
    caseSensitive: false,
  ).hasMatch(title.trim());

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final DocumentType? type = DocumentType.fromMime(document.mimeType);
    final bool word = type == DocumentType.wordDocument;
    final bool photo = type == DocumentType.photo;
    final Color tint = word || photo
        ? const Color(0xFF2455CE)
        : const Color(0xFFD71920);
    final String mark = word ? 'W' : 'PDF';
    final String name = document.title.trim().isEmpty
        ? l10n.vidDocsUnnamed(index + 1)
        : document.title;
    final int pages = document.fileObjectIds.length;
    final String detail = <String>[
      if (document.sizeBytes > 0) PhFormats.fileSize(document.sizeBytes),
      if (pages > 1)
        l10n.addDocumentsPages(pages)
      else if (type == DocumentType.pdf && _convertedFromName(document.title))
        l10n.addDocumentsConverted,
    ].join(' · ');

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppPalette.white,
        borderRadius: BorderRadius.circular(16),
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
              Container(
                width: 48,
                height: 56,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: tint.withValues(alpha: 0.1),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: photo
                    ? Icon(Icons.image_outlined, color: tint)
                    : Text(
                        mark,
                        style: theme.textTheme.labelLarge?.copyWith(
                          color: tint,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.titleMedium?.copyWith(
                        fontSize: 17,
                        color: AppPalette.navy,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    if (detail.isNotEmpty) ...<Widget>[
                      const SizedBox(height: 4),
                      Text(
                        detail,
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: AppPalette.darkGray.withValues(alpha: 0.75),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              IconButton(
                key: Key('add-documents-remove-$index'),
                tooltip: l10n.reqDocumentRemove,
                icon: const Icon(Icons.delete_outline),
                color: AppPalette.darkGray,
                onPressed: onRemove,
              ),
            ],
          ),
          // FLOW-5: every notarization document says why, as on the existing step.
          const SizedBox(height: 8),
          _SheetPurposeField(
            key: ValueKey<String>(
              'add-documents-purpose-${document.fileObjectIds.join(',')}',
            ),
            index: index,
            initial: document.purpose,
            onChanged: onPurposeChanged,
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
    final AppL10n l10n = context.l10n;
    return QTextField(
      key: Key('add-documents-purpose-field-${widget.index}'),
      label: l10n.reqDocumentPurposeLabel,
      controller: _text,
      hintText: l10n.reqDocumentPurposeHint,
      textCapitalization: TextCapitalization.sentences,
      onChanged: widget.onChanged,
    );
  }
}
