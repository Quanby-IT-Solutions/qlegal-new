import 'dart:async';
import 'dart:ui' show FlutterView;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/features/documents/domain/document_type.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/document_preview_page.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';

/// VD-29 step 4 — "Document details": per-document signer count and "I am not a signer",
/// with the documents bottom sheet, drawn over the client tabs inside the + flow.
class DocumentDetailsContent extends ConsumerStatefulWidget {
  const DocumentDetailsContent({
    super.key,
    required this.topInset,
    required this.onBack,
    required this.onClose,
    required this.onNoDocuments,
    required this.onSent,
  });

  final double topInset;
  final VoidCallback onBack;

  /// VD-29 job C: the X exits to Home, sliding the + flow up.
  final VoidCallback onClose;

  /// The last document was deleted: back to the documents step.
  final VoidCallback onNoDocuments;

  /// The request was sent; the wizard shows the confirmation.
  final VoidCallback onSent;

  @override
  ConsumerState<DocumentDetailsContent> createState() =>
      _DocumentDetailsContentState();
}

class _DocumentDetailsContentState
    extends ConsumerState<DocumentDetailsContent> {
  static const Color amber = Color(0xFFE07B00);
  static const Color green = Color(0xFF1E9E5A);

  int _selected = 0;
  bool _expanded = false;
  bool _sending = false;
  String? _failure;

  Future<void> _record(RequestDraft next) =>
      ref.read(requestDraftControllerProvider.notifier).record(next);

  Future<void> _updateDocument(
    int index,
    RequestDocument Function(RequestDocument) change,
  ) async {
    final RequestDraft draft = await ref.read(
      requestDraftControllerProvider.future,
    );
    if (index < 0 || index >= draft.documents.length) return;
    final List<RequestDocument> documents = <RequestDocument>[
      ...draft.documents,
    ];
    documents[index] = change(documents[index]);
    await _record(draft.copyWith(documents: documents));
  }

  Future<void> _primary(List<RequestDocument> documents) async {
    if (documents.isEmpty || _sending) return;
    final int current = _selected.clamp(0, documents.length - 1);
    // Send once every document is set, counting the current one as set by this press.
    if (_lastToSet(documents, current)) {
      if (!documents[current].detailsSet) {
        await _updateDocument(
          current,
          (RequestDocument d) => d.withSigners(
            signerCount: d.effectiveSignerCount,
            detailsSet: true,
          ),
        );
      }
      await _send();
      return;
    }
    await _updateDocument(
      current,
      (RequestDocument d) =>
          d.withSigners(signerCount: d.effectiveSignerCount, detailsSet: true),
    );
    final RequestDraft after = await ref.read(
      requestDraftControllerProvider.future,
    );
    final int n = after.documents.length;
    for (int step = 1; step <= n; step++) {
      final int i = (current + step) % n;
      if (!after.documents[i].detailsSet) {
        if (mounted) setState(() => _selected = i);
        return;
      }
    }
  }

  /// True when every document other than [current] is already set, so this press
  /// sets the last one (with 1 document, always).
  static bool _lastToSet(List<RequestDocument> documents, int current) {
    for (int i = 0; i < documents.length; i++) {
      if (i != current && !documents[i].detailsSet) return false;
    }
    return true;
  }

  Future<void> _send() async {
    setState(() {
      _sending = true;
      _failure = null;
    });
    await ref.read(requestSubmissionControllerProvider.notifier).submit();
    if (!mounted) return;
    final AsyncValue<SubmittedRequest?> result = ref.read(
      requestSubmissionControllerProvider,
    );
    setState(() => _sending = false);
    if (result.value != null) {
      widget.onSent();
    } else if (result.hasError) {
      setState(() => _failure = context.l10n.documentDetailsSendFailed);
    }
  }

  Future<void> _delete(int index) async {
    final AppL10n l10n = context.l10n;
    final bool? confirmed = await showDialog<bool>(
      context: context,
      builder: (BuildContext context) => AlertDialog(
        key: const Key('document-details-delete-dialog'),
        title: Text(l10n.documentDetailsDeleteTitle),
        content: Text(l10n.documentDetailsDeleteBody),
        actions: <Widget>[
          TextButton(
            key: const Key('document-details-delete-cancel'),
            onPressed: () => Navigator.of(context).pop(false),
            child: Text(l10n.commonCancel),
          ),
          TextButton(
            key: const Key('document-details-delete-confirm'),
            onPressed: () => Navigator.of(context).pop(true),
            child: Text(l10n.documentDetailsDelete),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    final RequestDraft draft = await ref.read(
      requestDraftControllerProvider.future,
    );
    final RequestDraft next = draft.withoutDocumentAt(index);
    await _record(next);
    if (!mounted) return;
    if (next.documents.isEmpty) {
      widget.onNoDocuments();
      return;
    }
    setState(() {
      if (_selected > index || _selected >= next.documents.length) {
        _selected = (_selected - (index <= _selected ? 1 : 0)).clamp(
          0,
          next.documents.length - 1,
        );
      }
    });
  }

  /// The "i" on the non-signer card: what ticking it means. There was no info
  /// control before; the sheet reuses the existing explanation string.
  Future<void> _showNotSignerInfo() {
    final AppL10n l10n = context.l10n;
    return showModalBottomSheet<void>(
      context: context,
      useRootNavigator: true,
      backgroundColor: Colors.white,
      showDragHandle: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (BuildContext sheetContext) => SafeArea(
        child: Padding(
          key: const Key('document-details-not-signer-info-sheet'),
          padding: const EdgeInsets.fromLTRB(24, 0, 24, 24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Text(
                l10n.documentDetailsNotSignerCardTitle,
                style: Theme.of(sheetContext).textTheme.titleMedium?.copyWith(
                  color: _DetailsPalette.navy,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                l10n.documentDetailsNotSignerHelper,
                style: Theme.of(
                  sheetContext,
                ).textTheme.bodyMedium?.copyWith(color: _DetailsPalette.muted),
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _preview(RequestDocument document) {
    unawaited(
      Navigator.of(context, rootNavigator: true).push<void>(
        MaterialPageRoute<void>(
          builder: (_) => DocumentPreviewPage(document: document),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final RequestDraft draft =
        ref.watch(requestDraftControllerProvider).value ?? const RequestDraft();
    final List<RequestDocument> documents = draft.documents;
    if (documents.isEmpty) return const SizedBox.shrink();
    final int selected = _selected.clamp(0, documents.length - 1);
    final RequestDocument current = documents[selected];
    final int count = current.effectiveSignerCount;
    final int setCount = documents
        .where((RequestDocument d) => d.detailsSet)
        .length;
    final bool allSet =
        setCount == documents.length || _lastToSet(documents, selected);
    // Inside the shell body, the Scaffold (extendBody, bottom nav bar) rewrites
    // both MediaQuery padding.bottom (adds the hidden nav bar's height) and
    // viewPadding.bottom (0). Read the device safe-area inset from the view
    // itself, as the root-navigator sheets get.
    final FlutterView view = View.of(context);
    final double navInset = view.viewPadding.bottom / view.devicePixelRatio;

    final Widget pill = SizedBox(
      height: 56,
      width: double.infinity,
      child: FilledButton(
        key: const Key('document-details-primary'),
        onPressed: _sending ? null : () => unawaited(_primary(documents)),
        style: FilledButton.styleFrom(
          backgroundColor: _DetailsPalette.brand,
          foregroundColor: AppPalette.white,
          shape: const StadiumBorder(),
          textStyle: theme.textTheme.titleMedium?.copyWith(
            fontWeight: FontWeight.w600,
          ),
        ),
        child: _sending
            ? const SizedBox(
                width: 22,
                height: 22,
                child: CircularProgressIndicator(
                  strokeWidth: 2,
                  color: AppPalette.white,
                ),
              )
            : Row(
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  Flexible(
                    child: Text(
                      allSet
                          ? l10n.documentDetailsSendRequest
                          : l10n.documentDetailsNextDocument,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                  const SizedBox(width: 6),
                  const Icon(Icons.chevron_right, size: 22),
                ],
              ),
      ),
    );

    return ColoredBox(
      color: _DetailsPalette.background,
      child: Stack(
        children: <Widget>[
          const Positioned.fill(
            child: ExcludeSemantics(
              child: CustomPaint(
                key: Key('document-details-backdrop'),
                painter: _DetailsBackdropPainter(),
              ),
            ),
          ),
          Positioned.fill(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                SizedBox(height: widget.topInset + 8),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: Stack(
                    alignment: Alignment.center,
                    children: <Widget>[
                      Align(
                        alignment: Alignment.centerLeft,
                        child: _RoundTopButton(
                          key: const Key('document-details-back'),
                          icon: Icons.arrow_back,
                          label: l10n.commonBack,
                          onTap: widget.onBack,
                        ),
                      ),
                      Semantics(
                        header: true,
                        child: Text(
                          l10n.documentDetailsTitle,
                          style: theme.textTheme.titleMedium?.copyWith(
                            fontSize: 18,
                            color: _DetailsPalette.navy,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                      Align(
                        alignment: Alignment.centerRight,
                        child: _RoundTopButton(
                          key: const Key('document-details-close'),
                          icon: Icons.close,
                          label: l10n.serviceSelectClose,
                          onTap: widget.onClose,
                        ),
                      ),
                    ],
                  ),
                ),
                Expanded(
                  child: ListView(
                    padding: const EdgeInsets.fromLTRB(20, 28, 20, 220),
                    children: <Widget>[
                      Row(
                        children: <Widget>[
                          Container(
                            key: const Key('document-details-illustration'),
                            width: 96,
                            height: 96,
                            decoration: BoxDecoration(
                              color: _DetailsPalette.tile,
                              borderRadius: BorderRadius.circular(20),
                              boxShadow: <BoxShadow>[
                                BoxShadow(
                                  color: _DetailsPalette.navy.withValues(
                                    alpha: 0.08,
                                  ),
                                  blurRadius: 16,
                                  offset: const Offset(0, 6),
                                ),
                              ],
                            ),
                            child: const ExcludeSemantics(
                              child: CustomPaint(
                                painter: _SignersIllustrationPainter(),
                              ),
                            ),
                          ),
                          const SizedBox(width: 16),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: <Widget>[
                                Text(
                                  l10n.documentDetailsSignersTitle,
                                  style: theme.textTheme.titleLarge?.copyWith(
                                    fontSize: 20,
                                    color: _DetailsPalette.navy,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                                const SizedBox(height: 6),
                                Text(
                                  l10n.documentDetailsSignersHelper,
                                  style: theme.textTheme.bodyMedium?.copyWith(
                                    color: _DetailsPalette.muted,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 32),
                      Center(
                        child: Container(
                          key: const Key('document-details-stepper'),
                          constraints: const BoxConstraints(minWidth: 230),
                          height: 64,
                          padding: const EdgeInsets.symmetric(horizontal: 4),
                          decoration: BoxDecoration(
                            color: _DetailsPalette.pill,
                            borderRadius: BorderRadius.circular(32),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: <Widget>[
                              _StepperButton(
                                key: const Key('document-details-minus'),
                                icon: Icons.remove,
                                label: l10n.documentDetailsFewerSigners,
                                onTap: count > 1
                                    ? () => unawaited(
                                        _updateDocument(
                                          selected,
                                          (RequestDocument d) => d.withSigners(
                                            signerCount: count - 1,
                                          ),
                                        ),
                                      )
                                    : null,
                              ),
                              SizedBox(
                                width: 88,
                                child: Text(
                                  '$count',
                                  key: const Key('document-details-count'),
                                  textAlign: TextAlign.center,
                                  style: theme.textTheme.headlineMedium
                                      ?.copyWith(
                                        fontSize: 28,
                                        color: _DetailsPalette.navy,
                                        fontWeight: FontWeight.w700,
                                      ),
                                ),
                              ),
                              _StepperButton(
                                key: const Key('document-details-plus'),
                                icon: Icons.add,
                                label: l10n.documentDetailsMoreSigners,
                                onTap: count < RequestDraft.maxSigners
                                    ? () => unawaited(
                                        _updateDocument(
                                          selected,
                                          (RequestDocument d) => d.withSigners(
                                            signerCount: count + 1,
                                          ),
                                        ),
                                      )
                                    : null,
                              ),
                            ],
                          ),
                        ),
                      ),
                      if (count >= 2) ...<Widget>[
                        const SizedBox(height: 32),
                        Material(
                          color: _DetailsPalette.card,
                          borderRadius: BorderRadius.circular(16),
                          child: InkWell(
                            key: const Key('document-details-not-signer'),
                            borderRadius: BorderRadius.circular(16),
                            onTap: () => unawaited(
                              _updateDocument(
                                selected,
                                (RequestDocument d) => d.withSigners(
                                  requesterNotSigner: !d.requesterNotSigner,
                                ),
                              ),
                            ),
                            child: Container(
                              padding: const EdgeInsets.fromLTRB(14, 12, 8, 12),
                              decoration: BoxDecoration(
                                borderRadius: BorderRadius.circular(16),
                                border: Border.all(
                                  color: _DetailsPalette.cardBorder,
                                ),
                              ),
                              child: Row(
                                children: <Widget>[
                                  SizedBox(
                                    width: 24,
                                    height: 24,
                                    child: Checkbox(
                                      value: current.requesterNotSigner,
                                      activeColor: _DetailsPalette.brand,
                                      shape: RoundedRectangleBorder(
                                        borderRadius: BorderRadius.circular(6),
                                      ),
                                      side: const BorderSide(
                                        color: _DetailsPalette.brand,
                                        width: 1.6,
                                      ),
                                      onChanged: (bool? v) => unawaited(
                                        _updateDocument(
                                          selected,
                                          (RequestDocument d) => d.withSigners(
                                            requesterNotSigner: v ?? false,
                                          ),
                                        ),
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: <Widget>[
                                        Text(
                                          l10n.documentDetailsNotSignerCardTitle,
                                          style: theme.textTheme.titleSmall
                                              ?.copyWith(
                                                color: _DetailsPalette.navy,
                                                fontWeight: FontWeight.w700,
                                              ),
                                        ),
                                        const SizedBox(height: 4),
                                        Text(
                                          l10n.documentDetailsNotSignerCardHelper,
                                          style: theme.textTheme.bodySmall
                                              ?.copyWith(
                                                color: _DetailsPalette.muted,
                                              ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  IconButton(
                                    key: const Key(
                                      'document-details-not-signer-info',
                                    ),
                                    tooltip: l10n
                                        .documentDetailsNotSignerInfoTooltip,
                                    onPressed: () =>
                                        unawaited(_showNotSignerInfo()),
                                    icon: Container(
                                      width: 32,
                                      height: 32,
                                      decoration: const BoxDecoration(
                                        color: _DetailsPalette.infoCircle,
                                        shape: BoxShape.circle,
                                      ),
                                      child: const Icon(
                                        Icons.info_outline,
                                        size: 18,
                                        color: _DetailsPalette.brand,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ],
                      if (_failure != null) ...<Widget>[
                        const SizedBox(height: 16),
                        Text(
                          _failure!,
                          key: const Key('document-details-failure'),
                          style: theme.textTheme.bodyMedium?.copyWith(
                            color: theme.colorScheme.error,
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ],
            ),
          ),
          if (_expanded)
            Positioned.fill(
              child: GestureDetector(
                key: const Key('document-details-scrim'),
                onTap: () => setState(() => _expanded = false),
                child: ColoredBox(color: Colors.black.withValues(alpha: 0.45)),
              ),
            ),
          Positioned(
            left: 0,
            right: 0,
            bottom: 0,
            child: GestureDetector(
              onVerticalDragEnd: (DragEndDetails d) {
                final double v = d.primaryVelocity ?? 0;
                if (v < -100) setState(() => _expanded = true);
                if (v > 100) setState(() => _expanded = false);
              },
              child: Container(
                key: const Key('document-details-bottom-sheet'),
                decoration: BoxDecoration(
                  color: AppPalette.white,
                  borderRadius: const BorderRadius.vertical(
                    top: Radius.circular(24),
                  ),
                  boxShadow: <BoxShadow>[
                    BoxShadow(
                      color: AppPalette.navy.withValues(alpha: 0.10),
                      blurRadius: 20,
                      offset: const Offset(0, -4),
                    ),
                  ],
                ),
                padding: EdgeInsets.fromLTRB(16, 8, 16, navInset),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: <Widget>[
                    Container(
                      key: const Key('document-details-handle'),
                      width: 40,
                      height: 4,
                      decoration: BoxDecoration(
                        color: AppSemanticColors.borderSubtle,
                        borderRadius: BorderRadius.circular(2),
                      ),
                    ),
                    const SizedBox(height: 12),
                    if (!_expanded)
                      _CollapsedRow(
                        document: current,
                        position: l10n.documentDetailsPosition(
                          selected + 1,
                          documents.length,
                        ),
                        onTap: () => setState(() => _expanded = true),
                      )
                    else ...<Widget>[
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 4),
                        child: Row(
                          children: <Widget>[
                            Expanded(
                              child: Text(
                                l10n.documentDetailsDocuments,
                                style: theme.textTheme.titleMedium?.copyWith(
                                  color: AppPalette.navy,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                            Text(
                              l10n.documentDetailsSetCount(
                                setCount,
                                documents.length,
                              ),
                              key: const Key('document-details-set-count'),
                              style: theme.textTheme.bodyMedium?.copyWith(
                                color: AppPalette.darkGray.withValues(
                                  alpha: 0.7,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 12),
                      ConstrainedBox(
                        constraints: BoxConstraints(
                          maxHeight: MediaQuery.sizeOf(context).height * 0.45,
                        ),
                        child: ListView(
                          shrinkWrap: true,
                          padding: EdgeInsets.zero,
                          children: <Widget>[
                            for (final (int i, RequestDocument d)
                                in documents.indexed) ...<Widget>[
                              if (i > 0) const SizedBox(height: 10),
                              _DocumentRow(
                                index: i,
                                document: d,
                                selected: i == selected,
                                onSelect: () => setState(() => _selected = i),
                                onView: () => _preview(d),
                                onDelete: () => unawaited(_delete(i)),
                              ),
                            ],
                          ],
                        ),
                      ),
                    ],
                    const SizedBox(height: 12),
                    pill,
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _StepperButton extends StatelessWidget {
  const _StepperButton({
    super.key,
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      enabled: onTap != null,
      label: label,
      child: DecoratedBox(
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          boxShadow: <BoxShadow>[
            BoxShadow(
              color: _DetailsPalette.navy.withValues(alpha: 0.10),
              blurRadius: 10,
              offset: const Offset(0, 3),
            ),
          ],
        ),
        child: Material(
          color: AppPalette.white,
          shape: const CircleBorder(),
          child: InkWell(
            customBorder: const CircleBorder(),
            onTap: onTap,
            child: SizedBox(
              width: 56,
              height: 56,
              child: Icon(
                icon,
                color: onTap == null
                    ? _DetailsPalette.navy.withValues(alpha: 0.3)
                    : _DetailsPalette.navy,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

bool _isWord(RequestDocument d) {
  final DocumentType? type = DocumentType.fromMime(d.mimeType);
  return type == DocumentType.wordDocument ||
      RegExp(r'\.docx?$', caseSensitive: false).hasMatch(d.title);
}

class _FileIcon extends StatelessWidget {
  const _FileIcon({required this.document, this.size = 28});

  final RequestDocument document;
  final double size;

  @override
  Widget build(BuildContext context) {
    final bool word = _isWord(document);
    final Color tint = word ? const Color(0xFF2455CE) : const Color(0xFFD71920);
    return Container(
      width: size,
      height: size + 4,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: tint.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(6),
      ),
      child: word
          ? Text(
              'W',
              style: TextStyle(
                color: tint,
                fontSize: 12,
                fontWeight: FontWeight.w700,
              ),
            )
          : Icon(Icons.picture_as_pdf, color: tint, size: size * 0.65),
    );
  }
}

class _CollapsedRow extends StatelessWidget {
  const _CollapsedRow({
    required this.document,
    required this.position,
    required this.onTap,
  });

  final RequestDocument document;
  final String position;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return InkWell(
      key: const Key('document-details-collapsed-row'),
      borderRadius: BorderRadius.circular(12),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppSemanticColors.borderSubtle),
        ),
        child: Row(
          children: <Widget>[
            _FileIcon(document: document),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    document.title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: theme.textTheme.titleSmall?.copyWith(
                      color: AppPalette.navy,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  Text(
                    position,
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: AppPalette.darkGray.withValues(alpha: 0.7),
                    ),
                  ),
                ],
              ),
            ),
            const Icon(Icons.keyboard_arrow_up, color: AppPalette.navy),
          ],
        ),
      ),
    );
  }
}

class _DocumentRow extends StatelessWidget {
  const _DocumentRow({
    required this.index,
    required this.document,
    required this.selected,
    required this.onSelect,
    required this.onView,
    required this.onDelete,
  });

  final int index;
  final RequestDocument document;
  final bool selected;
  final VoidCallback onSelect;
  final VoidCallback onView;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final Color brand = theme.colorScheme.primary;
    final bool set = document.detailsSet;
    return Material(
      color: AppPalette.white,
      borderRadius: BorderRadius.circular(12),
      child: InkWell(
        key: Key('document-details-row-$index'),
        borderRadius: BorderRadius.circular(12),
        onTap: onSelect,
        child: Container(
          padding: const EdgeInsets.fromLTRB(8, 10, 4, 10),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: AppSemanticColors.borderSubtle),
          ),
          child: Row(
            children: <Widget>[
              Container(
                key: Key('document-details-radio-cell-$index'),
                padding: const EdgeInsets.all(2),
                decoration: BoxDecoration(
                  color: selected
                      ? brand.withValues(alpha: 0.12)
                      : Colors.transparent,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Icon(
                  selected
                      ? Icons.radio_button_checked
                      : Icons.radio_button_unchecked,
                  key: Key('document-details-radio-$index'),
                  color: selected ? brand : AppPalette.darkGray,
                ),
              ),
              const SizedBox(width: 8),
              _FileIcon(document: document, size: 26),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      document.title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.titleSmall?.copyWith(
                        color: AppPalette.navy,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Row(
                      children: <Widget>[
                        Flexible(
                          child: Text(
                            set
                                ? l10n.documentDetailsSignersSet(
                                    document.effectiveSignerCount,
                                  )
                                : l10n.documentDetailsNotSet,
                            style: theme.textTheme.bodySmall?.copyWith(
                              color: set
                                  ? AppPalette.darkGray.withValues(alpha: 0.75)
                                  : _DocumentDetailsContentState.amber,
                            ),
                          ),
                        ),
                        if (set) ...<Widget>[
                          const SizedBox(width: 4),
                          const Icon(
                            Icons.check_circle,
                            size: 14,
                            color: _DocumentDetailsContentState.green,
                          ),
                        ],
                      ],
                    ),
                  ],
                ),
              ),
              IconButton(
                key: Key('document-details-view-$index'),
                tooltip: l10n.addDocumentsView,
                icon: const Icon(Icons.visibility_outlined),
                color: AppPalette.navy,
                onPressed: onView,
              ),
              IconButton(
                key: Key('document-details-delete-$index'),
                tooltip: l10n.documentDetailsDelete,
                icon: const Icon(Icons.delete_outline),
                color: AppPalette.navy,
                onPressed: onDelete,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// The redesign's palette for Document details.
abstract final class _DetailsPalette {
  static const Color background = Color(0xFFF5F8FD);
  static const Color navy = Color(0xFF0F2557);
  static const Color brand = Color(0xFF1E5BD8);
  static const Color tile = Color(0xFFE3EDFC);
  static const Color pill = Color(0xFFE8F0FC);
  static const Color card = Color(0xFFF8FAFE);
  static const Color cardBorder = Color(0xFFE1E9F6);
  static const Color infoCircle = Color(0xFFE3EDFC);
  static const Color muted = Color(0xFF6B7690);
  static const Color wave = Color(0xFFE6EEFB);
  static const Color waveLine = Color(0xFFD6E3F8);
}

/// Faint large curved light-blue waves in the top-left and bottom-right corners.
class _DetailsBackdropPainter extends CustomPainter {
  const _DetailsBackdropPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final double w = size.width;
    final double h = size.height;
    final Paint fill = Paint()
      ..color = _DetailsPalette.wave.withValues(alpha: 0.75);
    final Paint line = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.5
      ..color = _DetailsPalette.waveLine.withValues(alpha: 0.8);

    // Top-left: a soft blob running off the corner, with curved lines over it.
    final Path topLeft = Path()
      ..moveTo(0, 0)
      ..lineTo(w * 0.62, 0)
      ..cubicTo(w * 0.50, h * 0.06, w * 0.34, h * 0.05, w * 0.24, h * 0.12)
      ..cubicTo(w * 0.12, h * 0.20, w * 0.08, h * 0.26, 0, h * 0.30)
      ..close();
    canvas.drawPath(topLeft, fill);
    for (int i = 0; i < 3; i++) {
      final double d = i * 18.0;
      final Path p = Path()
        ..moveTo(w * 0.70 + d * 0.4, -4)
        ..cubicTo(
          w * 0.52 + d,
          h * 0.08 + d * 0.3,
          w * 0.26 + d,
          h * 0.06 + d * 0.4,
          -4,
          h * 0.34 + d,
        );
      canvas.drawPath(p, line);
    }

    // Bottom-right: the mirrored blob and lines.
    final Path bottomRight = Path()
      ..moveTo(w, h)
      ..lineTo(w * 0.38, h)
      ..cubicTo(w * 0.50, h * 0.94, w * 0.66, h * 0.95, w * 0.76, h * 0.88)
      ..cubicTo(w * 0.88, h * 0.80, w * 0.92, h * 0.74, w, h * 0.70)
      ..close();
    canvas.drawPath(bottomRight, fill);
    for (int i = 0; i < 3; i++) {
      final double d = i * 18.0;
      final Path p = Path()
        ..moveTo(w * 0.30 - d * 0.4, h + 4)
        ..cubicTo(
          w * 0.48 - d,
          h * 0.92 - d * 0.3,
          w * 0.74 - d,
          h * 0.94 - d * 0.4,
          w + 4,
          h * 0.66 - d,
        );
      canvas.drawPath(p, line);
    }
  }

  @override
  bool shouldRepaint(covariant _DetailsBackdropPainter oldDelegate) => false;
}

/// The header illustration on a 96 px grid: a white page tilted slightly left with a
/// folded top-right corner, three grey text lines, a blue signature squiggle, a blue
/// circular "i" badge over the page's bottom-right, and three blue accent rays just
/// outside the tile's top-right corner.
class _SignersIllustrationPainter extends CustomPainter {
  const _SignersIllustrationPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final double s = size.width / 96;
    canvas.save();
    canvas.scale(s);

    // Accent rays outside the top-right corner.
    final Paint ray = Paint()
      ..color = _DetailsPalette.brand
      ..strokeWidth = 2.4
      ..strokeCap = StrokeCap.round;
    canvas.drawLine(const Offset(80, 12), const Offset(84, 5), ray);
    canvas.drawLine(const Offset(86, 18), const Offset(93, 15), ray);
    canvas.drawLine(const Offset(84, 25), const Offset(91, 26), ray);

    // The page, tilted slightly left.
    canvas.save();
    canvas.translate(46, 50);
    canvas.rotate(-0.10);
    final RRect shadow = RRect.fromRectAndRadius(
      const Rect.fromLTWH(-23, -31, 48, 64),
      const Radius.circular(5),
    );
    canvas.drawRRect(
      shadow.shift(const Offset(0, 3)),
      Paint()
        ..color = _DetailsPalette.navy.withValues(alpha: 0.10)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 4),
    );
    final Path page = Path()
      ..moveTo(-24, -32)
      ..lineTo(12, -32)
      ..lineTo(24, -20)
      ..lineTo(24, 32)
      ..lineTo(-24, 32)
      ..close();
    canvas.drawPath(page, Paint()..color = Colors.white);
    canvas.drawPath(
      page,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.2
        ..color = const Color(0xFFD5E0F2),
    );
    // Folded corner.
    final Path fold = Path()
      ..moveTo(12, -32)
      ..lineTo(12, -20)
      ..lineTo(24, -20)
      ..close();
    canvas.drawPath(fold, Paint()..color = const Color(0xFFD6E3F8));

    final Paint textLine = Paint()
      ..color = const Color(0xFFC3CCDC)
      ..strokeWidth = 3
      ..strokeCap = StrokeCap.round;
    canvas.drawLine(const Offset(-15, -12), const Offset(14, -12), textLine);
    canvas.drawLine(const Offset(-15, -3), const Offset(14, -3), textLine);
    canvas.drawLine(const Offset(-15, 6), const Offset(6, 6), textLine);

    final Paint signature = Paint()
      ..color = _DetailsPalette.brand
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2
      ..strokeCap = StrokeCap.round;
    final Path squiggle = Path()
      ..moveTo(-15, 22)
      ..cubicTo(-11, 14, -8, 28, -4, 20)
      ..cubicTo(-1, 14, 2, 26, 6, 19)
      ..cubicTo(9, 14, 12, 22, 16, 18);
    canvas.drawPath(squiggle, signature);
    canvas.restore();

    // Blue circular "i" badge over the page's bottom-right.
    const Offset badge = Offset(68, 70);
    canvas.drawCircle(
      badge + const Offset(0, 2),
      12,
      Paint()
        ..color = _DetailsPalette.navy.withValues(alpha: 0.18)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 3),
    );
    canvas.drawCircle(badge, 12, Paint()..color = _DetailsPalette.brand);
    canvas.drawCircle(
      badge + const Offset(0, -5),
      1.8,
      Paint()..color = Colors.white,
    );
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromCenter(
          center: badge + const Offset(0, 2.5),
          width: 3,
          height: 9,
        ),
        const Radius.circular(1.5),
      ),
      Paint()..color = Colors.white,
    );
    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant _SignersIllustrationPainter oldDelegate) =>
      false;
}

/// A circular white elevated top-bar button, about 48 px.
class _RoundTopButton extends StatelessWidget {
  const _RoundTopButton({
    super.key,
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: label,
      child: DecoratedBox(
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          boxShadow: <BoxShadow>[
            BoxShadow(
              color: _DetailsPalette.navy.withValues(alpha: 0.10),
              blurRadius: 12,
              offset: const Offset(0, 4),
            ),
          ],
        ),
        child: Material(
          color: Colors.white,
          shape: const CircleBorder(),
          child: InkWell(
            customBorder: const CircleBorder(),
            onTap: onTap,
            child: SizedBox(
              width: 48,
              height: 48,
              child: Icon(icon, color: _DetailsPalette.navy, size: 22),
            ),
          ),
        ),
      ),
    );
  }
}
