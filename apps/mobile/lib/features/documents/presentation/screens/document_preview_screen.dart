import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/core/shell/failure_copy.dart';
import 'dart:io';

import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/documents/domain/document_preview.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Read a document, rename it, delete it (DOC-3, FR-DOC-07, FR-DOC-08, SF-24).
///
/// **Every gesture has a button.** SF-14 requires "large controls each with a simple-tap
/// equivalent", and preview is where that rule bites hardest: pinch-to-zoom is a
/// two-finger gesture and swipe-to-page is a drag. Both are kept — they are what most
/// people reach for — and both have a labelled button beside them, because the user this
/// product is written for may have neither the grip for a pinch nor the steadiness for a
/// swipe.
class DocumentPreviewScreen extends StatefulWidget {
  const DocumentPreviewScreen({
    super.key,
    required this.document,
    required this.onBack,
    required this.onRename,
    required this.onDelete,
    required this.onGetHelp,
    this.onOpen,
    this.onDownload,
    this.onCopyPassword,
    this.lifecycle,
    this.fileLockedReason,
    this.documentPassword,
  });

  final PreviewDocument document;
  final VoidCallback onBack;

  /// Called with the accepted new title. Validation happens before this (FR-DOC-08).
  final void Function(String title) onRename;

  /// Called **only** after the SF-24 confirmation has been given.
  ///
  /// **Null where the request cannot be withdrawn** (QA-DOC-2 F4). The server has no
  /// delete; what a client may do is cancel their own review request, and only while it
  /// is `open`, `pending` or `quote_sent`. An appointment or a quicksign project is not
  /// covered by that endpoint, so those rows get no control rather than one that would
  /// promise something nothing can do — the same rule [onOpen] already follows.
  final VoidCallback? onDelete;

  final VoidCallback onGetHelp;

  /// Fetches the stored file and hands it to the system sheet.
  ///
  /// Null where the row's file cannot be resolved — the list carries appointments,
  /// review requests and quicksign projects, and only the first has an attachment this
  /// screen can ask for (`WN-241`). Null keeps the honest "not yet" panel rather than
  /// offering a control that would fail.
  ///
  /// Answers with the password that opens the sealed PDF, or null when there is none.
  /// The sheet hands the file to a viewer that will ask for it, so the screen keeps it.
  final Future<String?> Function()? onOpen;

  /// Keeps the file on the phone without handing it to another app.
  ///
  /// Null on the same rows [onOpen] is null on — there is no file to keep. Answers with
  /// the password, so downloading reveals it just as opening does.
  final Future<String?> Function()? onDownload;

  /// Puts the password back on the clipboard. A seam for the same reason
  /// [ClipboardWriter] is one: a copy should be assertable without a platform channel.
  final Future<void> Function(String password)? onCopyPassword;

  /// What a *notarized* document can have done to it, beneath the document itself
  /// (`WN-246`).
  ///
  /// **A slot rather than a feature.** The certified-copy lifecycle is the delivery
  /// feature's — its own client, its own five states, its own compliance form — and this
  /// screen has no business knowing any of that. It knows only that a document may carry
  /// actions, and where they go. Null for every document that carries none.
  final Widget? lifecycle;

  /// Why the file itself is withheld, when it is (`WN-247`).
  ///
  /// **A withheld file and an unfetchable one are different situations.** `onOpen == null`
  /// already means "this row's file cannot be resolved", and its copy says we cannot show
  /// the document *yet* — which reads, to a client whose certified true copy is still
  /// pending, as a broken app rather than a step they have not finished. When this is set
  /// the controls are not drawn and this sentence stands in their place.
  final String? fileLockedReason;

  /// The sealed PDF's password, where the caller already knows one (`WN-251`).
  ///
  /// Shown on arrival rather than as a reward for pressing Open, so a client looking at a
  /// granted document is not handed a file and then a prompt they have nothing to type
  /// into.
  final String? documentPassword;

  @override
  State<DocumentPreviewScreen> createState() => _DocumentPreviewScreenState();
}

class _DocumentPreviewScreenState extends State<DocumentPreviewScreen> {
  late PreviewPosition _position = PreviewPosition(
    pageIndex: 0,
    pageCount: widget.document.pageCount,
  );
  PreviewZoom _zoom = const PreviewZoom.fitted();
  final TransformationController _transform = TransformationController();
  bool _renaming = false;
  bool _opening = false;
  bool _downloading = false;
  bool _downloaded = false;
  String? _openFailure;

  /// The password this screen has learnt, if Open or Download answered with one.
  ///
  /// Held separately from [DocumentPreviewScreen.documentPassword] so a caller that
  /// already knew it and a fetch that revealed it can both feed the same panel.
  String? _password;
  bool _passwordCopied = false;
  late final TextEditingController _title = TextEditingController(
    text: widget.document.title,
  );
  String? _renameError;

  bool get _hasUsablePreview =>
      widget.document.pagePaths.length >= widget.document.pageCount &&
      widget.document.pagePaths.every((String path) {
        final File file = File(path);
        return file.existsSync() && file.lengthSync() > 0;
      });

  @override
  void dispose() {
    _transform.dispose();
    _title.dispose();
    super.dispose();
  }

  void _applyZoom(PreviewZoom next) {
    setState(() {
      _zoom = next;
      // `scaleByDouble` rather than the deprecated `scale`: uniform on all three axes,
      // which is what a page zoom is.
      _transform.value = Matrix4.identity()
        ..scaleByDouble(next.scale, next.scale, next.scale, 1);
    });
    // A magnification change is silent to a screen reader, so it is announced.
    QSemantics.announce(
      context,
      context.l10n.docPreviewZoomLevel(next.percent),
    );
  }

  Future<void> _confirmDelete() async {
    final AppL10n l10n = context.l10n;
    // FND-1's component, never a hand-rolled dialog — the technical note says so, and it
    // is what enforces SF-24's four clauses rather than leaving them to this screen.
    final bool confirmed = await QConfirmationDialog.show(
      context,
      title: l10n.docDeleteTitle,
      consequence: l10n.docDeleteConsequence(widget.document.title),
      confirmLabel: l10n.docDeleteConfirm,
      cancelLabel: l10n.docDeleteKeep,
    );
    if (!confirmed || !mounted) return;

    QSemantics.announce(context, l10n.docDeleteDone(widget.document.title));
    widget.onDelete?.call();
  }

  void _saveName() {
    final AppL10n l10n = context.l10n;
    final RenameRejection? rejection = DocumentRename.reject(
      current: widget.document.title,
      proposed: _title.text,
    );
    if (rejection != null) {
      setState(
        () => _renameError = switch (rejection) {
          RenameRejection.empty => l10n.docRenameEmpty,
          RenameRejection.unchanged => l10n.docRenameUnchanged,
        },
      );
      return;
    }
    setState(() {
      _renaming = false;
      _renameError = null;
    });
    widget.onRename(DocumentRename.normalise(_title.text));
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final bool hasUsablePreview = _hasUsablePreview;

    return QAnalyticsStep(
      flow: 'documents',
      step: 'document_preview',
      index: 1,
      count: 1,
      child: Material(
        // Its own, so the rename field does not depend on an ancestor this screen does
        // not own — the reuse failure DOC-2 hit.
        type: MaterialType.transparency,
        child: SafeArea(
          child: Column(
            children: <Widget>[
              Padding(
                padding: const EdgeInsets.only(left: AppSpacing.sm),
                child: Row(
                  children: <Widget>[
                    QBackControl(
                      label: l10n.commonBack,
                      onPressed: widget.onBack,
                    ),
                    Expanded(
                      child: Semantics(
                        header: true,
                        // No ellipsis. SF-03 requires layouts to "reflow and scroll
                        // rather than shrink text", and a truncated document name at 200%
                        // is the one piece of text on this screen the user most needs to
                        // read — it is how they know they opened the right document.
                        child: Text(
                          widget.document.title,
                          style: theme.textTheme.titleLarge,
                        ),
                      ),
                    ),
                  ],
                ),
              ),

              // **The body scrolls (SF-03).** At the 3.1x guard-rail scale the controls
              // and the two actions are together taller than the screen, and SF-03 says
              // "reflow and scroll rather than shrink text". The page keeps a share of
              // the viewport rather than a fixed height, so it stays readable while
              // everything below it remains reachable.
              Expanded(
                child: LayoutBuilder(
                  builder: (BuildContext context, BoxConstraints constraints) =>
                      SingleChildScrollView(
                        child: Column(
                          children: <Widget>[
                            Padding(
                              padding: AppLayout.pagePadding.copyWith(
                                bottom: 0,
                              ),
                              child: _SummaryCard(document: widget.document),
                            ),
                            if (hasUsablePreview)
                              SizedBox(
                                height: (constraints.maxHeight * 0.6).clamp(
                                  240,
                                  double.infinity,
                                ),
                                child: _page(),
                              )
                            else
                              _unavailable(theme, l10n),
                            if (hasUsablePreview) _controls(l10n),
                            Padding(
                              padding: AppLayout.pagePadding,
                              child: _renaming
                                  ? _renameForm(theme, l10n)
                                  : _actions(l10n),
                            ),
                            // **Beneath the document, not among its controls** (`WN-246`).
                            // What may be *done about* a notarized document — ask for a
                            // certified copy, verify it, have it voided — is a different
                            // question from what may be done *with this file*, and the
                            // delivery feature owns all of it. This screen only knows
                            // where it goes. Null for documents that carry none.
                            if (widget.lifecycle case final Widget lifecycle?)
                              Padding(
                                padding: AppLayout.pagePadding.copyWith(top: 0),
                                child: lifecycle,
                              ),
                          ],
                        ),
                      ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _page() {
    final String path = widget.document.pagePaths[_position.pageIndex];

    return Padding(
      padding: AppLayout.pagePadding,
      child: QCard(
        child: InteractiveViewer(
          transformationController: _transform,
          minScale: PreviewZoom.minimum,
          maxScale: PreviewZoom.maximum,
          // Pinch, kept — it is what most people reach for. The buttons below are the
          // equivalent, not the replacement.
          onInteractionEnd: (ScaleEndDetails _) {
            final double next = _transform.value.getMaxScaleOnAxis();
            if ((next - _zoom.scale).abs() < 0.01) return;
            setState(() => _zoom = _zoom.to(next));
          },
          child: SizedBox(
            width: double.infinity,
            child: Image.file(
              File(path),
              fit: BoxFit.contain,
              // DES-11 — the page is the content, and its text is not something a
              // label could carry. Announced through the page indicator instead.
              excludeFromSemantics: true,
            ),
          ),
        ),
      ),
    );
  }

  /// Shown in place of the pages, which nothing has ever produced (`WN-241`).
  ///
  /// **This panel was the whole feature, for every document.** `isAvailable` is
  /// `pagePaths.isNotEmpty`, the screen renders them with `Image.file`, and the one caller
  /// passes none — so every document a user opened said "we can't show this document yet"
  /// and offered them a support conversation.
  ///
  /// The pages are still not rendered; rendering a PDF in-app is a different job. What
  /// changed is that the file itself is no longer withheld while we apologise for the
  /// preview — it goes to the system sheet, where reading, saving and sharing already
  /// live. Where the row's file cannot be resolved, [DocumentPreviewScreen.onOpen] is null
  /// and the honest original copy stands.
  Widget _unavailable(ThemeData theme, AppL10n l10n) {
    // **A withheld file is not an unfetchable one** (`WN-247`). When the certified-copy
    // lifecycle is holding the document back, the controls are not drawn at all and the
    // reason stands in their place — beside the lifecycle card that says what to do next.
    final String? locked = widget.fileLockedReason;
    final bool canOpen = locked == null && widget.onOpen != null;
    final bool canDownload = locked == null && widget.onDownload != null;

    // One expression for both, the shape `WN-184` settled on after a disabled control and
    // its stated reason drifted apart twice.
    final String? blocked = _opening ? l10n.docPreviewOpening : null;

    // The outer screen owns scrolling. Reserving the normal page-preview height here
    // would present an empty page-sized void even though there is no usable page.
    return Padding(
      key: const Key('document-preview-unavailable'),
      padding: AppLayout.pagePadding,
      // **A dashed frame, as the reference draws it.** A solid card would read as a thing
      // that is there; the dashes say the space is reserved for something that is not —
      // which is exactly what this panel is about.
      child: QDashedFrame(
        child: Column(
          children: <Widget>[
            QIcon(
              QIcons.file,
              size: AppSizing.illustrationSm,
              color: theme.colorScheme.outline,
            ),
            const SizedBox(height: AppSpacing.sm),
            Text(
              l10n.docPreviewUnavailableTitle,
              style: theme.textTheme.titleLarge,
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: AppSpacing.xxs),
            Text(
              canOpen ? l10n.docPreviewNoInline : l10n.docPreviewUnavailable,
              style: theme.textTheme.bodyLarge?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(
              canOpen
                  ? l10n.docPreviewNoInlineBody
                  : l10n.docPreviewUnavailableBody,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(
              l10n.docPreviewUnavailableReassurance,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
              textAlign: TextAlign.center,
            ),
            if (_openFailure case final String failure?) ...<Widget>[
              const SizedBox(height: AppSpacing.sm),
              Text(
                failure,
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: theme.colorScheme.error,
                ),
                textAlign: TextAlign.center,
              ),
            ],
            const SizedBox(height: AppSpacing.lg),
            if (locked != null) ...<Widget>[
              Text(
                locked,
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: AppSpacing.sm),
            ],
            if (canOpen) ...<Widget>[
              QButton.primary(
                label: l10n.docPreviewOpen,
                onPressed: blocked != null ? null : _open,
                disabledReason: blocked,
                isLoading: _opening,
                loadingLabel: l10n.docPreviewOpening,
                analyticsAction: 'preview_open_document',
              ),
              const SizedBox(height: AppSpacing.sm),
            ],
            // **Keeping the file is not the same as handing it away** (`WN-245`). Open
            // sends it to another app; this leaves it on the phone, and a client who
            // wants their own copy should not have to go through a share sheet to get it.
            if (canDownload) ...<Widget>[
              QButton.secondary(
                label: _downloaded
                    ? l10n.docPreviewDownloaded
                    : l10n.delDownload,
                onPressed: _downloading || _downloaded ? null : _download,
                isLoading: _downloading,
                loadingLabel: l10n.docPreviewDownloading,
                analyticsAction: 'preview_download_document',
              ),
              const SizedBox(height: AppSpacing.sm),
            ],
            // The password the sealed PDF will ask for, shown as soon as it is known
            // rather than only after Open has run (`WN-251`).
            if (_password ?? widget.documentPassword
                case final String password?) ...<Widget>[
              QDocumentPasswordPanel(
                password: password,
                copied: _passwordCopied,
                onCopy: () async {
                  await widget.onCopyPassword?.call(password);
                  if (mounted) setState(() => _passwordCopied = true);
                },
              ),
              const SizedBox(height: AppSpacing.sm),
            ],
          ],
        ),
      ),
    );
  }

  Future<void> _open() async {
    final Future<String?> Function()? open = widget.onOpen;
    if (open == null) return;
    setState(() {
      _opening = true;
      // A previous attempt's failure is not this one's, and left on screen it would sit
      // under a sheet that had just worked.
      _openFailure = null;
    });
    try {
      final String? password = await open();
      if (mounted && password != null) {
        setState(() {
          _password = password;
          // The sheet has it now; the panel below says so rather than offering to copy
          // something the user has already been handed.
          _passwordCopied = true;
        });
      }
    } on Object catch (error) {
      if (!mounted) return;
      setState(
        () => _openFailure = FailureCopy.of(
          context.l10n,
          FailureMapper.map(error),
        ).body,
      );
    } finally {
      if (mounted) setState(() => _opening = false);
    }
  }

  /// Saves the file to the phone. The twin of [_open], failing the same way.
  Future<void> _download() async {
    final Future<String?> Function()? download = widget.onDownload;
    if (download == null) return;
    setState(() {
      _downloading = true;
      _openFailure = null;
    });
    try {
      final String? password = await download();
      if (!mounted) return;
      setState(() {
        _downloaded = true;
        if (password != null) {
          _password = password;
          _passwordCopied = true;
        }
      });
    } on Object catch (error) {
      if (!mounted) return;
      setState(
        () => _openFailure = FailureCopy.of(
          context.l10n,
          FailureMapper.map(error),
        ).body,
      );
    } finally {
      if (mounted) setState(() => _downloading = false);
    }
  }

  /// Page and zoom controls — labelled, never bare arrows (SF-07, SF-14).
  Widget _controls(AppL10n l10n) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: AppSpacing.lg),
    child: Column(
      children: <Widget>[
        Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: <Widget>[
            _ControlButton(
              label: l10n.docPreviewPreviousPage,
              icon: Icons.chevron_left,
              onPressed: _position.canGoBack
                  ? () => setState(() => _position = _position.back())
                  : null,
            ),
            const SizedBox(width: AppSpacing.sm),
            // A live region: paging is silent otherwise, and "Page 2 of 3" is the only
            // thing telling a screen-reader user the tap did anything.
            // `Flexible`, so the indicator wraps between the two buttons rather than
            // pushing them off the screen. At the 3.1x guard-rail scale "Page 1 of 3" is
            // wider than the gap between them, and SF-03 says reflow, not shrink.
            Flexible(
              child: Semantics(
                liveRegion: true,
                child: Text(
                  l10n.docPreviewPageOf(
                    _position.position,
                    _position.pageCount,
                  ),
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.titleMedium,
                ),
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            _ControlButton(
              label: l10n.docPreviewNextPage,
              icon: Icons.chevron_right,
              onPressed: _position.canGoForward
                  ? () => setState(() => _position = _position.forward())
                  : null,
            ),
          ],
        ),
        const SizedBox(height: AppSpacing.xs),
        Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: <Widget>[
            _ControlButton(
              label: l10n.docPreviewZoomOut,
              icon: Icons.zoom_out,
              onPressed: _zoom.canZoomOut
                  ? () => _applyZoom(_zoom.zoomOut())
                  : null,
            ),
            const SizedBox(width: AppSpacing.xs),
            _ControlButton(
              label: l10n.docPreviewZoomReset,
              icon: Icons.fit_screen_outlined,
              onPressed: _zoom.isFitted
                  ? null
                  : () => _applyZoom(const PreviewZoom.fitted()),
            ),
            const SizedBox(width: AppSpacing.xs),
            _ControlButton(
              label: l10n.docPreviewZoomIn,
              icon: Icons.zoom_in,
              onPressed: _zoom.canZoomIn
                  ? () => _applyZoom(_zoom.zoomIn())
                  : null,
            ),
          ],
        ),
      ],
    ),
  );

  Widget _actions(AppL10n l10n) {
    // **Reflows rather than shrinks (SF-03).** Two buttons side by side stop fitting
    // somewhere past 130% once the labels lengthen — and a Filipino "Rename" is longer
    // than an English one, so this is not a hypothetical. 1.3 is the same threshold
    // `QOptionTile` uses, for the same reason.
    final bool stacked = MediaQuery.textScalerOf(context).scale(1) > 1.3;

    final Widget rename = _ActionTile(
      icon: QIcons.edit,
      label: l10n.docRenameAction,
      onPressed: () => setState(() => _renaming = true),
      analyticsAction: 'open_rename',
    );
    // **Drawn only where the withdrawal can actually happen** (QA-DOC-2 F4). The server
    // covers a client's own review request and nothing else, so an appointment or a
    // quicksign row gets no control rather than one that would fail after a confirmation
    // promising the change could not be undone.
    final Widget? delete = widget.onDelete == null
        ? null
        : _ActionTile(
            icon: QIcons.delete,
            label: l10n.docDeleteAction,
            onPressed: _confirmDelete,
            isDestructive: true,
            analyticsAction: 'open_delete_confirmation',
          );
    // **Help is a tile beside the other two, not a card of its own.** The reference draws
    // both; the card repeats what the tile already offers, and FND-4's pill offers it a
    // third time from every screen.
    final Widget help = _ActionTile(
      icon: QIcons.help,
      label: l10n.docListGetHelp,
      onPressed: widget.onGetHelp,
      analyticsAction: 'preview_help',
    );

    // SF-11's generous separation either way: the neighbour of a destructive control gets
    // `destructiveNeighbourSpacing` rather than the ordinary minimum, because a mis-tap
    // here is unrecoverable.
    if (stacked) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          rename,
          const SizedBox(height: AppSizing.destructiveNeighbourSpacing),
          if (delete != null) ...<Widget>[
            delete,
            const SizedBox(height: AppSizing.destructiveNeighbourSpacing),
          ],
          help,
        ],
      );
    }
    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Expanded(child: rename),
          const SizedBox(width: AppSizing.destructiveNeighbourSpacing),
          if (delete != null) ...<Widget>[
            Expanded(child: delete),
            const SizedBox(width: AppSizing.destructiveNeighbourSpacing),
          ],
          Expanded(child: help),
        ],
      ),
    );
  }

  /// **The form is capped; the page above it is not** (`WN-242`). A document page wants
  /// every point an iPad has — that is the thing being read — but the field that renames it
  /// is a line of text, and a line of text 1366 points wide is not one.
  Widget _renameForm(ThemeData theme, AppL10n l10n) => QReadableWidth(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Text(l10n.docRenameTitle, style: theme.textTheme.titleMedium),
        const SizedBox(height: AppSpacing.xs),
        QTextField(
          label: l10n.docRenameFieldLabel,
          controller: _title,
          keyboardType: TextInputType.text,
          errorText: _renameError,
          onChanged: (String _) {
            if (_renameError != null) setState(() => _renameError = null);
          },
        ),
        const SizedBox(height: AppSpacing.sm),
        Row(
          children: <Widget>[
            Expanded(
              child: QButton.secondary(
                label: l10n.commonCancel,
                onPressed: () => setState(() {
                  _renaming = false;
                  _renameError = null;
                  _title.text = widget.document.title;
                }),
                analyticsAction: 'cancel_rename',
              ),
            ),
            const SizedBox(width: AppSpacing.xs),
            Expanded(
              child: QButton.primary(
                label: l10n.docRenameSave,
                onPressed: _saveName,
                analyticsAction: 'save_rename',
              ),
            ),
          ],
        ),
      ],
    ),
  );
}

/// One labelled control. Icon **and** words, and a real target (SF-07, SF-10).
class _ControlButton extends StatelessWidget {
  const _ControlButton({
    required this.label,
    required this.icon,
    required this.onPressed,
  });

  final String label;
  final IconData icon;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) => Semantics(
    label: label,
    button: true,
    enabled: onPressed != null,
    excludeSemantics: true,
    child: QTapTarget(
      child: IconButton.filledTonal(
        onPressed: onPressed,
        icon: Icon(icon),
        // The tooltip is the visible name of an icon-only control. It is not a substitute
        // for the semantic label above — a sighted user with a tremor needs it too.
        tooltip: label,
      ),
    ),
  );
}

/// What is known about the document, above the preview of it.
///
/// **Says only what it holds.** The reference prints a file type, a size and a page count;
/// none of the three is carried anywhere in this app today — `pageCount` is a placeholder
/// of 1 until pages are actually rendered — and printing "PDF · 1.2 MB · 3 pages" from
/// nothing would be three claims the app cannot stand behind.
class _SummaryCard extends StatelessWidget {
  const _SummaryCard({required this.document});

  final PreviewDocument document;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final PlainStatus? status = document.status;

    return QCard(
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
                borderRadius: AppRadius.controlAll,
              ),
              child: const Center(
                child: QIcon(QIcons.file, size: AppSizing.iconMd),
              ),
            ),
          ),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                Text(document.title, style: theme.textTheme.titleMedium),
                if (document.updatedAt case final DateTime at) ...<Widget>[
                  const SizedBox(height: AppSpacing.xxs),
                  Text(
                    l10n.docPreviewLastUpdated(PhFormats.dateTime(at)),
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ],
                if (status != null) ...<Widget>[
                  const SizedBox(height: AppSpacing.xs),
                  QStatusBadge(label: status.labelOf(l10n), tone: status.tone),
                  if (status.detailOf(l10n)
                      case final String detail) ...<Widget>[
                    const SizedBox(height: AppSpacing.xxs),
                    Text(
                      detail,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _ActionTile extends StatelessWidget {
  const _ActionTile({
    required this.icon,
    required this.label,
    required this.onPressed,
    required this.analyticsAction,
    this.isDestructive = false,
  });

  final String icon;
  final String label;
  final VoidCallback onPressed;
  final String analyticsAction;
  final bool isDestructive;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final Color foreground = isDestructive
        ? theme.colorScheme.error
        : theme.colorScheme.primary;
    final Color background = isDestructive
        ? theme.colorScheme.errorContainer
        : theme.colorScheme.primaryContainer;

    return Semantics(
      button: true,
      label: label,
      excludeSemantics: true,
      onTap: onPressed,
      child: Material(
        color: background,
        borderRadius: AppRadius.controlAll,
        child: InkWell(
          onTap: () {
            AnalyticsScope.serviceOf(context).log(
              AnalyticsEvent.actionTapped,
              parameters: <AnalyticsParam, AnalyticsValue>{
                ...?AnalyticsScope.stepOf(context)?.parameters,
                AnalyticsParam.action: AnalyticsValue.token(analyticsAction),
              },
            );
            onPressed();
          },
          borderRadius: AppRadius.controlAll,
          child: Padding(
            padding: const EdgeInsets.symmetric(
              vertical: AppSpacing.sm,
              horizontal: AppSpacing.xs,
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                QIcon(icon, size: AppSizing.iconMd, color: foreground),
                const SizedBox(height: AppSpacing.xxs),
                Text(
                  label,
                  textAlign: TextAlign.center,
                  style: theme.textTheme.labelLarge?.copyWith(
                    color: foreground,
                    fontWeight: FontWeight.w700,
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
