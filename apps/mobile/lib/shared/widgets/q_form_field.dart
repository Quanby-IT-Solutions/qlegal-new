import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';

/// FORM RULE wrapper (spec §1.2): label above the field, required `*` after it, helper or
/// error text below with an icon, on the plain white page. The [child] is the field
/// itself (a `TextField`, a dropdown, a date button); give it [QFormField.decoration] so
/// it draws the outlined 48 dp, radius 12 look with the 2 dp focus ring.
class QFormField extends StatelessWidget {
  const QFormField({
    super.key,
    required this.label,
    required this.child,
    this.required = false,
    this.helper,
    this.error,
  });

  final String label;
  final Widget child;
  final bool required;
  final String? helper;

  /// Replaces [helper]. Drawn in the error colour with an icon, never colour alone.
  final String? error;

  /// The decoration every FORM RULE field uses. The theme's input decoration already
  /// carries the outline, radius and focus ring; this removes the floating label.
  static InputDecoration decoration(
    BuildContext context, {
    String? hint,
    bool hasError = false,
    Widget? suffixIcon,
  }) => InputDecoration(
    hintText: hint,
    suffixIcon: suffixIcon,
    floatingLabelBehavior: FloatingLabelBehavior.never,
    errorText: null,
    enabledBorder: hasError
        ? OutlineInputBorder(
            borderRadius: BorderRadius.circular(AppRadius.field),
            borderSide: const BorderSide(
              color: AppSurfaces.formError,
              width: AppSizing.borderWidthSelected,
            ),
          )
        : null,
  );

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final bool hasError = error != null;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Semantics(
          label: required ? '$label, ${context.l10n.qFormRequired}' : label,
          excludeSemantics: true,
          child: Text.rich(
            TextSpan(
              text: label,
              children: <InlineSpan>[
                if (required)
                  const TextSpan(
                    text: ' *',
                    style: TextStyle(color: AppSurfaces.formError),
                  ),
              ],
            ),
            style: theme.textTheme.labelLarge?.copyWith(
              color: AppPalette.navy,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.xs),
        ConstrainedBox(
          constraints: const BoxConstraints(
            minHeight: AppSizing.minTouchTarget,
          ),
          child: child,
        ),
        if (hasError || helper != null) ...<Widget>[
          const SizedBox(height: AppSpacing.xxs),
          if (hasError)
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                const Icon(
                  Icons.error_outline,
                  size: 16,
                  color: AppSurfaces.formError,
                ),
                const SizedBox(width: AppSpacing.xxs),
                Expanded(
                  child: Text(
                    error!,
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: AppSurfaces.formError,
                    ),
                  ),
                ),
              ],
            )
          else
            Text(
              helper!,
              style: theme.textTheme.bodySmall?.copyWith(
                color: AppSemanticColors.textSecondary,
              ),
            ),
        ],
      ],
    );
  }
}
