import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';

class DocumentPagePreviewFixture extends StatelessWidget {
  const DocumentPagePreviewFixture({super.key});

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Semantics(
      key: const Key('review-document-preview'),
      label: 'Document preview. Affidavit of Loss, page 1 of 4.',
      image: true,
      // Stands for a rendered page image, which does not grow with the OS text size; the
      // fixed box held text that did, and overflowed at 200% (the 200% sweep, 2026-10-07).
      child: SizedBox(
        height: AppSizing.signaturePadMinHeight + AppSizing.actionHeight,
        child: MediaQuery.withNoTextScaling(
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
      ),
    );
  }
}
