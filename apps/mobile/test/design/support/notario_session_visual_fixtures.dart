import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

class NotaryVideoFixture extends StatelessWidget {
  const NotaryVideoFixture({super.key});

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Semantics(
      key: const Key('notary-video-fixture'),
      label: 'Notary video. Atty. Maria Reyes is on camera.',
      image: true,
      excludeSemantics: true,
      child: DecoratedBox(
        decoration: BoxDecoration(color: theme.colorScheme.secondary),
        child: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              DecoratedBox(
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: theme.colorScheme.surface,
                ),
                child: Padding(
                  padding: const EdgeInsets.all(AppSpacing.md),
                  child: QIcon(
                    QIcons.notary,
                    size: AppSizing.illustrationSm,
                    color: theme.colorScheme.primary,
                  ),
                ),
              ),
              const SizedBox(height: AppSpacing.md),
              Text(
                'Atty. Maria Reyes',
                style: theme.textTheme.titleLarge?.copyWith(
                  color: theme.colorScheme.onSecondary,
                ),
              ),
              const SizedBox(height: AppSpacing.xs),
              Row(
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  QIcon(
                    QIcons.videoSession,
                    size: AppSizing.iconSm,
                    color: theme.colorScheme.onSecondary,
                  ),
                  const SizedBox(width: AppSpacing.xxs),
                  Text(
                    'Camera on',
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: theme.colorScheme.onSecondary,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class DocumentPagePreviewFixture extends StatelessWidget {
  const DocumentPagePreviewFixture({super.key});

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Semantics(
      key: const Key('review-document-preview'),
      label: 'Document preview. Affidavit of Loss, page 1 of 4.',
      image: true,
      child: SizedBox(
        height: AppSizing.signaturePadMinHeight + AppSizing.actionHeight,
        child: ColoredBox(
          color: theme.colorScheme.surfaceContainerLowest,
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                Text(
                  'AFFIDAVIT OF LOSS',
                  textAlign: TextAlign.center,
                  style: theme.textTheme.titleSmall,
                ),
                const Divider(height: AppSpacing.md),
                Text(
                  'I, Maria Santos, state that the original document was lost '
                  'despite a diligent search.',
                  style: theme.textTheme.bodySmall,
                ),
                const SizedBox(height: AppSpacing.xs),
                Text(
                  'I make this statement truthfully for all legal purposes.',
                  style: theme.textTheme.bodySmall,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
