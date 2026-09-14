import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';

/// A noninteractive chapter marker for content intentionally below the fold.
class DocumentContinuationCue extends StatelessWidget {
  const DocumentContinuationCue({super.key, required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    final bool reflow =
        MediaQuery.textScalerOf(context).scale(AppSizing.iconSm) >=
        AppSizing.iconLg;
    final List<Widget> content = <Widget>[
      const Icon(Icons.keyboard_arrow_down, size: AppSizing.iconSm),
      const SizedBox(width: AppSpacing.xxs),
      Flexible(
        child: Text(
          label,
          textAlign: TextAlign.center,
          style: Theme.of(context).textTheme.labelMedium,
        ),
      ),
    ];
    return Semantics(
      container: true,
      child: Row(
        key: const Key('document-verification-continuation'),
        mainAxisAlignment: MainAxisAlignment.center,
        children: <Widget>[
          if (!reflow) ...<Widget>[
            const Expanded(child: Divider()),
            const SizedBox(width: AppSpacing.xs),
          ],
          ...content,
          if (!reflow) ...<Widget>[
            const SizedBox(width: AppSpacing.xs),
            const Expanded(child: Divider()),
          ],
        ],
      ),
    );
  }
}
