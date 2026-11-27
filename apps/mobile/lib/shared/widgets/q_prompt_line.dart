import 'package:flutter/material.dart';

import 'package:mobile/shared/widgets/q_button.dart';

/// A question and its answer on one centred line: "Already have an account? Sign in".
///
/// **The quiet way to offer the other door** (`NPH-OB-1` AC6, `NPH-OB-7`). A second
/// full-width button under the main one makes two actions compete for the same glance;
/// a line of text with a link-styled action leaves one obvious next step.
///
/// A [Wrap], so at large text sizes the action drops to its own line rather than
/// overflowing.
class QPromptLine extends StatelessWidget {
  const QPromptLine({
    super.key,
    required this.prompt,
    required this.actionLabel,
    required this.onPressed,
    this.analyticsAction,
  });

  final String prompt;
  final String actionLabel;
  final VoidCallback onPressed;
  final String? analyticsAction;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Wrap(
      alignment: WrapAlignment.center,
      crossAxisAlignment: WrapCrossAlignment.center,
      children: <Widget>[
        Text(
          prompt,
          style: theme.textTheme.bodyLarge?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
        QButton.tertiary(
          label: actionLabel,
          onPressed: onPressed,
          analyticsAction: analyticsAction,
        ),
      ],
    );
  }
}
