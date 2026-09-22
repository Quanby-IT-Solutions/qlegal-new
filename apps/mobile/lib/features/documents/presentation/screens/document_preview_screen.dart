import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/core/shell/failure_copy.dart';
import 'dart:io';

import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/security/q_protected_surface.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/documents/domain/document_preview.dart';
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

  /// Called **only** after the SF-24 confirmation has been given.
  ///
  /// **Null where the request cannot be withdrawn** (QA-DOC-2 F4). The server has no
  /// delete; what a client may do is cancel their own review request, and only while it is
  /// `open`, `pending` or `quote_sent`. An appointment or a quicksign project is not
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
  /// actions, and where they go. Null for every document that carries none, which is the
  /// usual case: the server's signed-documents list decides, and the caller asks it.
  final Widget? lifecycle;

  /// Why the file itself is withheld, when it is (`WN-247`).
  ///
  /// **A withheld file and an unfetchable one are different situations and must not share
  /// a panel.** `onOpen == null` already means "this row's file cannot be resolved", and
  /// its copy says we cannot show the document *yet* — which reads, to a client whose
  /// certified true copy is still pending, as a broken app rather than as a step they have
  /// not finished. When this is set the controls are not drawn at all and this sentence
  /// stands in their place, beside the [lifecycle] card that says what to do next.
  ///
  /// Null for every document that is not withheld, which is the usual case.
  final String? fileLockedReason;

  /// The sealed PDF's password, where the caller already knows one (`WN-251`).
  ///
  /// **Shown on arrival rather than as a reward for pressing Open.** The password used to
  /// surface only once [onOpen] had run and answered with one — so a client looking at
  /// their granted document saw no password, handed the file to a viewer, and met a prompt
  /// they had nothing to type into. The panel is the same one either way; this is where
  /// the answer comes from when it is known up front.
  ///
  /// [onOpen]'s answer still wins: it is read from the same fetch that produced the file,
  /// so it is the fresher of the two.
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
  bool _opening = false;
  String? _openFailure;

  /// The sealed PDF's password, once an open or a download has told us one exists.
  String? _password;
  bool _passwordCopied = false;
  bool _downloading = false;
  bool _downloaded = false;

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

    // SEC-06: the matrix has named this surface `blocked` on Android since M2, and no
    // screen applied it — so the published matrix, the hardening gate and its evidence
    // file all reported a notarial instrument protected while a screenshot of one
    // succeeded. Applying the declaration is the fix; see PAL-25 F1.
    return QProtectedSurface(
      surfaceId: 'document_preview',
      child: QAnalyticsStep(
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
                    builder: (BuildContext context, BoxConstraints constraints) => SingleChildScrollView(
                      child: Column(
                        children: <Widget>[
                          SizedBox(
                            height: (constraints.maxHeight * 0.6).clamp(
                              240,
                              double.infinity,
                            ),
                            child: widget.document.isAvailable
                                ? _page(theme, l10n)
                                : _unavailable(theme, l10n),
                          ),
                          if (widget.document.isAvailable) _controls(l10n),
                          // **The controls are capped; the page above them is not**
                          // (`WN-242`). A document page wants every point an iPad has
                          // — that is the thing being read — but a destructive button
                          // 1366 points wide is a target the thumb cannot reach either
                          // end of. The cap used to live on the rename form, which was
                          // the only capped thing on this screen; it belongs here.
                          if (_actions(l10n) case final Widget actions?)
                            Padding(
                              padding: AppLayout.pagePadding,
                              child: QReadableWidth(child: actions),
                            ),
                          if (widget.lifecycle != null)
                            Padding(
                              padding: AppLayout.pagePadding,
                              // No column cap applied here: the slot's content owns
                              // its own width (`WN-242`), and wrapping it again would
                              // nest one constraint inside an identical one.
                              child: widget.lifecycle!,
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
      ),
    );
  }

  Widget _page(ThemeData theme, AppL10n l10n) {
    final String path = widget.document.pagePaths[_position.pageIndex];
    final bool exists = File(path).existsSync();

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
            child: exists
                ? Image.file(
                    File(path),
                    fit: BoxFit.contain,
                    // DES-11 — the page is the content, and its text is not something a
                    // label could carry. Announced through the page indicator instead.
                    excludeFromSemantics: true,
                  )
                : Icon(
                    Icons.description_outlined,
                    size: AppSizing.iconLg,
                    color: theme.colorScheme.onSurfaceVariant,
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
    // **The lock wins over every other state in this panel.** A locked file has no Open,
    // no Download and no password to reveal, and drawing any of them — even disabled —
    // would offer a control whose only outcome is the refusal the card below already
    // explains (SF-08, `WN-247`).
    final String? locked = widget.fileLockedReason;
    final bool canOpen = locked == null && widget.onOpen != null;

    // One expression per control, the shape `WN-184` settled on after a disabled control
    // and its stated reason drifted apart twice.
    //
    // **Both reasons, on both controls** (`WN-250`). These were two conditions each, and
    // each knew only half of what disabled it: Open said nothing while a download ran, and
    // Download said nothing while an open ran — so pressing "Open document" disabled
    // Download with no reason to give and tripped the SF-08 assertion in `QButton`, in
    // front of the user, on the one action this panel exists for. The ladder is ordered as
    // the user should be told: what *this* control is doing, then what the other one is.
    final String? openBlocked = _opening
        ? l10n.docPreviewOpening
        : _downloading
        ? l10n.docPreviewDownloading
        : null;
    final String? downloadBlocked = _downloading
        ? l10n.docPreviewDownloading
        : _opening
        ? l10n.docPreviewOpening
        : null;

    // **Scrolls inside its box.** The panel is given a fixed share of the height, and it
    // grew: a failure sentence and a second control together overflowed it by 42 pixels at
    // the default text size, which is before anyone turns text up. Scrolling is what keeps
    // that a longer panel rather than a broken one (SF-19).
    return SingleChildScrollView(
      padding: AppLayout.pagePadding,
      child: QReadableWidth(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: <Widget>[
            Text(
              locked != null
                  ? l10n.ctcAccessLockedTitle
                  : canOpen
                  ? l10n.docPreviewNoInline
                  : l10n.docPreviewUnavailable,
              style: theme.textTheme.headlineSmall,
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: AppSpacing.sm),
            Text(
              locked ??
                  (canOpen
                      ? l10n.docPreviewNoInlineBody
                      : l10n.docPreviewUnavailableBody),
              style: theme.textTheme.bodyLarge,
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
            if (canOpen) ...<Widget>[
              QButton.primary(
                label: l10n.docPreviewOpen,
                onPressed: openBlocked != null ? null : _open,
                disabledReason: openBlocked,
                isLoading: _opening,
                loadingLabel: l10n.docPreviewOpening,
                analyticsAction: 'preview_open_document',
              ),
              const SizedBox(height: AppSpacing.sm),
            ],
            if (locked == null && widget.onDownload != null) ...<Widget>[
              QButton.secondary(
                label: _downloaded
                    ? l10n.docPreviewDownloaded
                    : l10n.delDownload,
                icon: Icons.download_outlined,
                onPressed: downloadBlocked != null ? null : _download,
                disabledReason: downloadBlocked,
                isLoading: _downloading,
                loadingLabel: l10n.docPreviewDownloading,
                analyticsAction: 'preview_download_document',
              ),
              const SizedBox(height: AppSpacing.sm),
            ],
            // The password opens the sealed file. Withheld with it — a locked document that
            // handed over the key and kept the door would be neither one thing nor the other.
            if (locked == null)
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
            QButton.secondary(
              label: l10n.docListGetHelp,
              onPressed: widget.onGetHelp,
              analyticsAction: 'preview_unavailable_help',
            ),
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
        // `_openDocumentFile` already put it on the clipboard on the way to the sheet, so
        // the viewer's prompt can be pasted into without coming back here first.
        setState(() {
          _password = password;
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

  /// Keeps the file, and says so. Never opens the sheet — that is what [_open] is for.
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

  /// What can be done to the document itself.
  ///
  /// **Rename is gone, and it was never real** (`WN-252`). The control rewrote the title
  /// in the list and in the cache and told nobody: there is no rename route in the
  /// contracts, so the app made no request and the server kept the name it had. The new
  /// title survived a relaunch — the cache saw to that — and then reverted the next time
  /// the list was fetched, which is the shape a user reads as the app losing their work.
  /// The same defect QA-DOC-2 F4 found in delete, in the control standing beside it.
  ///
  /// Null when there is nothing to offer, rather than a row of empty padding.
  Widget? _actions(AppL10n l10n) {
    // **No control at all, rather than a disabled one** (QA-DOC-2 F4). A greyed-out button
    // invites the user to work out what would enable it; for a document that simply cannot
    // be withdrawn there is no answer to find.
    if (widget.onDelete == null) return null;
    return QButton.destructive(
      label: l10n.docDeleteAction,
      onPressed: _confirmDelete,
      analyticsAction: 'open_delete_confirmation',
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
