import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';

/// Centers a compact decision surface while preserving natural scroll reflow.
///
/// The minimum height uses the available viewport, not a fixed screen height. When the
/// composition grows beyond that space, the scroll view simply takes its natural extent.
class QCenteredScrollComposition extends StatelessWidget {
  const QCenteredScrollComposition({
    super.key,
    required this.child,
    this.padding = AppLayout.pagePadding,
  });

  final Widget child;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (BuildContext context, BoxConstraints constraints) {
      final double availableHeight = constraints.hasBoundedHeight
          ? (constraints.maxHeight - padding.vertical).clamp(0, double.infinity)
          : 0;
      return SingleChildScrollView(
        key: const Key('q-centered-composition-scroll'),
        physics: const AlwaysScrollableScrollPhysics(),
        padding: padding,
        child: ConstrainedBox(
          constraints: BoxConstraints(minHeight: availableHeight),
          child: Center(child: child),
        ),
      );
    },
  );
}
