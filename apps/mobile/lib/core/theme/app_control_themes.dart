part of 'app_theme.dart';

FilledButtonThemeData _filledButtonTheme(
  ColorScheme scheme,
  TextTheme text,
  QSemanticColors semantic,
) => FilledButtonThemeData(
  style:
      FilledButton.styleFrom(
        // Primary actions are portal blue, as the signed-in web app draws them.
        backgroundColor: scheme.primary,
        foregroundColor: scheme.onPrimary,
        disabledBackgroundColor: semantic.disabledSurface,
        disabledForegroundColor: semantic.disabledForeground,
        minimumSize: const Size(
          AppSizing.minTouchTarget,
          AppSizing.actionHeight,
        ),
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.xl),
        elevation: AppElevation.none,
        textStyle: text.labelLarge,
        shape: const RoundedRectangleBorder(borderRadius: AppRadius.controlAll),
      ).copyWith(
        backgroundColor: WidgetStateProperty.resolveWith<Color?>((
          Set<WidgetState> states,
        ) {
          if (states.contains(WidgetState.disabled)) {
            return semantic.disabledSurface;
          }
          return scheme.primary;
        }),
      ),
);

OutlinedButtonThemeData _outlinedButtonTheme(
  ColorScheme scheme,
  TextTheme text,
  QSemanticColors semantic,
) => OutlinedButtonThemeData(
  style:
      OutlinedButton.styleFrom(
        foregroundColor: scheme.primary,
        disabledForegroundColor: semantic.disabledForeground,
        minimumSize: const Size(
          AppSizing.minTouchTarget,
          AppSizing.actionHeight,
        ),
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.xl),
        textStyle: text.labelLarge,
        shape: const RoundedRectangleBorder(borderRadius: AppRadius.controlAll),
      ).copyWith(
        side: WidgetStateProperty.resolveWith<BorderSide?>((
          Set<WidgetState> states,
        ) {
          if (states.contains(WidgetState.disabled)) {
            return BorderSide(color: semantic.disabledForeground);
          }
          return BorderSide(
            color: semantic.focusRing,
            width: states.contains(WidgetState.focused)
                ? AppSizing.borderWidthSelected
                : AppSizing.borderWidth,
          );
        }),
      ),
);

TextButtonThemeData _textButtonTheme(
  ColorScheme scheme,
  TextTheme text,
  QSemanticColors semantic,
) => TextButtonThemeData(
  style: TextButton.styleFrom(
    foregroundColor: scheme.primary,
    disabledForegroundColor: semantic.disabledForeground,
    minimumSize: const Size(AppSizing.minTouchTarget, AppSizing.minTouchTarget),
    padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
    textStyle: text.labelLarge,
    shape: const RoundedRectangleBorder(borderRadius: AppRadius.controlAll),
  ),
);

InputDecorationTheme _inputDecorationTheme(
  ColorScheme scheme,
  TextTheme text,
  Color inkMuted,
  QSemanticColors semantic,
) => InputDecorationTheme(
  filled: true,
  fillColor: scheme.surfaceContainerLowest,
  // FORM RULE (ENP spec §1.2): outlined, radius 12. 16 dp of vertical padding around a
  // text line already makes a field taller than the 48 dp floor.
  contentPadding: const EdgeInsets.symmetric(
    horizontal: AppSpacing.md,
    vertical: AppSpacing.md,
  ),
  border: OutlineInputBorder(
    borderRadius: AppRadius.fieldAll,
    borderSide: BorderSide(color: semantic.borderStrong),
  ),
  enabledBorder: OutlineInputBorder(
    borderRadius: AppRadius.fieldAll,
    borderSide: BorderSide(color: scheme.outline),
  ),
  focusedBorder: OutlineInputBorder(
    borderRadius: AppRadius.fieldAll,
    borderSide: BorderSide(
      color: semantic.focusRing,
      width: AppSizing.borderWidthSelected,
    ),
  ),
  errorBorder: OutlineInputBorder(
    borderRadius: AppRadius.fieldAll,
    borderSide: BorderSide(
      color: AppSurfaces.formError,
      width: AppSizing.borderWidthSelected,
    ),
  ),
  focusedErrorBorder: OutlineInputBorder(
    borderRadius: AppRadius.fieldAll,
    borderSide: BorderSide(
      color: AppSurfaces.formError,
      width: AppSizing.borderWidthSelected,
    ),
  ),
  disabledBorder: OutlineInputBorder(
    borderRadius: AppRadius.fieldAll,
    borderSide: BorderSide(color: semantic.disabledForeground),
  ),
  labelStyle: text.labelMedium?.copyWith(color: inkMuted),
  floatingLabelStyle: text.labelMedium?.copyWith(color: scheme.primary),
  hintStyle: text.bodyMedium?.copyWith(color: inkMuted),
  helperStyle: text.bodySmall?.copyWith(color: inkMuted),
  errorStyle: text.bodySmall?.copyWith(color: AppSurfaces.formError),
  errorMaxLines: 4,
  helperMaxLines: 4,
  hintMaxLines: 4,
);
