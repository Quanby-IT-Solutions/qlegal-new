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

/// Read a document, withdraw it, ask for help with it (DOC-3, FR-DOC-07, SF-24).
///
/// **It used to offer a Rename.** The control opened a form, the form wrote the new title
/// into the list and the cache, and nothing told the server — so the name held until the
/// next refresh and then reverted, which reads as the app losing the user's edit. The same
/// shape as the local-only delete that QA-DOC-2 F4 caught. A document's title is the
/// notary's record of what was notarised, not a label on the client's copy, so the control
/// is gone rather than re-pointed at an endpoint that does not exist.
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
    required this.onDelete,
    required this.onGetHelp,
    this.onView,
    this.onDownload,
    this.onShare,
    this.onCopyPassword,
    this.lifecycle,
    this.fileLockedReason,
    this.documentPassword,
  });

  final PreviewDocument document;
  final VoidCallback onBack;

  /// Called **only** after the SF-24 confirmation has been given.
  ///
  /// **Null where the request cannot be withdrawn** (QA-DOC-2 F4). The server has no
  /// delete; what a client may do is cancel their own review request, and only while it
  /// is `open`, `pending` or `quote_sent`. An appointment or a quicksign project is not
  /// covered by that endpoint, so those rows get no control rather than one that would
  /// promise something nothing can do — the same rule [onView] already follows.
  final VoidCallback? onDelete;

  final VoidCallback onGetHelp;

  /// Fetches the stored file and reads it **in this app** — the only way to read it.
  ///
  /// **This screen used to offer two controls for one errand.** "View" rendered the file
  /// here; "Open document" handed it to whatever PDF app the phone had. Side by side,
  /// under a heading that said the document could be read here, they read as the same
  /// button named twice — and only one of them was a good idea. Handing a notarial
  /// instrument to another app puts it outside `QProtectedSurface`, outside the screenshot
  /// protection SEC-06 claims for `document_preview`, and in front of a password prompt
  /// the user had to paste into. Now that `NotarizedPdfViewerScreen` renders the file, the
  /// external hand-off is not a fallback worth keeping.
  ///
  /// Null where the row's file cannot be resolved — the list carries appointments, review
  /// requests and quicksign projects, and a review request is pre-notarisation, so there
  /// is no sealed PDF to fetch (`WN-241`). Null keeps the honest "not yet" panel rather
  /// than a control that would fail.
  ///
  /// Answers with the password, so a sealed PDF's key is revealed by reading it.
  final Future<String?> Function()? onView;

  /// Keeps the file on the phone without handing it to another app.
  ///
  /// Null on the same rows [onView] is null on — there is no file to keep. Answers with
  /// the password, because a saved copy opened in a reader will ask for one.
  final Future<String?> Function()? onDownload;

  /// Hands a copy to the OS share sheet (FR-DEL-03).
  ///
  /// **The only way the file leaves the app, and so the only way the user gets their
  /// own.** [onDownload] keeps a copy where nothing but this app can read it — deliberately,
  /// because a notarised instrument readable by every app on the phone is not something
  /// to leave lying about — and its own note calls that "a copy on the phone". It is not
  /// one the user can reach: reported as "i dont see the downloaded file on my phone",
  /// and there was no control here that could have produced one. The share sheet is how
  /// they choose where it goes — Files, Drive, mail — which keeps the destination theirs
  /// rather than the app's.
  ///
  /// Null on the rows [onDownload] is null on: there is no file to hand over.
  final Future<void> Function()? onShare;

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
  /// **A withheld file and an unfetchable one are different situations.** `onView == null`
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
  bool _viewing = false;
  bool _downloading = false;
  bool _downloaded = false;
  bool _sharing = false;
  String? _openFailure;

  /// The password this screen has learnt, if Read or Download answered with one.
  ///
  /// Held separately from [DocumentPreviewScreen.documentPassword] so a caller that
  /// already knew it and a fetch that revealed it can both feed the same panel.
  String? _password;
  bool _passwordCopied = false;

  bool get _hasUsablePreview =>
      widget.document.pagePaths.length >= widget.document.pageCount &&
      widget.document.pagePaths.every((String path) {
        final File file = File(path);
        return file.existsSync() && file.lengthSync() > 0;
      });

  @override
  void dispose() {
    _transform.dispose();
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
        // Its own, so the action tiles' ink does not depend on an ancestor this screen
        // does not own — the reuse failure DOC-2 hit.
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
                  builder: (BuildContext context, BoxConstraints constraints) => SingleChildScrollView(
                    child: Column(
                      children: <Widget>[
                        // **Capped, and the page below it is not** (`WN-242`). An
                        // iPad should give a document page every point it has — that
                        // is the thing being read — but a status card and a column of
                        // action tiles 1366 points wide are not readable, only wide.
                        // The cap used to reach this screen by way of the rename
                        // form's `QReadableWidth`; it is stated directly now that the
                        // form is gone, which is where it should have been anyway.
                        Padding(
                          padding: AppLayout.pagePadding.copyWith(bottom: 0),
                          child: QReadableWidth(
                            child: _SummaryCard(document: widget.document),
                          ),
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
                          QReadableWidth(child: _unavailable(theme, l10n)),
                        if (hasUsablePreview) _controls(l10n),
                        Padding(
                          padding: AppLayout.pagePadding,
                          child: QReadableWidth(child: _actions(l10n)),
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
                            child: QReadableWidth(child: lifecycle),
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
  /// The pages are still not rendered here; `NotarizedPdfViewerScreen` renders them, and
  /// this panel's job is to offer the way in. Where the row's file cannot be resolved,
  /// [DocumentPreviewScreen.onView] is null and the honest original copy stands.
  Widget _unavailable(ThemeData theme, AppL10n l10n) {
    // **A withheld file is not an unfetchable one** (`WN-247`). When the certified-copy
    // lifecycle is holding the document back, the controls are not drawn at all and the
    // reason stands in their place — beside the lifecycle card that says what to do next.
    final String? locked = widget.fileLockedReason;
    final bool canView = locked == null && widget.onView != null;
    final bool canDownload = locked == null && widget.onDownload != null;
    final bool canShare = locked == null && widget.onShare != null;
    final bool closed = widget.document.status?.isClosed ?? false;
    final bool consultation = widget.document.isConsultation;

    // One expression for both, the shape `WN-184` settled on after a disabled control and
    // its stated reason drifted apart twice.
    final String? blocked = _viewing ? l10n.docPreviewOpening : null;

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
              canView
                  ? l10n.docPreviewInlineTitle
                  : l10n.docPreviewUnavailableTitle,
              style: theme.textTheme.titleLarge,
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: AppSpacing.xxs),
            Text(
              canView ? l10n.docPreviewInlineBody : l10n.docPreviewUnavailable,
              style: theme.textTheme.bodyLarge?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(
              // **The line that used to say the opposite of the heading.** A panel headed
              // "Read it here" went on to say "We can't show the pages here" — the copy for
              // a branch that no longer exists. Where the document can be read, this names
              // the one other thing that can be done with it.
              //
              // **By purpose and status (PAL-132).** The unavailable copy used to be
              // notarisation copy for every request: a cancelled consultation was told its
              // notarized copy was coming and that it could still proceed.
              canView
                  ? l10n.docPreviewInlineAlso
                  : closed
                  ? l10n.docPreviewClosedBody
                  : consultation
                  ? l10n.docPreviewConsultationBody
                  : l10n.docPreviewUnavailableBody,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
              textAlign: TextAlign.center,
            ),
            // Reassurance only where there is something to be uneasy about, and only where
            // it is true: not beside a document the user is one tap from reading, not on a
            // closed request that cannot proceed, and not on a consultation, which has no
            // notarization to proceed with.
            if (!canView && !closed && !consultation) ...<Widget>[
              const SizedBox(height: AppSpacing.xs),
              Text(
                l10n.docPreviewUnavailableReassurance,
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
                textAlign: TextAlign.center,
              ),
            ],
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
            if (canView) ...<Widget>[
              QButton.primary(
                key: const Key('document-preview-view-action'),
                label: l10n.delView,
                onPressed: blocked != null ? null : _view,
                disabledReason: blocked,
                isLoading: _viewing,
                loadingLabel: l10n.docPreviewOpening,
                analyticsAction: 'preview_view_document',
              ),
              const SizedBox(height: AppSpacing.sm),
            ],
            // **Keeping the file is not the same as reading it** (`WN-245`). Reading
            // happens in the app; this leaves a copy on the phone, which is the one thing
            // the reader above cannot do for a client who wants their own.
            if (canDownload) ...<Widget>[
              QButton.secondary(
                label: _downloaded
                    ? l10n.docPreviewDownloaded
                    : l10n.delDownload,
                // Not nulled while downloading: QButton treats a loading control as
                // disabled, and a null handler with no reason fails SF-08's assertion.
                onPressed: _downloaded || blocked != null ? null : _download,
                // Saved is a reason too (SF-08): with none, the control was disabled and
                // silent, and QButton's assertion failed the moment a download finished.
                disabledReason: _downloaded
                    ? l10n.docPreviewDownloadedReason
                    : blocked,
                isLoading: _downloading,
                loadingLabel: l10n.docPreviewDownloading,
                analyticsAction: 'preview_download_document',
              ),
              const SizedBox(height: AppSpacing.sm),
            ],
            // **Where the copy the user can keep actually comes from.** Saving leaves the
            // file inside the app; this is the step that puts it somewhere they chose.
            if (canShare) ...<Widget>[
              QButton.secondary(
                key: const Key('document-preview-share-action'),
                label: l10n.delShare,
                onPressed: blocked != null ? null : _share,
                disabledReason: blocked,
                isLoading: _sharing,
                loadingLabel: l10n.docPreviewSharing,
                analyticsAction: 'preview_share_document',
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

  /// Reads it here. The twin of [_open], failing the same way — the difference is only
  /// where the bytes end up.
  Future<void> _view() async {
    final Future<String?> Function()? view = widget.onView;
    if (view == null) return;
    setState(() {
      _viewing = true;
      _openFailure = null;
    });
    try {
      final String? password = await view();
      if (mounted && password != null) {
        setState(() {
          _password = password;
          // Copied, because the viewer it opens will ask for it.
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
      if (mounted) setState(() => _viewing = false);
    }
  }

  /// Saves the file to the phone. The twin of [_view], failing the same way.
  Future<void> _share() async {
    final Future<void> Function()? share = widget.onShare;
    if (share == null) return;
    setState(() {
      _sharing = true;
      _openFailure = null;
    });
    try {
      await share();
    } on Object catch (error) {
      // Reported where the control is, as the other two are: a share that failed with no
      // sentence is a button that plainly did nothing.
      if (!mounted) return;
      setState(
        () => _openFailure = FailureCopy.of(
          context.l10n,
          FailureMapper.map(error),
        ).body,
      );
    } finally {
      if (mounted) setState(() => _sharing = false);
    }
  }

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
    // **Reflows rather than shrinks (SF-03).** Two tiles side by side stop fitting
    // somewhere past 130% once the labels lengthen — and a Filipino "Get help" is longer
    // than an English one, so this is not a hypothetical. 1.3 is the same threshold
    // `QOptionTile` uses, for the same reason.
    final bool stacked = MediaQuery.textScalerOf(context).scale(1) > 1.3;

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
          if (delete != null) ...<Widget>[
            Expanded(child: delete),
            const SizedBox(width: AppSizing.destructiveNeighbourSpacing),
          ],
          Expanded(child: help),
        ],
      ),
    );
  }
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
                  QStatusBadge(
                    label: status.labelOf(
                      l10n,
                      isConsultation: document.isConsultation,
                    ),
                    tone: status.tone,
                    icon: status.badgeIcon,
                  ),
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
