import 'package:flutter/material.dart';
import 'package:mobile/core/theme/app_tokens.dart';

class TaskTile extends StatelessWidget {
  final Key tileKey;
  final String title;
  final bool isCompleted;
  final ValueChanged<bool?> onToggle;
  final VoidCallback onDismissed;
  final Future<bool?> Function() confirmDismiss;

  const TaskTile({
    super.key,
    required this.tileKey,
    required this.title,
    required this.isCompleted,
    required this.onToggle,
    required this.onDismissed,
    required this.confirmDismiss,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Dismissible(
      key: tileKey,
      direction: DismissDirection.endToStart,
      background: Container(
        alignment: Alignment.centerRight,
        padding: const EdgeInsets.only(right: AppSpacing.xl),
        color: theme.colorScheme.primary,
        child: Icon(Icons.delete_outline, color: theme.colorScheme.onPrimary),
      ),
      confirmDismiss: (_) => confirmDismiss(),
      onDismissed: (_) => onDismissed(),
      child: AnimatedOpacity(
        opacity: isCompleted ? 0.4 : 1.0,
        duration: AppMotion.fast,
        curve: AppMotion.enter,
        child: AnimatedSlide(
          offset: isCompleted ? const Offset(0.01, 0) : Offset.zero,
          duration: AppMotion.fast,
          curve: AppMotion.enter,
          child: ListTile(
            contentPadding: const EdgeInsets.symmetric(
              horizontal: AppSpacing.xl,
              vertical: AppSpacing.xs,
            ),
            leading: Checkbox(
              value: isCompleted,
              onChanged: onToggle,
              activeColor: theme.colorScheme.primary,
              shape: RoundedRectangleBorder(borderRadius: AppRadius.smAll),
            ),
            title: AnimatedDefaultTextStyle(
              duration: AppMotion.fast,
              style: theme.textTheme.bodyLarge!.copyWith(
                decoration: isCompleted ? TextDecoration.lineThrough : null,
                color: isCompleted
                    ? theme.colorScheme.onSurface.withValues(alpha: 0.38)
                    : theme.colorScheme.onSurface.withValues(alpha: 0.9),
                fontWeight: isCompleted ? FontWeight.w400 : FontWeight.w500,
                height: 1.47,
              ),
              child: Text(title),
            ),
          ),
        ),
      ),
    );
  }
}
