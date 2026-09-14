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
            const Positioned.fill(child: _OfficeBackdrop()),
            Center(child: _ParticipantPortrait(theme: theme, size: 152)),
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
      child: ClipRRect(
        borderRadius: BorderRadius.circular(AppRadius.md),
        child: ColoredBox(
          color: theme.colorScheme.surfaceContainerHighest,
          child: Stack(
            fit: StackFit.expand,
            children: <Widget>[
              Center(child: _ParticipantPortrait(theme: theme, size: 64)),
              Align(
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
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _OfficeBackdrop extends StatelessWidget {
  const _OfficeBackdrop();

  @override
  Widget build(BuildContext context) {
    final Color line = Theme.of(context).colorScheme.outlineVariant;
    return Padding(
      padding: const EdgeInsets.all(AppSpacing.lg),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: <Widget>[
          _OfficePanel(line: line),
          _OfficePanel(line: line),
        ],
      ),
    );
  }
}

class _OfficePanel extends StatelessWidget {
  const _OfficePanel({required this.line});

  final Color line;

  @override
  Widget build(BuildContext context) => Container(
    width: AppSizing.iconLg * 2,
    decoration: BoxDecoration(
      border: Border.all(color: line),
      borderRadius: BorderRadius.circular(AppRadius.sm),
    ),
    child: Column(
      mainAxisAlignment: MainAxisAlignment.spaceEvenly,
      children: <Widget>[
        Divider(color: line),
        Divider(color: line),
        Divider(color: line),
      ],
    ),
  );
}

class _ParticipantPortrait extends StatelessWidget {
  const _ParticipantPortrait({required this.theme, required this.size});

  final ThemeData theme;
  final double size;

  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    decoration: BoxDecoration(
      shape: BoxShape.circle,
      color: theme.colorScheme.surfaceContainerLowest,
      border: Border.all(color: theme.colorScheme.outlineVariant),
    ),
    child: Icon(
      Icons.person,
      size: size * 0.72,
      color: theme.colorScheme.primary,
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
      child: Row(
        children: <Widget>[
          Expanded(
            child: Column(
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
          ),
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
    ),
  );
}
