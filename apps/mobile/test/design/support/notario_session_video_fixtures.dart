import 'dart:io';

import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';

class NotaryVideoFixture extends StatelessWidget {
  const NotaryVideoFixture({super.key});

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Semantics(
      key: const Key('notary-video-fixture'),
      label: 'Remote notary video. Atty. Maria Reyes. Connected.',
      image: true,
      excludeSemantics: true,
      child: DecoratedBox(
        decoration: BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: <Color>[
              theme.colorScheme.surfaceContainerHighest,
              theme.colorScheme.secondaryContainer,
            ],
          ),
        ),
        child: Stack(
          children: <Widget>[
            Positioned.fill(
              child: Image.memory(
                File(_notaryPortraitPath).readAsBytesSync(),
                key: const Key('notary-video-image'),
                fit: BoxFit.cover,
                alignment: Alignment.topCenter,
                filterQuality: FilterQuality.medium,
                gaplessPlayback: true,
              ),
            ),
            Positioned(
              left: AppSpacing.md,
              right: AppSpacing.md + AppSizing.iconLg * 3 + AppSpacing.sm,
              bottom: AppSpacing.md,
              child: _NotaryCaption(theme: theme),
            ),
          ],
        ),
      ),
    );
  }
}

class SelfVideoFixture extends StatelessWidget {
  const SelfVideoFixture({super.key});

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Semantics(
      key: const Key('self-video-fixture'),
      label: 'Self-view video preview. You.',
      image: true,
      excludeSemantics: true,
      child: DecoratedBox(
        decoration: BoxDecoration(
          border: Border.all(color: theme.colorScheme.outlineVariant),
          borderRadius: BorderRadius.circular(AppRadius.md),
        ),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(AppRadius.md),
          child: Stack(
            fit: StackFit.expand,
            children: <Widget>[
              Image.memory(
                File(_selfPortraitPath).readAsBytesSync(),
                key: const Key('self-video-image'),
                fit: BoxFit.cover,
                alignment: Alignment.topCenter,
                filterQuality: FilterQuality.medium,
                gaplessPlayback: true,
              ),
              _SelfCaption(theme: theme),
            ],
          ),
        ),
      ),
    );
  }
}

class _SelfCaption extends StatelessWidget {
  const _SelfCaption({required this.theme});

  final ThemeData theme;

  @override
  Widget build(BuildContext context) => Align(
    alignment: Alignment.bottomCenter,
    child: ColoredBox(
      color: theme.colorScheme.inverseSurface,
      child: SizedBox(
        width: double.infinity,
        child: Padding(
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.xs,
            vertical: AppSpacing.xxs,
          ),
          child: Text(
            'You',
            style: theme.textTheme.labelMedium?.copyWith(
              color: theme.colorScheme.onInverseSurface,
            ),
          ),
        ),
      ),
    ),
  );
}

class _NotaryCaption extends StatelessWidget {
  const _NotaryCaption({required this.theme});

  final ThemeData theme;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      color: theme.colorScheme.inverseSurface,
      borderRadius: BorderRadius.circular(AppRadius.md),
    ),
    child: Padding(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.sm,
        vertical: AppSpacing.xs,
      ),
      // A Wrap, not a Row with an Expanded: at 200% the status squeezed the name into a
      // sliver and broke it letter by letter (the 200% sweep, 2026-10-07). The status now
      // moves under the name when both do not fit.
      child: Wrap(
        spacing: AppSpacing.sm,
        runSpacing: AppSpacing.xxs,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: <Widget>[
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              Text(
                'Atty. Maria Reyes',
                style: theme.textTheme.titleSmall?.copyWith(
                  color: theme.colorScheme.onInverseSurface,
                ),
              ),
              Text(
                'Notary video',
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onInverseSurface,
                ),
              ),
            ],
          ),
          Row(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              Icon(
                Icons.circle,
                size: AppSizing.iconSm,
                color: theme.colorScheme.primaryContainer,
              ),
              const SizedBox(width: AppSpacing.xxs),
              Text(
                'Connected',
                style: theme.textTheme.labelMedium?.copyWith(
                  color: theme.colorScheme.onInverseSurface,
                ),
              ),
            ],
          ),
        ],
      ),
    ),
  );
}

const String _notaryPortraitPath =
    'test/design/assets/session/notary-video-sample.webp';
const String _selfPortraitPath =
    'test/design/assets/session/self-video-sample.webp';
