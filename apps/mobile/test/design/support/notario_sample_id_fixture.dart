import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';

class SampleCapturedIdFixture extends StatelessWidget {
  const SampleCapturedIdFixture({super.key});

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Center(
      child: Semantics(
        key: const Key('sample-captured-id-preview'),
        label: 'Sample captured government ID preview.',
        image: true,
        excludeSemantics: true,
        child: AspectRatio(
          aspectRatio: 1.58,
          child: DecoratedBox(
            decoration: BoxDecoration(
              color: theme.colorScheme.surfaceContainerLowest,
              border: Border.all(color: theme.colorScheme.outlineVariant),
              borderRadius: BorderRadius.circular(AppRadius.md),
            ),
            child: Padding(
              padding: const EdgeInsets.all(AppSpacing.xs),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: <Widget>[
                  Row(
                    children: <Widget>[
                      Icon(
                        Icons.account_balance,
                        color: theme.colorScheme.primary,
                        size: AppSizing.iconSm,
                      ),
                      const SizedBox(width: AppSpacing.xxs),
                      Expanded(
                        child: Text(
                          'REPUBLIC OF THE PHILIPPINES',
                          style: theme.textTheme.labelSmall?.copyWith(
                            color: theme.colorScheme.primary,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Text(
                    'SAMPLE GOVERNMENT ID',
                    style: theme.textTheme.labelMedium?.copyWith(
                      color: theme.colorScheme.secondary,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const Spacer(),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: <Widget>[
                      _Portrait(theme: theme),
                      const SizedBox(width: AppSpacing.sm),
                      Expanded(
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            Text('Name', style: theme.textTheme.labelSmall),
                            Text(
                              'MARIA SANTOS',
                              style: theme.textTheme.titleSmall,
                            ),
                            const SizedBox(height: AppSpacing.xxs),
                            Text(
                              'ID No. •••• 4821',
                              style: theme.textTheme.bodySmall,
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _Portrait extends StatelessWidget {
  const _Portrait({required this.theme});

  final ThemeData theme;

  @override
  Widget build(BuildContext context) => Container(
    width: AppSizing.actionHeight,
    height: AppSizing.actionHeight,
    decoration: BoxDecoration(
      color: theme.colorScheme.secondaryContainer,
      borderRadius: BorderRadius.circular(AppRadius.sm),
    ),
    child: Icon(
      Icons.person,
      color: theme.colorScheme.onSecondaryContainer,
      size: AppSizing.iconLg,
    ),
  );
}
