import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/documents/domain/capture_session.dart';
import 'package:mobile/features/documents/domain/upload_task.dart';
import 'package:mobile/features/documents/presentation/widgets/capture_page_row.dart';
import 'package:mobile/features/documents/presentation/widgets/upload_progress_card.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Multi-page capture with simple-tap retake, removal, and reordering controls.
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
    this.documentName,
    this.onDocumentNameChanged,
    this.isSending = false,
    this.upload,
  });

  final CaptureSession session;
  final VoidCallback onAddPage;
  final void Function(String pageId) onRetake;
  final void Function(String pageId) onRemove;
  final void Function(String pageId) onMoveUp;
  final void Function(String pageId) onMoveDown;
  final VoidCallback onDone;
  final VoidCallback onBack;
  final bool isCameraAvailable;

  /// What the document is called, as it stands.
  ///
  /// **A capture has no name of its own.** A picked file arrives with one the user chose
  /// in some other app; a photograph arrives as whatever the camera plugin wrote to the
  /// cache — `image_picker7351953293.jpg` — and that is what `IntakeCompleted.title`
  /// carried into the request, onto the review step and in front of the notary. Null
  /// leaves the field on its own default rather than empty.
  final String? documentName;

  /// Null leaves the field read-only, which is what the snapshot cases want.
  final ValueChanged<String>? onDocumentNameChanged;

  /// The pages are being sent, and every control that would change them is held.
  ///
  /// **The screen had no idea this was happening.** `onDone` started N uploads and the
  /// route's `_busy` flag silenced `onAddPage` and nothing else, so the finishing action
  /// stayed lit, the rows stayed tappable, and a multi-page capture on mobile data looked
  /// for tens of seconds exactly like a screen that had ignored the tap. Reported as
  /// "clicking use these pages is like stale or freezing", which is precisely what it is:
  /// nothing on the screen moves while the longest wait in the flow runs.
  final bool isSending;

  /// The upload in flight, redrawn on every chunk. Null before the first one starts.
  final UploadTask? upload;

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
              // **A scrolling page rather than [QFormLayout]'s pinned action.** The
              // reference stacks the "add another" panel, the confirmation and the
              // finishing action at the foot, in that order. Pinned, the first two land
              // *below* a control that comes *after* them in the tree and focus runs
              // bottom-to-top through them (SF-30); pinning all three instead puts a
              // third of the viewport under a cap that a 200% render immediately hits.
              // In the flow they read and traverse the same way round.
              child: SingleChildScrollView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: AppLayout.pagePadding.copyWith(
                  top: AppSpacing.xs,
                  // **Plus the keyboard.** The name field is the first control on this
                  // screen an on-screen keyboard can cover, and this page owns no
                  // `Scaffold` to resize for it — so the room the keyboard takes is added
                  // to the scroll extent instead, leaving the field reachable while it is
                  // being typed into.
                  bottom:
                      AppSpacing.xxl +
                      MediaQuery.paddingOf(context).bottom +
                      MediaQuery.viewInsetsOf(context).bottom,
                ),
                child: QReadableWidth(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: <Widget>[
                      Text(
                        l10n.docCaptureEyebrow,
                        style: theme.textTheme.labelLarge?.copyWith(
                          color: theme.colorScheme.primary,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.xxs),
                      Text(
                        l10n.docCaptureTitle,
                        style: theme.textTheme.displaySmall,
                      ),
                      const SizedBox(height: AppSpacing.xxs),
                      Text(
                        l10n.docCaptureSubtitle,
                        style: theme.textTheme.bodyLarge?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.xs),
                      Semantics(
                        liveRegion: true,
                        child: Text(
                          l10n.docCapturePageCount(session.pageCount),
                          style: theme.textTheme.titleMedium?.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                        ),
                      ),
                      const SizedBox(height: AppSpacing.sm),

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
                            padding: const EdgeInsets.only(
                              bottom: AppSpacing.sm,
                            ),
                            child: CapturePageRow(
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

                      if (!session.isEmpty && isCameraAvailable) ...<Widget>[
                        _AddAnotherPanel(
                          onPressed: isSending ? () {} : onAddPage,
                        ),
                        const SizedBox(height: AppSpacing.sm),
                      ],
                      if (!session.isEmpty) ...<Widget>[
                        // **The name, above the action that spends it.** Asked here and
                        // not on the previous screen because there is nothing to name
                        // until there are pages, and not after the upload because the
                        // title is what the upload is filed under.
                        _DocumentNameField(
                          key: const Key('capture-pages-name'),
                          initialValue:
                              documentName ?? l10n.docCaptureNameDefault,
                          enabled: !isSending && onDocumentNameChanged != null,
                          onChanged: onDocumentNameChanged,
                        ),
                        const SizedBox(height: AppSpacing.sm),
                      ],
                      // **What is happening, while it happens.** The progress card is the
                      // one the choices screen already uses for this queue, so a user who
                      // has sent a document before recognises it — and it reports bytes
                      // from the transport rather than a spinner on a timer.
                      if (isSending && upload != null) ...<Widget>[
                        UploadProgressCard(
                          key: const Key('capture-pages-upload'),
                          task: upload!,
                          // Nothing to offer: the route is still awaiting this queue, and
                          // a retry control here would start a second send of the same
                          // pages. A failure comes back to the choices screen, which has
                          // the retry.
                          onRetry: null,
                        ),
                        const SizedBox(height: AppSpacing.sm),
                      ] else if (!session.isEmpty) ...<Widget>[
                        // Directly above the action it qualifies: what continuing means.
                        _ConfirmNotice(key: const Key('capture-pages-confirm')),
                        const SizedBox(height: AppSpacing.sm),
                      ],
                      QButton.primary(
                        key: const Key('capture-pages-primary-action'),
                        icon: Icons.arrow_forward,
                        iconAlignment: IconAlignment.end,
                        fullWidth: true,
                        label: session.isEmpty
                            ? l10n.docCaptureAddPage
                            : l10n.docCaptureDone,
                        // SF-30: a busy control says what it is doing. `QButton` also
                        // treats loading as disabled, so the second tap that would queue
                        // the same pages twice cannot land.
                        isLoading: isSending,
                        loadingLabel: l10n.docCaptureSending,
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

/// The one thing only the user can supply: what this document is called.
///
/// **Owns its controller so the screen can stay a pure function of its inputs.** The route
/// holds the name as a plain `String` and rebuilds on every keystroke; a `TextEditingController`
/// rebuilt alongside it would reset the cursor to the start of the field on each character,
/// which is the classic way a text field becomes unusable. Seeded once from [initialValue]
/// and never re-seeded underneath the user.
class _DocumentNameField extends StatefulWidget {
  const _DocumentNameField({
    super.key,
    required this.initialValue,
    required this.enabled,
    this.onChanged,
  });

  final String initialValue;
  final bool enabled;
  final ValueChanged<String>? onChanged;

  @override
  State<_DocumentNameField> createState() => _DocumentNameFieldState();
}

class _DocumentNameFieldState extends State<_DocumentNameField> {
  late final TextEditingController _controller = TextEditingController(
    text: widget.initialValue,
  );

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    // **This screen is its own sheet of material.** It is pushed as a page and owns no
    // `Scaffold`, which `_AddAnotherPanel` below already compensates for the same way —
    // and a `TextField` asserts on a missing `Material` ancestor rather than degrading.
    // Transparent, so the card tones behind it are unchanged.
    return Material(
      type: MaterialType.transparency,
      child: QTextField(
        label: l10n.docCaptureNameLabel,
        controller: _controller,
        hintText: l10n.docCaptureNameHint,
        helperText: l10n.docCaptureNameHelper,
        enabled: widget.enabled,
        // SF-08: held during the send, and saying which — an inert field with no
        // explanation reads as a field that is broken. Its own sentence, not the
        // action's: the same line twice on one screen reads as one line drawn twice.
        disabledReason: widget.enabled ? null : l10n.docCaptureNameLocked,
        textCapitalization: TextCapitalization.words,
        // A document title is a proper name — a deed, a company, a surname — and
        // autocorrect rewrites the ones it does not recognise.
        autocorrect: false,
        textInputAction: TextInputAction.done,
        onChanged: widget.onChanged,
      ),
    );
  }
}

/// The reference's "add another page" panel: a filled disc, its name, and what it does.
class _AddAnotherPanel extends StatelessWidget {
  const _AddAnotherPanel({required this.onPressed});

  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return Semantics(
      button: true,
      label: '${l10n.docCaptureAddAnother}. ${l10n.docCaptureAddAnotherDetail}',
      excludeSemantics: true,
      onTap: onPressed,
      child: Material(
        color: theme.colorScheme.primaryContainer,
        borderRadius: AppRadius.cardAll,
        child: InkWell(
          key: const Key('capture-pages-add-action'),
          onTap: onPressed,
          borderRadius: AppRadius.cardAll,
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Row(
              children: <Widget>[
                SizedBox.square(
                  dimension: MediaQuery.textScalerOf(
                    context,
                  ).scale(AppSizing.minTouchTarget),
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      color: theme.colorScheme.primary,
                      shape: BoxShape.circle,
                    ),
                    child: Icon(
                      Icons.add,
                      size: AppSizing.iconMd,
                      color: theme.colorScheme.onPrimary,
                    ),
                  ),
                ),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      Text(
                        l10n.docCaptureAddAnother,
                        style: theme.textTheme.titleSmall?.copyWith(
                          color: theme.colorScheme.secondary,
                        ),
                      ),
                      Text(
                        l10n.docCaptureAddAnotherDetail,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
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
    );
  }
}

/// What continuing means, said before the control that does it.
class _ConfirmNotice extends StatelessWidget {
  const _ConfirmNotice({super.key});

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return Semantics(
      container: true,
      child: QCard(
        tone: QCardTone.tinted,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            QIcon(QIcons.information, color: theme.colorScheme.primary),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: Text(
                context.l10n.docCaptureConfirm,
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
