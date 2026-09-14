import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';

/// A persistent, screen-reader-announced explanation for a refused sign-in.
class LoginProblem extends StatelessWidget {
  const LoginProblem({super.key, required this.title, required this.body});

  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final ColorScheme colors = theme.colorScheme;
    return Semantics(
      liveRegion: true,
      container: true,
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.all(AppSpacing.md),
        decoration: BoxDecoration(
          color: colors.errorContainer,
          borderRadius: AppRadius.mdAll,
          border: Border.all(color: colors.error, width: AppSizing.borderWidth),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Text(title, style: theme.textTheme.titleSmall),
            const SizedBox(height: AppSpacing.xxs),
            Text(body, style: theme.textTheme.bodySmall),
          ],
        ),
      ),
    );
  }
}
