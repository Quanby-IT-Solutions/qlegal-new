import 'package:flutter/material.dart';

/// A non-interactive boundary between bundled answers and contact actions.
///
/// The downward indicator makes the second group discoverable without allowing an
/// actionable card to be cropped at the initial viewport edge.
class HelpSupportContinuation extends StatelessWidget {
  const HelpSupportContinuation({super.key, required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Row(
      key: const Key('help-more-support'),
      children: <Widget>[
        Expanded(
          child: Semantics(
            header: true,
            child: Text(label, style: theme.textTheme.titleMedium),
          ),
        ),
        Icon(
          Icons.keyboard_arrow_down,
          color: theme.colorScheme.onSurfaceVariant,
        ),
      ],
    );
  }
}
