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
    this.leadingIcon,
    this.suffixIcon,
    this.validator,
    this.maxLines = 1,
    this.minLines,
    this.trailing,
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

  /// The tinted tile the approved references set at the head of a field.
  ///
  /// **Supplying it changes the field's shape, not just its ornament.** The references
  /// draw these fields as a single bordered card — tile, then the label with the input
  /// directly beneath it — rather than as a label above a box. Both are the same field
  /// with the same persistent label (SF-30); passing the tile is how a screen opts into
  /// the boxed one, so forms that were built to the older shape keep it until they are
  /// moved deliberately.
  final Widget? leadingIcon;

  final Widget? suffixIcon;
  final FormFieldValidator<String>? validator;

  /// `null` lets the field grow. Never a fixed pixel height (DES-20).
  final int? maxLines;

  /// The height the field starts at, in lines. With [maxLines] above it the field grows
  /// as the text does, up to [maxLines], then scrolls. `null` keeps Flutter's default:
  /// a field [maxLines] tall from the start.
  final int? minLines;

  /// A control that sits at the end of the input, under the label, bottom-aligned as the
  /// field grows: a chat's Send (MQA-7). The label keeps the full width above both, so
  /// at large text it does not wrap into the narrow column the input is left with.
  /// Only the plain shape takes one; the boxed shape ([leadingIcon]) ignores it.
  final Widget? trailing;

  Widget _withTrailing(Widget input) => trailing == null
      ? input
      : Row(
          crossAxisAlignment: CrossAxisAlignment.end,
          children: <Widget>[
            Expanded(child: input),
            const SizedBox(width: AppSpacing.sm),
            trailing!,
          ],
        );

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
            if (leadingIcon != null)
              _BoxedField(
                parent: this,
                field: field,
                hasError: effectiveError != null,
              )
            else ...<Widget>[
              // Read once, by the field below (MQA-11): here the label is visual.
              ExcludeSemantics(
                child: Text(
                  label,
                  style: theme.textTheme.labelMedium?.copyWith(
                    color: theme.colorScheme.onSurface,
                  ),
                ),
              ),
              const SizedBox(height: AppSpacing.xs),
              _withTrailing(
                _FieldSemantics(
                  identifier: semanticsIdentifier,
                  label: label,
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
                    minLines: obscureText ? null : minLines,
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
              ),
            ],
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

/// The field as the approved references draw it: one bordered card holding a tinted tile,
/// the label, and the input directly beneath the label.
///
/// **The same field, differently shaped.** The label is still live text and still visible
/// once there is content in the box, which is the whole of SF-30 — what changes is that it
/// sits inside the border rather than above it, so the tile, the name of the field and the
/// thing you type read as one object. The border is the state channel, and it is never the
/// only one: an error still prints its sentence and its icon below the box.
class _BoxedField extends StatefulWidget {
  const _BoxedField({
    required this.parent,
    required this.field,
    required this.hasError,
  });

  final QTextField parent;
  final FormFieldState<String> field;
  final bool hasError;

  @override
  State<_BoxedField> createState() => _BoxedFieldState();
}

class _BoxedFieldState extends State<_BoxedField> {
  bool _focused = false;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final QTextField parent = widget.parent;
    final bool largeText = MediaQuery.textScalerOf(context).scale(1) >= 1.5;

    final Color border = switch ((widget.hasError, _focused)) {
      (true, _) => theme.colorScheme.error,
      (_, true) => theme.colorScheme.primary,
      _ => theme.colorScheme.outlineVariant,
    };

    return Focus(
      // Not a stop on the way to the input — it only watches, so tab order is unchanged.
      canRequestFocus: false,
      skipTraversal: true,
      onFocusChange: (bool focused) => setState(() => _focused = focused),
      child: Container(
        padding: const EdgeInsets.all(AppSpacing.xs),
        decoration: BoxDecoration(
          color: parent.enabled
              ? theme.colorScheme.surface
              : theme.colorScheme.surfaceContainerHighest,
          borderRadius: AppRadius.cardAll,
          border: Border.all(
            color: border,
            width: widget.hasError || _focused
                ? AppSizing.borderWidthSelected
                : AppSizing.borderWidth,
          ),
        ),
        child: Row(
          children: <Widget>[
            // From 1.5x the tile is dropped (MQA-13 E): at 200% on a 375-point phone it
            // took a third of the field and left about nine characters of a typed email
            // in view. The label and input then take the full width, like the plain
            // fields on sign-up. Below 1.5x it scales with the label beside it, so it
            // does not shrink to a stamp next to a two-line field name.
            if (!largeText) ...<Widget>[
              SizedBox.square(
                dimension: MediaQuery.textScalerOf(
                  context,
                ).scale(AppSizing.minTouchTarget),
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    color: theme.colorScheme.primaryContainer,
                    borderRadius: AppRadius.controlAll,
                  ),
                  child: IconTheme.merge(
                    data: IconThemeData(
                      size: AppSizing.iconMd,
                      color: theme.colorScheme.onPrimaryContainer,
                    ),
                    child: Center(child: parent.leadingIcon),
                  ),
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
            ] else
              // The tile's own inset, kept so the label does not touch the border.
              const SizedBox(width: AppSpacing.xs),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  ExcludeSemantics(
                    child: Text(
                      parent.label,
                      style: theme.textTheme.labelMedium?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ),
                  _FieldSemantics(
                    identifier: parent.semanticsIdentifier,
                    label: parent.label,
                    child: TextField(
                      controller: parent.controller,
                      focusNode: parent.focusNode,
                      enabled: parent.enabled,
                      obscureText: parent.obscureText,
                      keyboardType: parent.keyboardType,
                      textCapitalization: parent.textCapitalization,
                      autocorrect: parent.autocorrect,
                      textInputAction: parent.textInputAction,
                      inputFormatters: parent.inputFormatters,
                      autofillHints: parent.autofillHints,
                      onChanged: (String value) {
                        widget.field.didChange(value);
                        parent.onChanged?.call(value);
                      },
                      onSubmitted:
                          parent.onFieldSubmitted ?? parent.onSubmitted,
                      maxLines: parent.obscureText ? 1 : parent.maxLines,
                      minLines: parent.obscureText ? null : parent.minLines,
                      style: theme.textTheme.bodyLarge,
                      // No border of its own — the card *is* the decoration, and a
                      // second one inside it would draw a box within a box. The vertical
                      // padding stays, because it is what gives the input a tap target
                      // rather than a line of text the height of its own glyphs (SF-10).
                      decoration: InputDecoration(
                        hintText: parent.hintText,
                        // The card is the field's surface; the theme's own fill would
                        // paint a second, paler box inside it.
                        filled: false,
                        border: InputBorder.none,
                        enabledBorder: InputBorder.none,
                        focusedBorder: InputBorder.none,
                        disabledBorder: InputBorder.none,
                        isDense: true,
                        constraints: BoxConstraints(
                          minHeight: MediaQuery.textScalerOf(
                            context,
                          ).scale(AppSizing.minTouchTarget),
                        ),
                        contentPadding: EdgeInsets.zero,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            if (parent.suffixIcon != null) parent.suffixIcon!,
          ],
        ),
      ),
    );
  }
}

/// Names the edit box itself (MQA-11, 10/29).
///
/// **One stop, labelled once.** A bare `Semantics(label:, textField: true)` around the
/// field put the label on a node of its own, merged with the visible label so a screen
/// reader heard it twice, and left the edit box (the node that takes the tap) unnamed:
/// TalkBack stopped twice per field. Merged, the label lands on the edit box; its value,
/// obscured flag and actions are the field's own, so they are not repeated here.
class _FieldSemantics extends StatelessWidget {
  const _FieldSemantics({
    required this.identifier,
    required this.label,
    required this.child,
  });

  final String? identifier;
  final String label;
  final Widget child;

  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: Semantics(identifier: identifier, label: label, child: child),
  );
}
