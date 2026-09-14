import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/documents/domain/capture_session.dart';
import 'package:mobile/features/documents/presentation/widgets/capture_page_row.dart';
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
                padding: AppLayout.pagePadding.copyWith(
                  bottom: AppSpacing.xxl + MediaQuery.paddingOf(context).bottom,
                ),
                primaryAction: QButton.primary(
                  key: const Key('capture-pages-primary-action'),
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
                        key: const Key('capture-pages-add-action'),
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
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
