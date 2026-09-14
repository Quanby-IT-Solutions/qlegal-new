import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'package:mobile/core/auth/otp.dart';
import 'package:mobile/core/theme/app_tokens.dart';

/// A one-time code entry drawn as separate boxes (AUTH-2, FR-AU-03).
///
/// **Six boxes on screen, one real text field underneath.** The obvious implementation —
/// six `TextField`s that shuffle focus — is the one that breaks every requirement this
/// ticket has:
///
/// * **Paste.** AC 2 says "paste always works". A six-field version pastes the whole code
///   into box one, which then truncates it to a single character. This is the single most
///   common complaint about segmented code inputs and it is not fixable by handling paste
///   specially — the long-press menu, the keyboard suggestion strip and the iOS "From
///   Messages" affordance all deliver text to a field that is one character wide.
/// * **OS auto-fill.** `AutofillHints.oneTimeCode` fills *a* field. Six fields means the
///   code lands in the first and the other five stay empty.
/// * **Screen readers.** Six fields are six focus stops announcing "edit box, blank",
///   with no way to hear the code back. One field announces the whole value.
/// * **Backspace.** Six fields have to fake reverse focus movement, and every
///   implementation gets an edge case wrong — usually deleting two digits at once.
///
/// So this is a single [TextField], visually hidden but genuinely focused and editable,
/// with the boxes painted from its value. Every platform affordance works because there is
/// nothing unusual for the platform to work with.
class QOtpField extends StatefulWidget {
  const QOtpField({
    super.key,
    required this.controller,
    required this.label,
    this.length = OneTimeCode.length,
    this.onCompleted,
    this.onChanged,
    this.enabled = true,
    this.hasError = false,
    this.autofocus = true,
    this.focusNode,
  });

  final TextEditingController controller;

  /// The accessible name of the whole control — the label a screen reader reads once,
  /// rather than six times.
  final String label;

  final int length;

  /// Called when the last digit is entered. Convenience, never the only route: AC 1 keeps
  /// an explicit Continue button, because auto-submitting on the sixth digit takes the
  /// decision away from a user who is still checking what they typed.
  final ValueChanged<String>? onCompleted;

  final ValueChanged<String>? onChanged;
  final bool enabled;
  final bool hasError;
  final bool autofocus;
  final FocusNode? focusNode;

  /// The preferred size of one box, before the row is fitted to the screen.
  ///
  /// At or above [AppSizing.minTouchTarget] on both axes: tapping any box focuses the
  /// field, so each one is a target in its own right (SF-05).
  static const double boxWidth = 52;
  static const double boxHeight = 64;

  /// The narrowest a box may become when six of them will not fit.
  ///
  /// Six fixed 52 dp boxes need 392 dp with their gaps, which is wider than a 360 dp
  /// handset's content area — the row overflowed at 100%, before text scaling was even
  /// considered. Rather than clip or scroll (a code you have to scroll to see is a code
  /// you cannot check), the boxes shrink to fit and stop at 40: below that a digit at
  /// 200% text scale no longer fits inside its own box.
  static const double minBoxWidth = 40;

  @override
  State<QOtpField> createState() => _QOtpFieldState();
}

class _QOtpFieldState extends State<QOtpField> {
  late final FocusNode _focus = widget.focusNode ?? FocusNode();
  bool _ownsFocus = false;

  @override
  void initState() {
    super.initState();
    _ownsFocus = widget.focusNode == null;
    widget.controller.addListener(_onChanged);
    _focus.addListener(_onFocusChanged);
  }

  @override
  void dispose() {
    widget.controller.removeListener(_onChanged);
    _focus.removeListener(_onFocusChanged);
    if (_ownsFocus) _focus.dispose();
    super.dispose();
  }

  void _onFocusChanged() => setState(() {});

  void _onChanged() {
    setState(() {});
    final String value = widget.controller.text;
    widget.onChanged?.call(value);
    if (value.length == widget.length) widget.onCompleted?.call(value);
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    return LayoutBuilder(
      builder: (BuildContext context, BoxConstraints constraints) {
        // Fit the row to what is actually there. Fixed widths are how a control looks
        // right on the reviewer's phone and overflows on the user's.
        final double gaps = AppSpacing.xs * (widget.length - 1);
        final double available = constraints.maxWidth.isFinite
            ? constraints.maxWidth
            : widget.length * QOtpField.boxWidth + gaps;
        final double box = ((available - gaps) / widget.length).clamp(
          QOtpField.minBoxWidth,
          QOtpField.boxWidth,
        );
        return _field(theme, box, box * widget.length + gaps);
      },
    );
  }

  Widget _field(ThemeData theme, double box, double rowWidth) {
    return Semantics(
      // One control, one name, one value. `textField` rather than six unnamed boxes.
      textField: true,
      label: widget.label,
      value: widget.controller.text,
      child: Stack(
        alignment: Alignment.center,
        children: <Widget>[
          // The boxes are decoration. `ExcludeSemantics` keeps them out of the tree a
          // screen reader walks, so the digits are not read out one node at a time.
          ExcludeSemantics(child: _boxes(theme, box)),

          // The real field. Sized to the boxes rather than hidden off-screen: an
          // off-screen field is one iOS declines to show the "From Messages" suggestion
          // for, and a zero-size one cannot be tapped.
          SizedBox(
            // Exactly the row's width, so every box is over the field and a tap anywhere
            // in the row focuses it.
            width: rowWidth,
            height: QOtpField.boxHeight,
            child: TextField(
              controller: widget.controller,
              focusNode: _focus,
              enabled: widget.enabled,
              autofocus: widget.autofocus,
              keyboardType: TextInputType.number,
              textInputAction: TextInputAction.done,
              // AC 2 — the OS fills it, and this is the hint that lets it.
              autofillHints: const <String>[AutofillHints.oneTimeCode],
              autocorrect: false,
              enableSuggestions: false,
              maxLength: widget.length,
              // Digits only, but **not** a formatter that rejects a paste wholesale: a
              // pasted "123 456" or "Your code is 123456" keeps its digits rather than
              // being dropped, because that is what people actually paste.
              inputFormatters: <TextInputFormatter>[
                FilteringTextInputFormatter.digitsOnly,
                LengthLimitingTextInputFormatter(widget.length),
              ],
              showCursor: false,
              // Invisible, not absent: the text is rendered by the boxes.
              style: const TextStyle(color: Colors.transparent, height: 0.01),
              cursorColor: Colors.transparent,
              // **Not filled, though the theme fills every other field** (`QA-AUTH-2`).
              //
              // `AppTheme` sets `filled: true` with `fillColor: surfaceContainerLowest`,
              // which is white, while the boxes beneath are painted `colorScheme.surface`,
              // which is lavender. Overriding the borders, the padding and the counter but
              // not the fill left this field painting a white slab the width of the row
              // across the top of the boxes — hiding the digits the user had just typed,
              // on the one screen where they are copying six characters out of an email.
              //
              // `filled: false` rather than a matching `fillColor`: the boxes already draw
              // the surface, and a second widget painting the same colour over them is one
              // more thing to keep in step the next time either token moves.
              //
              // Invisible in dark mode, where the two tokens resolve to the same colour,
              // and invisible to the evidence gate, which performs no image comparison.
              decoration: const InputDecoration(
                filled: false,
                counterText: '',
                border: InputBorder.none,
                focusedBorder: InputBorder.none,
                enabledBorder: InputBorder.none,
                contentPadding: EdgeInsets.zero,
              ),
              // The selection toolbar stays, so paste is reachable by long-press.
              enableInteractiveSelection: true,
            ),
          ),
        ],
      ),
    );
  }

  Widget _boxes(ThemeData theme, double box) {
    final String value = widget.controller.text;
    final ColorScheme colors = theme.colorScheme;

    return Row(
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        for (int i = 0; i < widget.length; i++) ...<Widget>[
          if (i > 0) const SizedBox(width: AppSpacing.xs),
          _box(theme, colors, value, i, box),
        ],
      ],
    );
  }

  Widget _box(
    ThemeData theme,
    ColorScheme colors,
    String value,
    int index,
    double width,
  ) {
    final bool filled = index < value.length;
    final bool isNext = index == value.length && _focus.hasFocus;

    final Color border = widget.hasError
        ? colors.error
        : isNext
        ? colors.primary
        : colors.outlineVariant;

    return Container(
      width: width,
      height: QOtpField.boxHeight,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: colors.surface,
        borderRadius: AppRadius.mdAll,
        border: Border.all(
          color: border,
          // The focused box is thicker as well as coloured: DES-27's rule that meaning is
          // never carried by colour alone applies to focus as much as to errors (SF-06).
          width: isNext || widget.hasError ? 2 : 1,
        ),
      ),
      // The digit shrinks rather than the box growing: at 200% text scale a headline
      // digit is wider than any box that still leaves six of them on screen, and a
      // clipped digit is worse than a slightly smaller one.
      child: FittedBox(
        fit: BoxFit.scaleDown,
        child: Text(
          filled ? value[index] : '',
          style: theme.textTheme.headlineSmall?.copyWith(
            fontWeight: FontWeight.w600,
          ),
        ),
      ),
    );
  }
}
