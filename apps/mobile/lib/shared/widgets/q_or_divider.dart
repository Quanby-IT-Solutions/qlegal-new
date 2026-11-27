import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';

/// A hairline either side of a short word, "OR", between two ways of doing the same thing.
///
/// **Silent to a screen reader.** The two choices it separates are each announced in full,
/// so "or" read between them adds a stop and no information.
class QOrDivider extends StatelessWidget {
  const QOrDivider({super.key, required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return ExcludeSemantics(
      child: Row(
        children: <Widget>[
          Expanded(child: Divider(color: theme.colorScheme.outlineVariant)),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm),
            child: Text(label, style: theme.textTheme.bodyMedium),
          ),
          Expanded(child: Divider(color: theme.colorScheme.outlineVariant)),
        ],
      ),
    );
  }
}
