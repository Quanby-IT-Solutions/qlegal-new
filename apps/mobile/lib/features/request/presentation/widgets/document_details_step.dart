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
  static const Color background = Color(0xFFF7F8FA);
  static const Color amber = Color(0xFFE07B00);
  static const Color green = Color(0xFF1E9E5A);
  static const Color tint = Color(0xFFEAF2FF);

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
    final Color brand = theme.colorScheme.primary;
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
          backgroundColor: brand,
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
            : Text(
                allSet
                    ? l10n.documentDetailsSendRequest
                    : l10n.documentDetailsNextDocument,
              ),
      ),
    );

    return ColoredBox(
      color: background,
      child: Stack(
        children: <Widget>[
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
                        child: Material(
                          color: AppPalette.white,
                          shape: const CircleBorder(),
                          elevation: 1,
                          child: InkWell(
                            key: const Key('document-details-back'),
                            customBorder: const CircleBorder(),
                            onTap: widget.onBack,
                            child: SizedBox(
                              width: 40,
                              height: 40,
                              child: Icon(
                                Icons.arrow_back,
                                color: AppPalette.navy,
                                semanticLabel: l10n.commonBack,
                              ),
                            ),
                          ),
                        ),
                      ),
                      Text(
                        l10n.documentDetailsTitle,
                        style: theme.textTheme.titleMedium?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      Align(
                        alignment: Alignment.centerRight,
                        child: Material(
                          color: AppPalette.white,
                          shape: const CircleBorder(),
                          elevation: 1,
                          child: InkWell(
                            key: const Key('document-details-close'),
                            customBorder: const CircleBorder(),
                            onTap: widget.onClose,
                            child: SizedBox(
                              width: 40,
                              height: 40,
                              child: Icon(
                                Icons.close,
                                color: AppPalette.navy,
                                semanticLabel: l10n.serviceSelectClose,
                              ),
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                Expanded(
                  child: ListView(
                    padding: const EdgeInsets.fromLTRB(20, 28, 20, 220),
                    children: <Widget>[
                      Text(
                        l10n.documentDetailsSignersTitle,
                        style: theme.textTheme.titleLarge?.copyWith(
                          fontSize: 18,
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        l10n.documentDetailsSignersHelper,
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: AppPalette.darkGray.withValues(alpha: 0.7),
                        ),
                      ),
                      const SizedBox(height: 24),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: <Widget>[
                          _StepperButton(
                            key: const Key('document-details-minus'),
                            icon: Icons.remove,
                            label: l10n.documentDetailsFewerSigners,
                            onTap: count > 1
                                ? () => unawaited(
                                    _updateDocument(
                                      selected,
                                      (RequestDocument d) =>
                                          d.withSigners(signerCount: count - 1),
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
                              style: theme.textTheme.headlineMedium?.copyWith(
                                color: AppPalette.navy,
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
                                      (RequestDocument d) =>
                                          d.withSigners(signerCount: count + 1),
                                    ),
                                  )
                                : null,
                          ),
                        ],
                      ),
                      if (count >= 2) ...<Widget>[
                        const SizedBox(height: 28),
                        Material(
                          color: tint,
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
                              padding: const EdgeInsets.all(14),
                              decoration: BoxDecoration(
                                borderRadius: BorderRadius.circular(16),
                                border: Border.all(
                                  color: brand.withValues(alpha: 0.25),
                                ),
                              ),
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: <Widget>[
                                  SizedBox(
                                    width: 24,
                                    height: 24,
                                    child: Checkbox(
                                      value: current.requesterNotSigner,
                                      activeColor: brand,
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
                                          l10n.documentDetailsNotSignerTitle,
                                          style: theme.textTheme.titleSmall
                                              ?.copyWith(
                                                color: AppPalette.navy,
                                                fontWeight: FontWeight.w700,
                                              ),
                                        ),
                                        const SizedBox(height: 4),
                                        Text(
                                          l10n.documentDetailsNotSignerHelper,
                                          style: theme.textTheme.bodySmall
                                              ?.copyWith(
                                                color: AppPalette.darkGray
                                                    .withValues(alpha: 0.75),
                                              ),
                                        ),
                                      ],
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
      child: Material(
        color: AppPalette.white,
        borderRadius: BorderRadius.circular(12),
        elevation: 1,
        child: InkWell(
          borderRadius: BorderRadius.circular(12),
          onTap: onTap,
          child: SizedBox(
            width: 48,
            height: 48,
            child: Icon(
              icon,
              color: onTap == null
                  ? AppPalette.navy.withValues(alpha: 0.3)
                  : AppPalette.navy,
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
