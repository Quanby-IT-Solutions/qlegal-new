import 'package:flutter/material.dart';
import 'package:mobile/core/a11y/motion_policy.dart';
import 'package:mobile/core/theme/app_tokens.dart';

class AppButton extends StatelessWidget {
  final VoidCallback? onPressed;
  final Widget child;
  final bool isSecondary;
  final bool isLoading;

  const AppButton({
    super.key,
    required this.onPressed,
    required this.child,
    this.isSecondary = false,
    this.isLoading = false,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    final color = isSecondary
        ? theme.colorScheme.surfaceContainerHigh
        : theme.colorScheme.primary;
    final onColor = isSecondary
        ? theme.colorScheme.onSurface
        : theme.colorScheme.onPrimary;

    return Semantics(
      button: true,
      enabled: onPressed != null && !isLoading,
      child: AnimatedContainer(
        duration: MotionPolicy.durationFor(context, AppMotion.fast),
        curve: MotionPolicy.curveFor(context, AppMotion.enter),
        height: 56,
        decoration: BoxDecoration(borderRadius: AppRadius.smAll),
        child: FilledButton(
          onPressed: isLoading ? null : onPressed,
          style: FilledButton.styleFrom(
            backgroundColor: color,
            foregroundColor: onColor,
            disabledBackgroundColor: color.withValues(alpha: 0.5),
            disabledForegroundColor: onColor.withValues(alpha: 0.5),
            shape: RoundedRectangleBorder(borderRadius: AppRadius.smAll),
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.xl),
            elevation: 0,
          ),
          child: isLoading
              ? SizedBox(
                  height: 24,
                  width: 24,
                  child: CircularProgressIndicator(
                    strokeWidth: 2,
                    color: onColor,
                  ),
                )
              : DefaultTextStyle(
                  style: theme.textTheme.bodyLarge!.copyWith(
                    color: onColor,
                    fontWeight: FontWeight.w600,
                  ),
                  child: child,
                ),
        ),
      ),
    );
  }
}

class AppTextButton extends StatelessWidget {
  final VoidCallback? onPressed;
  final Widget child;

  const AppTextButton({
    super.key,
    required this.onPressed,
    required this.child,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return TextButton(
      onPressed: onPressed,
      style: TextButton.styleFrom(
        foregroundColor: theme.colorScheme.primary,
        minimumSize: const Size(48, 48), // Accessibility minimum
        shape: RoundedRectangleBorder(borderRadius: AppRadius.smAll),
        textStyle: theme.textTheme.bodyLarge?.copyWith(
          fontWeight: FontWeight.w600,
        ),
      ),
      child: child,
    );
  }
}
