import 'dart:io';

import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/documents/domain/capture_session.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Multi-page capture with per-page retake and reordering (DOC-1, FR-DOC-02, SF-14).
///
/// **Reordering is up and down buttons, not a drag.** SF-14 requires large controls "each
/// with a simple-tap equivalent", and drag-to-reorder has no tap equivalent — it is the
/// one interaction a user with a tremor, a stylus, or a screen reader cannot complete. Two
/// buttons produce exactly the same orderings and are reachable by every input.
class CapturePagesScreen extends StatelessWidget {
  const CapturePagesScreen({
    super.key,
    required this.session,
    required this.onAddPage,
    required this.onRetake,
    required this.onRemove,
    required this.onMoveUp,
    required this.onMoveDown,
    required this.onDone,
    required this.onBack,
    this.isCameraAvailable = true,
  });

  final CaptureSession session;
  final VoidCallback onAddPage;
  final void Function(String pageId) onRetake;
  final void Function(String pageId) onRemove;
  final void Function(String pageId) onMoveUp;
  final void Function(String pageId) onMoveDown;
  final VoidCallback onDone;
  final VoidCallback onBack;

  /// Held with ONB-8's capture provider (INT-03, `R-04`). False draws no shutter, for the
  /// reason ONB-8 gives: a button that cannot take a photo has the user conclude the app
  /// is broken rather than unfinished.
  final bool isCameraAvailable;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'documents',
      step: 'capture_pages',
      index: 2,
      count: 2,
      child: SafeArea(
        bottom: false,
        child: Column(
          children: <Widget>[
            Align(
              alignment: Alignment.centerLeft,
              child: Padding(
                padding: const EdgeInsets.only(left: AppSpacing.sm),
                child: QBackControl(label: l10n.commonBack, onPressed: onBack),
              ),
            ),
            Expanded(
              child: QFormLayout(
                primaryAction: QButton.primary(
                  label: session.isEmpty
                      ? l10n.docCaptureAddPage
                      : l10n.docCaptureDone,
                  onPressed: !isCameraAvailable && session.isEmpty
                      ? null
                      : session.isEmpty
                      ? onAddPage
                      : onDone,
                  disabledReason: isCameraAvailable
                      ? null
                      : l10n.docCaptureUnavailable,
                  analyticsAction: session.isEmpty
                      ? 'capture_first_page'
                      : 'finish_capture',
                ),
                secondaryAction: session.isEmpty || !isCameraAvailable
                    ? null
                    : QButton.secondary(
                        label: l10n.docCaptureAddPage,
                        onPressed: onAddPage,
                        analyticsAction: 'capture_next_page',
                      ),
                children: <Widget>[
                  Text(
                    l10n.docCaptureTitle,
                    style: theme.textTheme.headlineMedium,
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  // The count, in words, announced as a live region so a screen-reader
                  // user hears it change after each shot (FR-DOC-02).
                  Semantics(
                    liveRegion: true,
                    child: Text(
                      l10n.docCapturePageCount(session.pageCount),
                      style: theme.textTheme.titleMedium?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ),
                  const SizedBox(height: AppSpacing.lg),

                  if (!isCameraAvailable)
                    QCard(
                      tone: QCardTone.tinted,
                      child: Text(
                        l10n.docCaptureUnavailable,
                        style: theme.textTheme.bodyMedium,
                      ),
                    )
                  else if (session.isEmpty)
                    QGuidanceSlot(
                      message: l10n.docCaptureEmpty,
                      tone: QCardTone.tinted,
                    )
                  else
                    for (final CapturedPage page in session.pages)
                      Padding(
                        padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                        child: _PageRow(
                          page: page,
                          position: session.positionOf(page.id)!,
                          total: session.pageCount,
                          canMoveUp: session.canMoveUp(page.id),
                          canMoveDown: session.canMoveDown(page.id),
                          onRetake: () => onRetake(page.id),
                          onRemove: () => onRemove(page.id),
                          onMoveUp: () => onMoveUp(page.id),
                          onMoveDown: () => onMoveDown(page.id),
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

class _PageRow extends StatelessWidget {
  const _PageRow({
    required this.page,
    required this.position,
    required this.total,
    required this.canMoveUp,
    required this.canMoveDown,
    required this.onRetake,
    required this.onRemove,
    required this.onMoveUp,
    required this.onMoveDown,
  });

  final CapturedPage page;
  final int position;
  final int total;
  final bool canMoveUp;
  final bool canMoveDown;
  final VoidCallback onRetake;
  final VoidCallback onRemove;
  final VoidCallback onMoveUp;
  final VoidCallback onMoveDown;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String label = l10n.docCapturePageLabel(position, total);

    return QCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              // The thumbnail is decorative: the page's identity is its number, which the
              // heading already carries. Describing the image would read a photograph of
              // text as "image" and tell the user nothing.
              _Thumbnail(path: page.path),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Semantics(
                  header: true,
                  child: Text(label, style: theme.textTheme.titleMedium),
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          // Every control names the page it acts on, so "Retake" heard four times in a
          // list is four distinguishable actions rather than one repeated word.
          //
          // **A fixed two-by-two grid, not a `Wrap`.** Wrap asks its children for their
          // intrinsic width, and inside `QFormLayout`'s constrained region that
          // measurement feeds back into the constraint it was measured under — a layout
          // that does not settle. It is also worse for the user it is for: with Wrap the
          // controls change position between scales and between pages, so the button that
          // was bottom-left is somewhere else on the next row.
          Row(
            children: <Widget>[
              Expanded(
                child: _PageAction(
                  label: l10n.docCaptureRetake,
                  semanticLabel: '${l10n.docCaptureRetake}, $label',
                  icon: Icons.refresh,
                  onPressed: onRetake,
                ),
              ),
              const SizedBox(width: AppSpacing.xs),
              Expanded(
                child: _PageAction(
                  label: l10n.docCaptureRemove,
                  semanticLabel: '${l10n.docCaptureRemove}, $label',
                  icon: Icons.delete_outline,
                  onPressed: onRemove,
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.xs),
          Row(
            children: <Widget>[
              Expanded(
                child: _PageAction(
                  label: l10n.docCaptureMoveUp,
                  semanticLabel: '${l10n.docCaptureMoveUp}, $label',
                  icon: Icons.arrow_upward,
                  onPressed: canMoveUp ? onMoveUp : null,
                ),
              ),
              const SizedBox(width: AppSpacing.xs),
              Expanded(
                child: _PageAction(
                  label: l10n.docCaptureMoveDown,
                  semanticLabel: '${l10n.docCaptureMoveDown}, $label',
                  icon: Icons.arrow_downward,
                  onPressed: canMoveDown ? onMoveDown : null,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _Thumbnail extends StatelessWidget {
  const _Thumbnail({required this.path});

  final String path;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    // Existence is checked before the image pipeline is asked for anything.
    //
    // **Not belt-and-braces on top of `errorBuilder`.** `errorBuilder` runs when a decode
    // *fails*; a loader for a file that was never there does not fail so much as never
    // settle, and anything waiting for the frame to go quiet waits with it. It also
    // happens in production: Android reclaims camera temp files under storage pressure,
    // and a page whose file has gone must still draw its row so the user can retake it.
    final bool exists = File(path).existsSync();

    return ExcludeSemantics(
      child: Container(
        // A page thumbnail, sized to the FND-1 scale rather than to a number: `iconLg`
        // wide and half again tall, which is roughly a portrait page.
        width: AppSizing.iconLg + AppSpacing.xl,
        height: AppSizing.iconLg + AppSpacing.huge - AppSpacing.xs,
        decoration: BoxDecoration(
          color: theme.colorScheme.surfaceContainerHighest,
          borderRadius: AppRadius.smAll,
        ),
        clipBehavior: Clip.antiAlias,
        child: exists
            ? Image.file(
                File(path),
                fit: BoxFit.cover,
                // DES-11 — decorative. The page's identity is its number, which the row's
                // heading already carries; describing the image would announce a
                // photograph of text as "image" and tell the user nothing they can use.
                excludeFromSemantics: true,
                errorBuilder: (BuildContext context, Object _, StackTrace? _) =>
                    _placeholder(theme),
              )
            : _placeholder(theme),
      ),
    );
  }

  Widget _placeholder(ThemeData theme) => Icon(
    Icons.description_outlined,
    color: theme.colorScheme.onSurfaceVariant,
  );
}

/// One page control — icon **and** text, never icon alone (SF-07, DES-27).
class _PageAction extends StatelessWidget {
  const _PageAction({
    required this.label,
    required this.semanticLabel,
    required this.icon,
    required this.onPressed,
  });

  final String label;
  final String semanticLabel;
  final IconData icon;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) => Semantics(
    label: semanticLabel,
    button: true,
    enabled: onPressed != null,
    excludeSemantics: true,
    child: QTapTarget(
      child: OutlinedButton.icon(
        onPressed: onPressed,
        icon: Icon(icon, size: AppSizing.iconSm),
        label: Text(label),
      ),
    ),
  );
}
