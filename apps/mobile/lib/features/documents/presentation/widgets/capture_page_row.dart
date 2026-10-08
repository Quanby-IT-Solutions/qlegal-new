import 'dart:io';

import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/documents/domain/capture_session.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';
import 'package:mobile/shared/widgets/widgets.dart';

class CapturePageRow extends StatelessWidget {
  const CapturePageRow({
    super.key,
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
    final String pageLabel = l10n.docCapturePageLabel(position, total);
    final bool stacked = MediaQuery.textScalerOf(context).scale(1) > 1.3;

    return QCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              _Thumbnail(path: page.path),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Semantics(
                  header: true,
                  child: Text(pageLabel, style: theme.textTheme.titleMedium),
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          // Two to a row at normal size; one to a row at large text, where two buttons
          // cannot share the width without splitting their words (SF-03).
          _ActionGroup(
            stacked: stacked,
            children: <Widget>[
              _PageAction(
                key: Key('capture-page-${page.id}-retake'),
                label: l10n.docCaptureRetake,
                semanticLabel: '${l10n.docCaptureRetake}, $pageLabel',
                icon: Icons.refresh,
                onPressed: onRetake,
              ),
              _PageAction(
                key: Key('capture-page-${page.id}-remove'),
                label: l10n.docCaptureRemove,
                semanticLabel: '${l10n.docCaptureRemove}, $pageLabel',
                icon: Icons.delete_outline,
                onPressed: onRemove,
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.xs),
          _ActionGroup(
            stacked: stacked,
            children: <Widget>[
              _PageAction(
                key: Key('capture-page-${page.id}-move-up'),
                label: l10n.docCaptureMoveUp,
                semanticLabel: '${l10n.docCaptureMoveUp}, $pageLabel',
                icon: Icons.arrow_upward,
                onPressed: canMoveUp ? onMoveUp : null,
              ),
              _PageAction(
                key: Key('capture-page-${page.id}-move-down'),
                label: l10n.docCaptureMoveDown,
                semanticLabel: '${l10n.docCaptureMoveDown}, $pageLabel',
                icon: Icons.arrow_downward,
                onPressed: canMoveDown ? onMoveDown : null,
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _ActionGroup extends StatelessWidget {
  const _ActionGroup({required this.stacked, required this.children});

  final bool stacked;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    if (stacked) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          children.first,
          const SizedBox(height: AppSpacing.xs),
          children.last,
        ],
      );
    }
    return Row(
      children: <Widget>[
        Expanded(child: children.first),
        const SizedBox(width: AppSpacing.xs),
        Expanded(child: children.last),
      ],
    );
  }
}

class _Thumbnail extends StatelessWidget {
  const _Thumbnail({required this.path});

  final String path;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final File file = File(path);
    return ExcludeSemantics(
      child: Container(
        width: AppSizing.iconLg + AppSpacing.xl,
        height: AppSizing.iconLg + AppSpacing.huge - AppSpacing.xs,
        decoration: BoxDecoration(
          color: theme.colorScheme.surfaceContainerHighest,
          borderRadius: AppRadius.smAll,
        ),
        clipBehavior: Clip.antiAlias,
        child: file.existsSync()
            ? Image.file(
                file,
                fit: BoxFit.cover,
                excludeFromSemantics: true,
                errorBuilder: (_, _, _) => _placeholder(theme),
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

class _PageAction extends StatelessWidget {
  const _PageAction({
    super.key,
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
        label: QWordSafeText(label),
      ),
    ),
  );
}
