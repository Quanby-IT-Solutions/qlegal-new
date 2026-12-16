import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/q_error_view.dart';
import 'package:mobile/core/shell/q_loading_view.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_skeleton.dart';
import 'package:mobile/shared/widgets/q_soft_card.dart';

/// Centred empty state (mockup 10a / spec §1.8): icon tile + title + hint + one action.
class QPageEmptyState extends StatelessWidget {
  const QPageEmptyState({
    super.key,
    required this.title,
    required this.hint,
    this.icon = Icons.inbox_outlined,
    this.actionLabel,
    this.onAction,
    this.actionIcon,
    this.actionKey,
  });

  final String title;
  final String hint;
  final IconData icon;
  final String? actionLabel;
  final VoidCallback? onAction;
  final IconData? actionIcon;

  /// Optional key on the action button (e.g. `Key('tpl-clear-filters')`).
  final Key? actionKey;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.symmetric(
        vertical: AppSpacing.huge,
        horizontal: AppSpacing.md,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          Container(
            width: 72,
            height: 72,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: theme.colorScheme.surfaceContainer,
              borderRadius: AppRadius.cardAll,
            ),
            child: Icon(icon, size: 40, color: theme.colorScheme.primary),
          ),
          const SizedBox(height: AppSpacing.md),
          Text(
            title,
            textAlign: TextAlign.center,
            style: theme.textTheme.titleMedium?.copyWith(
              color: AppPalette.navy,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
          Text(
            hint,
            textAlign: TextAlign.center,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: AppSemanticColors.textSecondary,
            ),
          ),
          if (actionLabel != null && onAction != null) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            OutlinedButton.icon(
              key: actionKey,
              onPressed: onAction,
              icon: Icon(actionIcon ?? Icons.refresh, size: AppSizing.iconSm),
              label: Text(actionLabel!),
            ),
          ],
        ],
      ),
    );
  }
}

/// List / page error with Retry. Prefer [QErrorView] when a [QFailure] is available.
class QPageErrorState extends StatelessWidget {
  const QPageErrorState({
    super.key,
    required this.message,
    required this.onRetry,
    this.failure,
  });

  /// Plain message when [failure] is null (existing string-error screens).
  final String message;
  final VoidCallback onRetry;
  final QFailure? failure;

  @override
  Widget build(BuildContext context) {
    if (failure != null) {
      return QErrorView(failure: failure!, onRetry: onRetry);
    }
    final ThemeData theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.symmetric(
        vertical: AppSpacing.xl,
        horizontal: AppSpacing.md,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          Text(
            message,
            textAlign: TextAlign.center,
            style: theme.textTheme.bodyMedium,
          ),
          const SizedBox(height: AppSpacing.sm),
          OutlinedButton(
            onPressed: onRetry,
            child: Text(context.l10n.shellRetryAction),
          ),
        ],
      ),
    );
  }
}

/// First-load skeleton that mirrors a list page (mockup 10b): optional KPI strip +
/// day kickers with grouped skeleton rows. Wraps [QSkeletonRows] / [QSkeletonBlock].
class QPageListSkeleton extends StatelessWidget {
  const QPageListSkeleton({
    super.key,
    this.showStatStrip = false,
    this.groups = 2,
    this.rowsPerGroup = 3,
  });

  final bool showStatStrip;
  final int groups;
  final int rowsPerGroup;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      container: true,
      label: MaterialLocalizations.of(context).refreshIndicatorSemanticLabel,
      child: ExcludeSemantics(
        child: Column(
          key: const Key('q-page-list-skeleton'),
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            if (showStatStrip) ...<Widget>[
              QSoftCard(
                padding: const EdgeInsets.symmetric(
                  horizontal: AppSpacing.md,
                  vertical: AppSpacing.sm,
                ),
                child: Row(
                  children: <Widget>[
                    for (int i = 0; i < 3; i++) ...<Widget>[
                      if (i > 0) const SizedBox(width: AppSpacing.md),
                      const Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            QSkeletonBlock(width: 48, height: 10),
                            SizedBox(height: AppSpacing.xs),
                            QSkeletonBlock(width: 28, height: 18),
                          ],
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: AppSpacing.md),
            ],
            for (int g = 0; g < groups; g++) ...<Widget>[
              const Padding(
                padding: EdgeInsets.only(
                  top: AppSpacing.sm,
                  bottom: AppSpacing.xs,
                  left: AppSpacing.xs,
                ),
                child: QSkeletonBlock(width: 96, height: 10, radius: 6),
              ),
              QSoftCard(
                padding: EdgeInsets.zero,
                child: Column(
                  children: <Widget>[
                    for (int r = 0; r < rowsPerGroup; r++) ...<Widget>[
                      if (r > 0)
                        Divider(
                          height: 1,
                          thickness: 1,
                          color: Theme.of(context).colorScheme.outlineVariant,
                          indent: 72,
                        ),
                      const Padding(
                        padding: EdgeInsets.all(AppSpacing.sm),
                        child: Row(
                          children: <Widget>[
                            QSkeletonBlock(width: 48, height: 48, radius: 12),
                            SizedBox(width: AppSpacing.sm),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: <Widget>[
                                  QSkeletonBlock(height: 14),
                                  SizedBox(height: AppSpacing.xs),
                                  QSkeletonBlock(width: 140, height: 10),
                                  SizedBox(height: AppSpacing.xs),
                                  QSkeletonBlock(width: 80, height: 10),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// Thin wrapper that surfaces [QLoadingView] for full-page first loads that are not
/// skeleton-shaped (pushed detail, forms). Prefer [QPageListSkeleton] on list tabs.
class QPageLoadingState extends StatelessWidget {
  const QPageLoadingState({super.key, required this.label, this.body});

  final String label;
  final String? body;

  @override
  Widget build(BuildContext context) =>
      QLoadingView(label: label, body: body);
}
