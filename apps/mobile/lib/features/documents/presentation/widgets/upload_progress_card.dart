import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/documents/domain/document_type.dart';
import 'package:mobile/features/documents/domain/upload_constraints.dart';
import 'package:mobile/features/documents/domain/upload_task.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// What an upload is doing, on the screen the user is looking at (`WN-220`).
///
/// **The screen that starts an upload showed nothing while it ran.** `AddDocumentScreen`
/// took `onChoose`, `onBack`, `constraints` and `rejection` — no busy state, no progress,
/// nothing. Its route held a `_busy` flag and used it only to silence the tap handlers, so
/// picking a file closed the picker and returned the user to an identical screen while a
/// multi-megabyte chunked upload ran invisibly behind it. The taps they would make to check
/// were the ones `_busy` swallowed, so it did not merely look dead — it behaved dead.
///
/// The data was always there: `UploadManager` emits the whole queue on every chunk, and
/// `DocumentIntake` subscribed to that stream purely to resolve a completer. Nothing drew
/// it. The copy was there too — `docUploadQueuedLabel`, `docUploadSendingLabel`,
/// `docUploadWaitingLabel`, `docUploadCompletedLabel`, `docUploadRetry` were approved at
/// DOC-1 and read by no screen in the app.
class UploadProgressCard extends StatelessWidget {
  const UploadProgressCard({
    super.key,
    required this.task,
    required this.onRetry,
  });

  final UploadTask task;

  /// The user's one tap after a failure (AC 4). Null while there is nothing to retry.
  final VoidCallback? onRetry;

  /// The approved sentence for each state.
  ///
  /// **`waitingForConnection` is not an error and must never read as one.** Nothing is
  /// wrong, nothing needs the user, and the queue resumes on its own — so it gets the
  /// paused wording and the ordinary colour, not the error one.
  static String labelFor(AppL10n l10n, UploadTask task) => switch (task.state) {
    UploadState.queued => l10n.docUploadQueuedLabel,
    UploadState.uploading => l10n.docUploadSendingLabel(
      (task.progress * 100).round(),
    ),
    UploadState.waitingForConnection => l10n.docUploadWaitingLabel,
    UploadState.failed => switch (task.refusal) {
      UploadRejection.tooLarge => l10n.docUploadRefusedTooLarge,
      UploadRejection.encryptedPdf => l10n.docRejectEncryptedPdf,
      _ => l10n.docUploadFailedLabel,
    },
    UploadState.completed => l10n.docUploadCompletedLabel,
  };

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final bool isError = task.state == UploadState.failed;
    final String label = labelFor(l10n, task);

    return QCard(
      tone: QCardTone.tinted,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(task.displayName, style: theme.textTheme.titleSmall),
          const SizedBox(height: AppSpacing.xxs),

          // **One live region over the whole status**, not one per line. A screen reader
          // announcing every percentage tick would talk over the user for the length of
          // the upload; announcing the state change is the useful part.
          Semantics(
            liveRegion: true,
            child: Text(
              label,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: isError
                    ? theme.colorScheme.error
                    : theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ),

          // Determinate only while bytes are actually moving. A bar sitting at a fixed
          // fraction while the queue waits for a connection reads as a stall; the paused
          // sentence above says the true thing instead.
          if (task.state == UploadState.uploading) ...<Widget>[
            const SizedBox(height: AppSpacing.sm),
            ClipRRect(
              borderRadius: AppRadius.smAll,
              child: LinearProgressIndicator(
                value: task.progress,
                // Excluded from semantics: the percentage is already in the live region
                // above, and a second announcement of the same number is noise.
                semanticsLabel: null,
              ),
            ),
          ],

          // **What the server actually stored** (`WN-222`). Word documents and camera
          // images can become PDFs on the way in, so the file the notary opens is not
          // always the file the picker handed over. The fallback to the sent type is only
          // allowed after completion; while bytes are still moving it would call a
          // converting image "Photo" before the server has answered with "PDF".
          if (task.state == UploadState.completed)
            if (task.documentType case final DocumentType type) ...<Widget>[
              const SizedBox(height: AppSpacing.xxs),
              Text(
                type.labelOf(l10n),
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
            ],

          if (task.capturePageCount case final int pages
              when pages > 1) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            // AC 4 — a multi-page capture is never restarted, and saying so is what stops
            // a user retaking twelve photographs they did not need to retake.
            Text(
              l10n.docUploadPagesKept(pages),
              style: theme.textTheme.bodySmall,
            ),
          ],

          if (onRetry != null) ...<Widget>[
            const SizedBox(height: AppSpacing.sm),
            QButton.secondary(
              label: l10n.docUploadRetry,
              onPressed: onRetry,
              analyticsAction: 'document_upload_retry',
            ),
          ],
        ],
      ),
    );
  }
}
