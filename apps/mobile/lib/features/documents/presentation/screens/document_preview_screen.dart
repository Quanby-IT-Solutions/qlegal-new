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
    required this.onRename,
    required this.onDelete,
    required this.onGetHelp,
    this.onOpen,
    this.onCopyPassword,
  });

  final PreviewDocument document;
  final VoidCallback onBack;

  /// Called with the accepted new title. Validation happens before this (FR-DOC-08).
  final void Function(String title) onRename;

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

  /// Puts the password back on the clipboard. A seam for the same reason
  /// [ClipboardWriter] is one: a copy should be assertable without a platform channel.
  final Future<void> Function(String password)? onCopyPassword;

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
  String? _openFailure;

  /// The sealed PDF's password, once an open has told us one exists.
  String? _password;
  bool _passwordCopied = false;
  late final TextEditingController _title = TextEditingController(
    text: widget.document.title,
  );
  String? _renameError;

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
                    builder:
                        (BuildContext context, BoxConstraints constraints) =>
                            SingleChildScrollView(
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
                                  if (widget.document.isAvailable)
                                    _controls(l10n),
                                  Padding(
                                    padding: AppLayout.pagePadding,
                                    child: _renaming
                                        ? _renameForm(theme, l10n)
                                        : _actions(l10n),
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
    final bool canOpen = widget.onOpen != null;

    // One expression for both, the shape `WN-184` settled on after a disabled control and
    // its stated reason drifted apart twice.
    final String? blocked = _opening ? l10n.docPreviewOpening : null;

    // **Scrolls inside its box.** The panel is given a fixed share of the height, and it
    // grew: a failure sentence and a second control together overflowed it by 42 pixels at
    // the default text size, which is before anyone turns text up. Scrolling is what keeps
    // that a longer panel rather than a broken one (SF-19).
    return SingleChildScrollView(
      padding: AppLayout.pagePadding,
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: <Widget>[
          Text(
            canOpen ? l10n.docPreviewNoInline : l10n.docPreviewUnavailable,
            style: theme.textTheme.headlineSmall,
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: AppSpacing.sm),
          Text(
            canOpen
                ? l10n.docPreviewNoInlineBody
                : l10n.docPreviewUnavailableBody,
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
              onPressed: blocked != null ? null : _open,
              disabledReason: blocked,
              isLoading: _opening,
              loadingLabel: l10n.docPreviewOpening,
              analyticsAction: 'preview_open_document',
            ),
            const SizedBox(height: AppSpacing.sm),
          ],
          if (_password case final String password?) ...<Widget>[
            _PasswordPanel(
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

    final Widget rename = QButton.secondary(
      label: l10n.docRenameAction,
      onPressed: () => setState(() => _renaming = true),
      analyticsAction: 'open_rename',
    );
    // **No control at all, rather than a disabled one** (QA-DOC-2 F4). A greyed-out button
    // invites the user to work out what would enable it; for a document that simply cannot
    // be withdrawn there is no answer to find.
    final Widget? delete = widget.onDelete == null
        ? null
        : QButton.destructive(
            label: l10n.docDeleteAction,
            onPressed: _confirmDelete,
            analyticsAction: 'open_delete_confirmation',
          );
    if (delete == null) return rename;

    // SF-11's generous separation either way: the neighbour of a destructive control gets
    // `destructiveNeighbourSpacing` rather than the ordinary minimum, because a mis-tap
    // here is unrecoverable.
    if (stacked) {
      return Column(
        children: <Widget>[
          rename,
          const SizedBox(height: AppSizing.destructiveNeighbourSpacing),
          delete,
        ],
      );
    }
    return Row(
      children: <Widget>[
        Expanded(child: rename),
        const SizedBox(width: AppSizing.destructiveNeighbourSpacing),
        Expanded(child: delete),
      ],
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

/// The sealed PDF's password, shown where the file was handed over (FR-DEL-02).
///
/// **A sealed document nobody can open is not delivered.** DocOnChain locks the notarised
/// PDF, so the viewer the system sheet opens asks for a password — and until now the only
/// place it existed was the notary's registry on the web, which a client has no route to.
/// The roster carried it the whole time and the app discarded it.
///
/// `SelectableText` as well as a copy button, the same pairing `_VerificationSection`
/// settled on: a password being read aloud or typed into another device benefits from
/// being selectable, and a copy button alone assumes the next step is a paste.
class _PasswordPanel extends StatelessWidget {
  const _PasswordPanel({
    required this.password,
    required this.copied,
    required this.onCopy,
  });

  final String password;
  final bool copied;
  final Future<void> Function() onCopy;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Semantics(
            header: true,
            child: Text(
              l10n.docPreviewPasswordHeading,
              style: theme.textTheme.titleMedium,
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
          SelectableText(password, style: theme.textTheme.titleMedium),
          const SizedBox(height: AppSpacing.xs),
          Text(
            copied
                ? l10n.docPreviewPasswordCopied
                : l10n.docPreviewPasswordBody,
            style: theme.textTheme.bodyMedium,
          ),
          const SizedBox(height: AppSpacing.md),
          QButton.secondary(
            label: l10n.docPreviewPasswordCopy,
            icon: Icons.copy_outlined,
            onPressed: onCopy,
            analyticsAction: 'preview_copy_password',
          ),
        ],
      ),
    );
  }
}
