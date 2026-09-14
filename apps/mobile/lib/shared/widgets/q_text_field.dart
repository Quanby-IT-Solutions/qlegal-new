import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';

/// The text input, with the below-field error slot the acceptance criteria name.
///
/// The error slot is *below* the field, not a border tint and not a floating overlay:
/// a colour change alone conveys nothing to a user who cannot distinguish it (SF-07), and
/// an overlay is unreachable to a screen reader that has already moved past the field.
/// The slot pairs an icon with the message so the state survives a greyscale render.
class QTextField extends StatelessWidget {
  const QTextField({
    super.key,
    required this.label,
    required this.controller,
    this.hintText,
    this.helperText,
    this.errorText,
    this.keyboardType,
    this.textInputAction,
    this.inputFormatters,
    this.obscureText = false,
    this.enabled = true,
    this.disabledReason,
    this.autofillHints,
    this.onChanged,
    this.onSubmitted,
    this.onFieldSubmitted,
    this.focusNode,
    this.semanticsIdentifier,
    this.prefixIcon,
    this.suffixIcon,
    this.validator,
    this.maxLines = 1,
    this.textCapitalization = TextCapitalization.none,
    this.autocorrect = true,
  }) : assert(
         label != '',
         'SF-30: every field carries a visible, persistent label. A placeholder is not a label.',
       ),
       assert(
         enabled || disabledReason != null,
         'SF-08: a disabled field must explain why it is unavailable and what to do.',
       );

  /// How the keyboard capitalises. `words` for names, `none` for email and codes.
  ///
  /// Added by ONB-4, whose second criterion names it: a name field that starts lowercase
  /// makes every user fix the first letter themselves, and a code field that capitalises
  /// makes them fix it the other way.
  final TextCapitalization textCapitalization;

  /// Whether the platform may autocorrect.
  ///
  /// **Off for names, and this is not a nicety.** Autocorrect rewrites surnames it does
  /// not recognise, which in practice means every surname that is not English — and the
  /// name entered here goes on a notarial record.
  final bool autocorrect;

  /// The persistent field label, from the LOC-1 catalogue. Never a placeholder standing
  /// in for a label — a placeholder disappears the moment the user types.
  final String label;

  final TextEditingController controller;

  /// Example content. Supplementary to [label], never a replacement for it.
  final String? hintText;

  /// Guidance shown before there is anything to correct — format, limits, why it is
  /// asked for.
  final String? helperText;

  /// The below-field error. Plain language naming what to do (FR-GEN-05 forbids raw
  /// codes reaching the user).
  final String? errorText;

  /// Why the field is unavailable (SF-08).
  final String? disabledReason;

  final TextInputType? keyboardType;
  final TextInputAction? textInputAction;
  final List<TextInputFormatter>? inputFormatters;
  final bool obscureText;
  final bool enabled;
  final Iterable<String>? autofillHints;
  final ValueChanged<String>? onChanged;
  final ValueChanged<String>? onSubmitted;
  final ValueChanged<String>? onFieldSubmitted;
  final FocusNode? focusNode;
  final String? semanticsIdentifier;
  final Widget? prefixIcon;
  final Widget? suffixIcon;
  final FormFieldValidator<String>? validator;

  /// `null` lets the field grow. Never a fixed pixel height (DES-20).
  final int? maxLines;

  bool get _hasError => errorText != null && errorText != '';

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return FormField<String>(
      initialValue: controller.text,
      validator: validator == null
          ? null
          : (String? _) => validator!(controller.text),
      builder: (FormFieldState<String> field) {
        final String? effectiveError = _hasError ? errorText : field.errorText;
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Text(
              label,
              style: theme.textTheme.labelMedium?.copyWith(
                color: theme.colorScheme.onSurface,
              ),
            ),
            const SizedBox(height: AppSpacing.xs),
            Semantics(
              identifier: semanticsIdentifier,
              label: label,
              value: controller.text,
              textField: true,
              obscured: obscureText,
              child: TextField(
                controller: controller,
                focusNode: focusNode,
                enabled: enabled,
                obscureText: obscureText,
                keyboardType: keyboardType,
                textCapitalization: textCapitalization,
                autocorrect: autocorrect,
                textInputAction: textInputAction,
                inputFormatters: inputFormatters,
                autofillHints: autofillHints,
                onChanged: (String value) {
                  field.didChange(value);
                  onChanged?.call(value);
                },
                onSubmitted: onFieldSubmitted ?? onSubmitted,
                maxLines: obscureText ? 1 : maxLines,
                style: theme.textTheme.bodyLarge,
                decoration: InputDecoration(
                  hintText: hintText,
                  prefixIcon: prefixIcon,
                  suffixIcon: suffixIcon,
                  errorText: null,
                  error: effectiveError == null
                      ? null
                      : const SizedBox.shrink(),
                ),
              ),
            ),
            if (effectiveError != null && effectiveError != '')
              _BelowFieldMessage(
                icon: Icons.error_outline,
                message: effectiveError,
                color: theme.colorScheme.error,
                isLiveRegion: true,
              )
            else if (!enabled && disabledReason != null)
              _BelowFieldMessage(
                icon: Icons.lock_outline,
                message: disabledReason!,
                color: context.semanticColors.disabledForeground,
                isLiveRegion: false,
              )
            else if (helperText != null)
              _BelowFieldMessage(
                icon: null,
                message: helperText!,
                color: theme.colorScheme.onSurfaceVariant,
                isLiveRegion: false,
              ),
          ],
        );
      },
    );
  }
}

class _BelowFieldMessage extends StatelessWidget {
  const _BelowFieldMessage({
    required this.icon,
    required this.message,
    required this.color,
    required this.isLiveRegion,
  });

  final IconData? icon;
  final String message;
  final Color color;

  /// An error that appears after submission has to be *announced*, not merely drawn —
  /// otherwise a screen-reader user is told nothing happened (SF-30).
  final bool isLiveRegion;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      liveRegion: isLiveRegion,
      child: Padding(
        padding: const EdgeInsets.only(
          top: AppSpacing.xs,
          left: AppSpacing.xxs,
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            if (icon != null) ...<Widget>[
              Icon(icon, size: AppSizing.iconSm, color: color),
              const SizedBox(width: AppSpacing.xxs),
            ],
            Expanded(
              child: Text(
                message,
                style: Theme.of(
                  context,
                ).textTheme.bodySmall?.copyWith(color: color),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
