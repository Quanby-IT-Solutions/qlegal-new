import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_continuation_cue.dart';

/// Keeps the first settings chapter whole and ends it with a visible scroll cue.
class SettingsViewportChapter extends StatelessWidget {
  const SettingsViewportChapter({
    super.key,
    required this.minHeight,
    required this.children,
    required this.continuationLabel,
    required this.continuationKey,
  });

  final double minHeight;
  final List<Widget> children;
  final String continuationLabel;
  final Key continuationKey;

  @override
  Widget build(BuildContext context) => ConstrainedBox(
    constraints: BoxConstraints(
      minHeight: minHeight.isFinite && minHeight > 0 ? minHeight : 0,
    ),
    child: Column(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: children,
        ),
        Padding(
          padding: const EdgeInsets.symmetric(vertical: AppSpacing.md),
          child: QContinuationCue(
            key: continuationKey,
            label: continuationLabel,
          ),
        ),
      ],
    ),
  );
}
