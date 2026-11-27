import 'package:flutter/material.dart';
import 'package:mobile/core/a11y/motion_policy.dart';
import 'package:mobile/core/theme/app_tokens.dart';

class AppCard extends StatefulWidget {
  final Widget child;
  final EdgeInsetsGeometry padding;
  final VoidCallback? onTap;
  final EdgeInsetsGeometry margin;

  /// What a screen reader announces when the card is tappable.
  ///
  /// Required whenever [onTap] is set (SF-30): a tappable region with no role and no
  /// label is invisible to a screen reader. `QCard` — the FND-1 replacement this template
  /// widget is on its way out in favour of — enforces the same rule.
  final String? semanticLabel;

  const AppCard({
    super.key,
    required this.child,
    this.padding = EdgeInsets.zero,
    this.onTap,
    this.margin = EdgeInsets.zero,
    this.semanticLabel,
  }) : assert(
         onTap == null || semanticLabel != null,
         'SF-30: a tappable card is a control and must carry a label.',
       );

  @override
  State<AppCard> createState() => _AppCardState();
}

class _AppCardState extends State<AppCard> {
  bool _isPressed = false;

  void _handleTapDown(TapDownDetails details) {
    if (widget.onTap != null) setState(() => _isPressed = true);
  }

  void _handleTapUp(TapUpDetails details) {
    if (widget.onTap != null) setState(() => _isPressed = false);
  }

  void _handleTapCancel() {
    if (widget.onTap != null) setState(() => _isPressed = false);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isTappable = widget.onTap != null;

    Widget content = AnimatedContainer(
      // SF-31: honoured through the FND-3 policy rather than read straight from the
      // FND-1 token, so Reduce Motion is a property of the spine.
      duration: MotionPolicy.durationFor(context, AppMotion.fast),
      curve: MotionPolicy.curveFor(context, AppMotion.enter),
      margin: widget.margin,
      decoration: BoxDecoration(
        color: theme.colorScheme.surfaceContainerLow,
        borderRadius: AppRadius.mdAll,
        boxShadow: _isPressed
            ? []
            : AppShadow.card(theme.colorScheme.shadow), // Diffused shadow
      ),
      child: ClipRRect(
        borderRadius: AppRadius.mdAll,
        child: Padding(padding: widget.padding, child: widget.child),
      ),
    );

    if (isTappable) {
      return Semantics(
        button: true,
        label: widget.semanticLabel,
        excludeSemantics: true,
        child: GestureDetector(
          onTapDown: _handleTapDown,
          onTapUp: _handleTapUp,
          onTapCancel: _handleTapCancel,
          onTap: widget.onTap,
          child: content,
        ),
      );
    }

    return content;
  }
}
