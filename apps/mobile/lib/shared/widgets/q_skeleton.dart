import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';

/// Loading placeholders that mirror the real layout (spec §4: "skeleton of the real
/// layout, not a spinner").
///
/// **Static, not shimmering.** An endlessly animating placeholder is a ticker that never
/// settles, which hangs every `pumpAndSettle` that waits on a loading screen.
class QSkeletonBlock extends StatelessWidget {
  const QSkeletonBlock({
    super.key,
    this.width,
    this.height = 14,
    this.radius = 8,
  });

  final double? width;
  final double height;
  final double radius;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      color: Theme.of(context).colorScheme.surfaceContainerLow,
      borderRadius: BorderRadius.circular(radius),
    ),
    child: SizedBox(width: width, height: height),
  );
}

/// [count] skeleton list rows (tile + two text lines) in a grey group.
class QSkeletonRows extends StatelessWidget {
  const QSkeletonRows({super.key, this.count = 3});

  final int count;

  @override
  Widget build(BuildContext context) => Semantics(
    container: true,
    label: MaterialLocalizations.of(context).refreshIndicatorSemanticLabel,
    child: ExcludeSemantics(
      child: Column(
        key: const Key('q-skeleton-rows'),
        children: <Widget>[
          for (int i = 0; i < count; i++)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.xs),
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: Theme.of(context).colorScheme.surfaceContainer,
                  borderRadius: AppRadius.cardAll,
                ),
                child: const Padding(
                  padding: EdgeInsets.all(AppSpacing.sm),
                  child: Row(
                    children: <Widget>[
                      QSkeletonBlock(width: 36, height: 36, radius: 12),
                      SizedBox(width: AppSpacing.sm),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            QSkeletonBlock(height: 14),
                            SizedBox(height: AppSpacing.xs),
                            QSkeletonBlock(width: 120, height: 10),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    ),
  );
}

/// A skeleton of a 2x2 KPI card.
class QSkeletonKpi extends StatelessWidget {
  const QSkeletonKpi({super.key, this.cells = 4});

  final int cells;

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: DecoratedBox(
      key: const Key('q-skeleton-kpi'),
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.surfaceContainer,
        borderRadius: AppRadius.cardAll,
      ),
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Wrap(
          spacing: AppSpacing.md,
          runSpacing: AppSpacing.md,
          children: <Widget>[
            for (int i = 0; i < cells; i++)
              const SizedBox(
                width: 120,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    QSkeletonBlock(width: 56, height: 22),
                    SizedBox(height: AppSpacing.xxs),
                    QSkeletonBlock(width: 80, height: 10),
                  ],
                ),
              ),
          ],
        ),
      ),
    ),
  );
}
