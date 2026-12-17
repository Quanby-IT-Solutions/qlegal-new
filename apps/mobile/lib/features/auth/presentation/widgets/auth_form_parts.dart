import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';

import 'package:mobile/features/auth/presentation/widgets/auth_hero.dart';

/// The shared frame of Login and Sign up: the deep blue [hero] on top and a white sheet
/// with a 32 px radius that overlaps it. The whole page scrolls, so the keyboard never
/// hides a field.
class AuthScaffold extends StatelessWidget {
  const AuthScaffold({
    super.key,
    required this.hero,
    required this.sheet,
    this.fitViewport = false,
  });

  final Widget hero;
  final Widget sheet;

  /// Login: at rest the page is exactly the viewport tall and the hero takes whatever
  /// height the sheet leaves, so nothing scrolls. It scrolls only when the content
  /// cannot fit (keyboard up, large text, a tiny screen).
  final bool fitViewport;

  @override
  Widget build(BuildContext context) {
    final Widget sheetOverlap = _SheetOverlap(
      overlap: AuthPalette.sheetRadius,
      child: DecoratedBox(
        key: const Key('auth-sheet'),
        decoration: const BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.vertical(
            top: Radius.circular(AuthPalette.sheetRadius),
          ),
        ),
        child: SafeArea(
          top: false,
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 560),
              child: Padding(
                padding: const EdgeInsets.fromLTRB(24, 24, 24, 8),
                child: sheet,
              ),
            ),
          ),
        ),
      ),
    );
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        backgroundColor: Colors.white,
        body: fitViewport
            ? LayoutBuilder(
                builder: (BuildContext context, BoxConstraints viewport) =>
                    SingleChildScrollView(
                      keyboardDismissBehavior:
                          ScrollViewKeyboardDismissBehavior.onDrag,
                      child: ConstrainedBox(
                        constraints: BoxConstraints(
                          minHeight: viewport.maxHeight,
                        ),
                        child: _FitViewportColumn(
                          children: <Widget>[hero, sheetOverlap],
                        ),
                      ),
                    ),
              )
            : SingleChildScrollView(
                keyboardDismissBehavior:
                    ScrollViewKeyboardDismissBehavior.onDrag,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: <Widget>[hero, sheetOverlap],
                ),
              ),
      ),
    );
  }
}

/// Login's hero and sheet stacked so that, when they are shorter than the viewport
/// (passed down as the minimum height), the hero grows to take the spare height and
/// the page is exactly the viewport tall. When they are taller, the hero keeps its
/// natural height and the page scrolls. Uses no intrinsic sizes, unlike
/// [IntrinsicHeight], so the hero may use a [LayoutBuilder].
class _FitViewportColumn extends MultiChildRenderObjectWidget {
  const _FitViewportColumn({required super.children});

  @override
  RenderObject createRenderObject(BuildContext context) =>
      _RenderFitViewportColumn();
}

class _FitViewportParentData extends ContainerBoxParentData<RenderBox> {}

class _RenderFitViewportColumn extends RenderBox
    with
        ContainerRenderObjectMixin<RenderBox, _FitViewportParentData>,
        RenderBoxContainerDefaultsMixin<RenderBox, _FitViewportParentData> {
  @override
  void setupParentData(RenderBox child) {
    if (child.parentData is! _FitViewportParentData) {
      child.parentData = _FitViewportParentData();
    }
  }

  @override
  void performLayout() {
    final RenderBox hero = firstChild!;
    final RenderBox sheet =
        (hero.parentData! as _FitViewportParentData).nextSibling!;
    final double width = constraints.maxWidth;
    final BoxConstraints across = BoxConstraints.tightFor(width: width);
    sheet.layout(across, parentUsesSize: true);
    // Bounded height, because the hero measures itself with a LayoutBuilder.
    hero.layout(
      BoxConstraints(
        minWidth: width,
        maxWidth: width,
        maxHeight: constraints.hasBoundedHeight
            ? constraints.maxHeight
            : constraints.minHeight,
      ),
      parentUsesSize: true,
    );
    final double spare =
        constraints.minHeight - hero.size.height - sheet.size.height;
    if (spare > 0) {
      hero.layout(
        BoxConstraints.tightFor(width: width, height: hero.size.height + spare),
        parentUsesSize: true,
      );
    }
    (sheet.parentData! as _FitViewportParentData).offset = Offset(
      0,
      hero.size.height,
    );
    size = constraints.constrain(
      Size(width, hero.size.height + sheet.size.height),
    );
  }

  @override
  void paint(PaintingContext context, Offset offset) =>
      defaultPaint(context, offset);

  @override
  bool hitTestChildren(BoxHitTestResult result, {required Offset position}) =>
      defaultHitTestChildren(result, position: position);
}

/// Pulls the sheet up over the hero's bottom edge by [overlap] and, unlike
/// [Transform.translate], also takes that overlap off the laid-out height, so the
/// page is not [overlap] taller than what is drawn.
class _SheetOverlap extends SingleChildRenderObjectWidget {
  const _SheetOverlap({required this.overlap, super.child});

  final double overlap;

  @override
  RenderObject createRenderObject(BuildContext context) =>
      _RenderSheetOverlap(overlap);

  @override
  void updateRenderObject(
    BuildContext context,
    covariant _RenderSheetOverlap renderObject,
  ) {
    renderObject.overlap = overlap;
  }
}

class _RenderSheetOverlap extends RenderShiftedBox {
  _RenderSheetOverlap(this._overlap) : super(null);

  double _overlap;

  set overlap(double value) {
    if (value == _overlap) return;
    _overlap = value;
    markNeedsLayout();
  }

  @override
  double computeMinIntrinsicHeight(double width) =>
      math.max(0, super.computeMinIntrinsicHeight(width) - _overlap);

  @override
  double computeMaxIntrinsicHeight(double width) =>
      math.max(0, super.computeMaxIntrinsicHeight(width) - _overlap);

  @override
  Size computeDryLayout(BoxConstraints constraints) {
    final Size childSize = child?.getDryLayout(constraints) ?? Size.zero;
    return constraints.constrain(
      Size(childSize.width, math.max(0, childSize.height - _overlap)),
    );
  }

  @override
  void performLayout() {
    final RenderBox? child = this.child;
    if (child == null) {
      size = constraints.smallest;
      return;
    }
    child.layout(constraints, parentUsesSize: true);
    size = constraints.constrain(
      Size(child.size.width, math.max(0, child.size.height - _overlap)),
    );
    (child.parentData! as BoxParentData).offset = Offset(0, -_overlap);
  }
}

/// Shakes its child once, sideways, each time [trigger] changes to a new non-zero value.
class AuthShake extends StatefulWidget {
  const AuthShake({super.key, required this.trigger, required this.child});

  final int trigger;
  final Widget child;

  @override
  State<AuthShake> createState() => AuthShakeState();
}

class AuthShakeState extends State<AuthShake>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 420),
  );

  /// Whether a shake is running. Exposed for tests.
  bool get isShaking => _controller.isAnimating;

  @override
  void didUpdateWidget(covariant AuthShake oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.trigger != oldWidget.trigger && widget.trigger != 0) {
      _controller.forward(from: 0);
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _controller,
      child: widget.child,
      builder: (BuildContext context, Widget? child) {
        final double t = _controller.value;
        final double dx = _controller.isAnimating
            ? math.sin(t * math.pi * 6) * 8 * (1 - t)
            : 0;
        return Transform.translate(offset: Offset(dx, 0), child: child);
      },
    );
  }
}

/// The red helper line under a field: an alert-circle icon and the message. The space
/// for it (about 20 px) is always reserved, so a message appearing moves nothing.
class AuthFieldHelper extends StatelessWidget {
  const AuthFieldHelper({
    super.key,
    required this.message,
    this.reserveSpace = true,
  });

  final String? message;

  /// Keep the 20 px line even with no message (sign-up); Login draws it only on error.
  final bool reserveSpace;

  @override
  Widget build(BuildContext context) {
    final String? text = message;
    return ConstrainedBox(
      constraints: BoxConstraints(minHeight: reserveSpace ? 20 : 0),
      child: text == null
          ? const SizedBox.shrink()
          : Padding(
              padding: const EdgeInsetsDirectional.only(start: 16, top: 4),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  const Padding(
                    padding: EdgeInsets.only(top: 1),
                    child: Icon(
                      Icons.error_outline,
                      size: 14,
                      color: AuthPalette.error,
                    ),
                  ),
                  const SizedBox(width: 4),
                  Expanded(
                    child: Text(
                      text,
                      style: Theme.of(
                        context,
                      ).textTheme.bodySmall?.copyWith(color: AuthPalette.error),
                    ),
                  ),
                ],
              ),
            ),
    );
  }
}

/// A pill-shaped field on a light grey fill with no border; a red border, a shake and
/// a helper line when it is in error.
class AuthPillField extends StatelessWidget {
  const AuthPillField({
    super.key,
    required this.controller,
    required this.hint,
    required this.semanticsIdentifier,
    this.focusNode,
    this.icon,
    this.error,
    this.shakeTrigger = 0,
    this.obscureText = false,
    this.onToggleObscure,
    this.showTooltip,
    this.hideTooltip,
    this.keyboardType,
    this.textInputAction,
    this.autofillHints,
    this.textCapitalization = TextCapitalization.none,
    this.onChanged,
    this.onSubmitted,
    this.reserveHelperSpace = true,
  });

  /// See [AuthFieldHelper.reserveSpace].
  final bool reserveHelperSpace;
  final TextEditingController controller;
  final FocusNode? focusNode;
  final String hint;
  final String semanticsIdentifier;
  final IconData? icon;
  final String? error;
  final int shakeTrigger;
  final bool obscureText;

  /// Draws the eye toggle when set.
  final VoidCallback? onToggleObscure;
  final String? showTooltip;
  final String? hideTooltip;
  final TextInputType? keyboardType;
  final TextInputAction? textInputAction;
  final Iterable<String>? autofillHints;
  final TextCapitalization textCapitalization;
  final ValueChanged<String>? onChanged;
  final ValueChanged<String>? onSubmitted;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final bool inError = error != null;
    final Widget field = MergeSemantics(
      child: Semantics(
        identifier: semanticsIdentifier,
        label: hint,
        child: TextField(
          controller: controller,
          focusNode: focusNode,
          obscureText: obscureText,
          keyboardType: keyboardType,
          textInputAction: textInputAction,
          autofillHints: autofillHints,
          textCapitalization: textCapitalization,
          onChanged: onChanged,
          onSubmitted: onSubmitted,
          style: theme.textTheme.bodyLarge?.copyWith(color: AuthPalette.ink),
          decoration: InputDecoration(
            hintText: hint,
            hintMaxLines: 1,
            hintStyle: theme.textTheme.bodyLarge?.copyWith(
              color: AuthPalette.muted,
            ),
            filled: false,
            border: InputBorder.none,
            enabledBorder: InputBorder.none,
            focusedBorder: InputBorder.none,
            errorBorder: InputBorder.none,
            focusedErrorBorder: InputBorder.none,
            isDense: true,
            contentPadding: EdgeInsetsDirectional.fromSTEB(
              icon == null ? 18 : 0,
              16,
              onToggleObscure == null ? 18 : 0,
              16,
            ),
            prefixIcon: icon == null
                ? null
                : Icon(icon, color: AuthPalette.muted, size: 20),
            suffixIcon: onToggleObscure == null
                ? null
                : IconButton(
                    tooltip: obscureText ? showTooltip : hideTooltip,
                    onPressed: onToggleObscure,
                    icon: Icon(
                      obscureText
                          ? Icons.visibility_off_outlined
                          : Icons.visibility_outlined,
                      color: AuthPalette.muted,
                      size: 20,
                    ),
                  ),
          ),
        ),
      ),
    );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        AuthShake(
          trigger: shakeTrigger,
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 150),
            decoration: BoxDecoration(
              color: AuthPalette.fieldFill,
              borderRadius: BorderRadius.circular(999),
              border: Border.all(
                color: inError ? AuthPalette.error : Colors.transparent,
                width: 1.5,
              ),
            ),
            child: field,
          ),
        ),
        AuthFieldHelper(message: error, reserveSpace: reserveHelperSpace),
      ],
    );
  }
}

/// The dark blue pill that submits the form.
class AuthPrimaryButton extends StatelessWidget {
  const AuthPrimaryButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.isBusy = false,
    this.busyLabel,
  });

  final String label;
  final VoidCallback onPressed;
  final bool isBusy;
  final String? busyLabel;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      enabled: !isBusy,
      label: isBusy ? busyLabel ?? label : label,
      excludeSemantics: true,
      child: SizedBox(
        height: 54,
        child: FilledButton(
          onPressed: isBusy ? null : onPressed,
          style: FilledButton.styleFrom(
            backgroundColor: AuthPalette.action,
            disabledBackgroundColor: AuthPalette.action.withValues(alpha: 0.7),
            foregroundColor: Colors.white,
            shape: const StadiumBorder(),
            textStyle: Theme.of(
              context,
            ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
          ),
          child: isBusy
              ? const SizedBox.square(
                  dimension: 22,
                  child: CircularProgressIndicator(
                    strokeWidth: 2.4,
                    color: Colors.white,
                  ),
                )
              : Text(label),
        ),
      ),
    );
  }
}

/// "Or continue with" between two hairlines.
class AuthOrDivider extends StatelessWidget {
  const AuthOrDivider({super.key, required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    const Widget rule = Expanded(
      child: Divider(color: Color(0xFFE4E7EC), thickness: 1),
    );
    return Row(
      children: <Widget>[
        rule,
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12),
          child: Text(
            label,
            style: Theme.of(
              context,
            ).textTheme.bodySmall?.copyWith(color: AuthPalette.muted),
          ),
        ),
        rule,
      ],
    );
  }
}

/// The one third-party option: a light grey pill, the Google G and "Continue with
/// Google". Google's neutral button fill (#F2F2F2, no stroke).
class GoogleContinueButton extends StatelessWidget {
  const GoogleContinueButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.isBusy = false,
  });

  final String label;
  final VoidCallback? onPressed;
  final bool isBusy;

  @override
  Widget build(BuildContext context) {
    final bool enabled = onPressed != null && !isBusy;
    return Semantics(
      button: true,
      enabled: enabled,
      label: label,
      excludeSemantics: true,
      child: SizedBox(
        height: 54,
        child: Material(
          color: AuthPalette.googleFill,
          shape: const StadiumBorder(),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: enabled ? onPressed : null,
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: <Widget>[
                if (isBusy)
                  const SizedBox.square(
                    dimension: 20,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                else
                  const SizedBox.square(
                    dimension: 20,
                    child: CustomPaint(painter: GoogleGPainter()),
                  ),
                const SizedBox(width: 12),
                Flexible(
                  child: Text(
                    label,
                    style: Theme.of(context).textTheme.titleSmall?.copyWith(
                      color: const Color(0xFF1F1F1F),
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// The four-colour Google G.
class GoogleGPainter extends CustomPainter {
  const GoogleGPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final double d = math.min(size.width, size.height);
    final double stroke = d * 0.2;
    final Rect ring = Rect.fromCircle(
      center: size.center(Offset.zero),
      radius: (d - stroke) / 2,
    );
    Paint arc(Color c) => Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = stroke
      ..color = c;
    const double deg = math.pi / 180;
    canvas.drawArc(
      ring,
      -40 * deg,
      -100 * deg,
      false,
      arc(const Color(0xFFEA4335)),
    );
    canvas.drawArc(
      ring,
      -140 * deg,
      -90 * deg,
      false,
      arc(const Color(0xFFFBBC05)),
    );
    canvas.drawArc(
      ring,
      130 * deg,
      -90 * deg,
      false,
      arc(const Color(0xFF34A853)),
    );
    canvas.drawArc(
      ring,
      40 * deg,
      -40 * deg,
      false,
      arc(const Color(0xFF4285F4)),
    );
    canvas.drawRect(
      Rect.fromLTWH(
        ring.center.dx,
        ring.center.dy - stroke / 2,
        ring.width / 2 + stroke / 2,
        stroke,
      ),
      Paint()..color = const Color(0xFF4285F4),
    );
  }

  @override
  bool shouldRepaint(covariant GoogleGPainter oldDelegate) => false;
}

/// A rounded checkbox that can turn its outline red and shake, with no helper line.
class AuthCheckbox extends StatelessWidget {
  const AuthCheckbox({
    super.key,
    required this.value,
    required this.onChanged,
    required this.label,
    this.inError = false,
    this.shakeTrigger = 0,
    this.padding = const EdgeInsets.all(14),
    this.expandLabel = false,
  });

  final bool value;
  final ValueChanged<bool> onChanged;
  final Widget label;
  final bool inError;
  final int shakeTrigger;

  /// Around the 20 px box. The default 14 px on every side makes a 48 px tap target;
  /// Login uses less at the sides so Remember me and Forgot password share a row.
  final EdgeInsets padding;

  /// The label takes all the width left beside the box, and the box lines up with the
  /// label's first line (Sign up's Terms line).
  final bool expandLabel;

  @override
  Widget build(BuildContext context) {
    final Color outline = inError
        ? AuthPalette.error
        : value
        ? AuthPalette.action
        : const Color(0xFF98A2B3);
    final Widget box = AuthShake(
      trigger: shakeTrigger,
      child: AnimatedContainer(
        key: const Key('auth-checkbox-box'),
        duration: const Duration(milliseconds: 150),
        width: 20,
        height: 20,
        decoration: BoxDecoration(
          color: value ? AuthPalette.action : Colors.white,
          borderRadius: BorderRadius.circular(5),
          border: Border.all(color: outline, width: inError ? 2 : 1.5),
        ),
        child: value
            ? const Icon(Icons.check, size: 15, color: Colors.white)
            : null,
      ),
    );
    // The whole row toggles, as a label does; the links inside it take their own taps.
    return Semantics(
      checked: value,
      child: InkWell(
        onTap: () => onChanged(!value),
        borderRadius: BorderRadius.circular(8),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: expandLabel
              ? CrossAxisAlignment.start
              : CrossAxisAlignment.center,
          children: <Widget>[
            // 14 + 20 + 14: a 48 px tap target.
            Padding(padding: padding, child: box),
            if (expandLabel)
              Expanded(
                child: Padding(
                  // Centres a one-line label on the 20 px box; a longer label
                  // starts level with the top of the box.
                  padding: const EdgeInsets.only(top: 14),
                  child: label,
                ),
              )
            else
              Flexible(child: label),
            const SizedBox(width: 8),
          ],
        ),
      ),
    );
  }
}

/// "Don't have an account? Sign up": the prompt in grey, the action as a blue link.
class AuthPromptLink extends StatelessWidget {
  const AuthPromptLink({
    super.key,
    required this.prompt,
    required this.action,
    required this.onTap,
  });

  final String prompt;
  final String action;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final TextStyle? style = Theme.of(
      context,
    ).textTheme.bodyMedium?.copyWith(color: AuthPalette.muted);
    return Wrap(
      crossAxisAlignment: WrapCrossAlignment.center,
      children: <Widget>[
        Text(prompt, style: style),
        const SizedBox(width: 4),
        Semantics(
          button: true,
          child: InkWell(
            onTap: onTap,
            child: ConstrainedBox(
              // A 48 px tap target, whatever the text size.
              constraints: const BoxConstraints(minHeight: 48, minWidth: 48),
              child: Align(
                widthFactor: 1,
                child: Text(
                  action,
                  style: style?.copyWith(
                    color: AuthPalette.action,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }
}
