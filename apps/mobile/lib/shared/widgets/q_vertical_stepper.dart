import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';

enum QStepState { done, current, locked }

/// One step of a [QVerticalStepper].
class QStepperStep {
  const QStepperStep({
    required this.title,
    required this.state,
    this.summary,
    this.lockReason,
    this.child,
  });

  final String title;
  final QStepState state;

  /// One line shown for a done step.
  final String? summary;

  /// Why a locked step cannot start yet.
  final String? lockReason;

  /// The expanded body of the current step.
  final Widget? child;
}

/// The vertical stepper of the IEN document flow (spec §4.17 screen 3): done steps collapse
/// to a one-line summary, the current step expands, future steps show their lock reason.
///
/// Every step announces "Step n of m, title, current / done / locked: reason".
class QVerticalStepper extends StatelessWidget {
  const QVerticalStepper({super.key, required this.steps});

  final List<QStepperStep> steps;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Material(
      color: theme.colorScheme.surfaceContainer,
      borderRadius: AppRadius.cardAll,
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          children: <Widget>[
            for (final (int i, QStepperStep step) in steps.indexed)
              _StepRow(
                index: i,
                total: steps.length,
                step: step,
                last: i == steps.length - 1,
              ),
          ],
        ),
      ),
    );
  }
}

class _StepRow extends StatelessWidget {
  const _StepRow({
    required this.index,
    required this.total,
    required this.step,
    required this.last,
  });

  final int index;
  final int total;
  final QStepperStep step;
  final bool last;

  static const double _dot = 28;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final ColorScheme scheme = theme.colorScheme;
    final bool current = step.state == QStepState.current;
    final bool done = step.state == QStepState.done;
    final Color dotFill = done
        ? AppSemanticColors.success
        : current
        ? scheme.primary
        : scheme.surfaceContainerLowest;
    final String stateWord = switch (step.state) {
      QStepState.done => 'done',
      QStepState.current => 'current',
      QStepState.locked => 'locked',
    };
    return Semantics(
      container: true,
      label:
          'Step ${index + 1} of $total, ${step.title}, $stateWord'
          '${step.state == QStepState.locked && step.lockReason != null ? ': ${step.lockReason}' : ''}',
      child: IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            SizedBox(
              width: _dot,
              child: Column(
                children: <Widget>[
                  Container(
                    width: _dot,
                    height: _dot,
                    decoration: BoxDecoration(
                      color: dotFill,
                      shape: BoxShape.circle,
                      border: step.state == QStepState.locked
                          ? Border.all(color: scheme.outlineVariant)
                          : null,
                    ),
                    alignment: Alignment.center,
                    child: done
                        ? const Icon(
                            Icons.check,
                            size: 16,
                            color: AppPalette.white,
                          )
                        : Text(
                            '${index + 1}',
                            style: theme.textTheme.labelMedium?.copyWith(
                              color: current
                                  ? AppPalette.white
                                  : scheme.onSurfaceVariant,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                  ),
                  if (!last)
                    Expanded(
                      child: VerticalDivider(
                        width: 2,
                        thickness: 2,
                        color: done
                            ? AppSemanticColors.success
                            : scheme.outlineVariant,
                      ),
                    ),
                ],
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: Padding(
                padding: EdgeInsets.only(bottom: last ? 0 : AppSpacing.md),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Padding(
                      padding: const EdgeInsets.only(top: 3),
                      child: Text(
                        step.title,
                        style: theme.textTheme.titleSmall?.copyWith(
                          color: step.state == QStepState.locked
                              ? scheme.onSurfaceVariant
                              : AppPalette.navy,
                          fontWeight: current
                              ? FontWeight.w700
                              : FontWeight.w600,
                        ),
                      ),
                    ),
                    if (done && step.summary != null)
                      Text(
                        step.summary!,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: AppSemanticColors.textSecondary,
                        ),
                      ),
                    if (step.state == QStepState.locked &&
                        step.lockReason != null)
                      Text(
                        step.lockReason!,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: AppSemanticColors.textSecondary,
                        ),
                      ),
                    if (current && step.child != null) ...<Widget>[
                      const SizedBox(height: AppSpacing.xs),
                      step.child!,
                    ],
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
