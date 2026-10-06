import 'package:flutter/material.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';

/// Keep the native WebView at screen size. WebKit owns scrolling, pinch zoom and
/// touch coordinates; transforming a platform view outside WebKit can interfere
/// with the hosted editor's drag/drop gestures.
class SessionPlotterWorkspace extends StatelessWidget {
  const SessionPlotterWorkspace({
    super.key,
    required this.child,
    required this.onFit,
  });
  final Widget child;
  final VoidCallback onFit;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Expanded(child: child),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                l10n.vidPlotPlaceHint,
                style: Theme.of(context).textTheme.bodySmall,
              ),
              Wrap(
                spacing: 8,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  TextButton(onPressed: onFit, child: Text(l10n.vidPlotFit)),
                ],
              ),
            ],
          ),
        ),
      ],
    );
  }
}
