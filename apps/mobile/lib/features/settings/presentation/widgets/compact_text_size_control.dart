import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/text_scale/app_text_scale.dart';
import 'package:mobile/core/text_scale/text_scale_provider.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Compact settings-row presentation for the existing app-wide text-scale controller.
class CompactTextSizeControl extends ConsumerWidget {
  const CompactTextSizeControl({
    super.key,
    required this.title,
    required this.description,
    required this.stepLabel,
    required this.stepSemanticLabel,
  });

  final String title;
  final String description;
  final String Function(AppTextScale scale) stepLabel;
  final String Function(AppTextScale scale, int index, int total)
  stepSemanticLabel;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ThemeData theme = Theme.of(context);
    final AppTextScale selected = ref.watch(textScaleControllerProvider);
    final List<AppTextScale> steps = ref.watch(textScaleStepsProvider);
    final int selectedIndex = steps.indexOf(selected);
    final bool stacked = MediaQuery.textScalerOf(context).scale(1) > 1.3;

    final Widget label = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        Text(title, style: theme.textTheme.titleMedium),
        const SizedBox(height: AppSpacing.xxs),
        Text(
          stepLabel(selected),
          style: theme.textTheme.bodySmall?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
      ],
    );

    // The description is a full sentence and brings its own full stop; adding
    // another made a screen reader say "app.. Normal" (MQA-9).
    final String sentence = description.endsWith('.')
        ? description
        : '$description.';
    return Semantics(
      label:
          '$title. $sentence '
          '${stepSemanticLabel(selected, selectedIndex + 1, steps.length)}',
      button: true,
      excludeSemantics: true,
      child: QTapTarget(
        child: PopupMenuButton<AppTextScale>(
          key: const Key('settings-text-size-control'),
          initialValue: selected,
          onSelected: (AppTextScale scale) => ref
              .read(textScaleControllerProvider.notifier)
              .setTextScale(scale),
          itemBuilder: (BuildContext context) => <PopupMenuEntry<AppTextScale>>[
            for (int index = 0; index < steps.length; index++)
              PopupMenuItem<AppTextScale>(
                value: steps[index],
                child: Semantics(
                  selected: steps[index] == selected,
                  label: stepSemanticLabel(
                    steps[index],
                    index + 1,
                    steps.length,
                  ),
                  excludeSemantics: true,
                  child: Text(stepLabel(steps[index])),
                ),
              ),
          ],
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: stacked
                ? Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      label,
                      const SizedBox(height: AppSpacing.xs),
                      QIcon(
                        QIcons.next,
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ],
                  )
                : Row(
                    children: <Widget>[
                      const _TextSizeIcon(),
                      const SizedBox(width: AppSpacing.sm),
                      Expanded(child: label),
                      const SizedBox(width: AppSpacing.xs),
                      // The same ">" as the sibling rows. The menu is a popup, not an
                      // inline expansion, so a down-chevron promised something else.
                      QIcon(
                        QIcons.next,
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ],
                  ),
          ),
        ),
      ),
    );
  }
}

class _TextSizeIcon extends StatelessWidget {
  const _TextSizeIcon();

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return DecoratedBox(
      decoration: BoxDecoration(
        color: theme.colorScheme.primaryContainer,
        borderRadius: AppRadius.controlAll,
      ),
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.xs),
        // A text-size glyph (two letter As), not the magnifier, which reads as Search.
        // Appearance keeps the gear (`NPH-UI-4`: both rows showed the same icon).
        child: QIcon(
          QIcons.textSize,
          size: AppSizing.iconMd,
          color: theme.colorScheme.primary,
        ),
      ),
    );
  }
}
