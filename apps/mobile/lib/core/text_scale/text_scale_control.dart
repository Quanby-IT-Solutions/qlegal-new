import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/text_scale/app_text_scale.dart';
import 'package:mobile/core/text_scale/text_scale_provider.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The text-size control (SF-02) — **the widget SET-1 mounts**.
///
/// FND-2 owns the capability and this control's behaviour; SET-1 owns its placement in
/// Settings (`FR-SET-01`, TICKETS §4.1). The Settings screen itself is Wave 3 and has no
/// approved design, so this ships as a mountable control rather than as a screen.
///
/// **Every string is a required parameter.** No component in this codebase defaults
/// display copy (NFR-LOC-01), and Settings copy in particular belongs to the Copy Deck
/// that DSG-1 owns — FND-2 must not author it. SET-1 supplies these from the catalogue.
///
/// **Why a list of options rather than a slider.** A slider is a drag-only interaction,
/// which SF-14 prohibits for an essential function, and it gives no way to announce
/// "Larger, 150%, 3 of 5" to a screen reader. Five labelled rows are also the only shape
/// that survives its own setting: at 200% a slider's tick labels are the first thing to
/// truncate.
class QTextSizeControl extends ConsumerWidget {
  const QTextSizeControl({
    super.key,
    required this.title,
    required this.description,
    required this.previewText,
    required this.stepLabel,
    required this.stepSemanticLabel,
  });

  /// "Text size". From the Copy Deck, via SET-1.
  final String title;

  /// What the control does, in plain language.
  final String description;

  /// A sentence rendered at the selected size, so the effect is visible before the user
  /// leaves the screen. Seniors should not have to navigate away and back to find out
  /// whether a step helped.
  final String previewText;

  /// The visible label for a step — "Normal", "Large", …
  final String Function(AppTextScale scale) stepLabel;

  /// What a screen reader announces for a step, which should include its position and
  /// percentage: "Larger, 150 percent, 3 of 5".
  final String Function(AppTextScale scale, int index, int total)
  stepSemanticLabel;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ThemeData theme = Theme.of(context);
    final AppTextScale selected = ref.watch(textScaleControllerProvider);
    final List<AppTextScale> steps = ref.watch(textScaleStepsProvider);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        Text(title, style: theme.textTheme.titleLarge),
        const SizedBox(height: AppSpacing.xxs),
        Text(description, style: theme.textTheme.bodyMedium),
        const SizedBox(height: AppSpacing.md),

        // The preview sits above the choices, not below: at 200% the list is taller than
        // the viewport, and a preview underneath it would be off-screen exactly when the
        // user most needs to see it.
        QCard(
          tone: QCardTone.tinted,
          child: Text(previewText, style: theme.textTheme.bodyLarge),
        ),
        const SizedBox(height: AppSpacing.md),

        for (int i = 0; i < steps.length; i++) ...<Widget>[
          if (i > 0) const SizedBox(height: AppSizing.minNeighbourSpacing),
          _StepRow(
            scale: steps[i],
            label: stepLabel(steps[i]),
            semanticLabel: stepSemanticLabel(steps[i], i + 1, steps.length),
            isSelected: steps[i] == selected,
            onSelected: () => ref
                .read(textScaleControllerProvider.notifier)
                .setTextScale(steps[i]),
          ),
        ],
      ],
    );
  }
}

class _StepRow extends StatelessWidget {
  const _StepRow({
    required this.scale,
    required this.label,
    required this.semanticLabel,
    required this.isSelected,
    required this.onSelected,
  });

  final AppTextScale scale;
  final String label;
  final String semanticLabel;
  final bool isSelected;
  final VoidCallback onSelected;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final QSemanticColors semantic = context.semanticColors;

    return Semantics(
      button: true,
      selected: isSelected,
      label: semanticLabel,
      excludeSemantics: true,
      child: QTapTarget(
        child: Material(
          type: MaterialType.transparency,
          child: InkWell(
            onTap: onSelected,
            borderRadius: AppRadius.mdAll,
            child: DecoratedBox(
              decoration: BoxDecoration(
                color: isSelected
                    ? theme.colorScheme.primaryContainer
                    : theme.colorScheme.surfaceContainerLowest,
                borderRadius: AppRadius.mdAll,
                border: Border.all(
                  color: isSelected
                      ? theme.colorScheme.primary
                      : semantic.borderStrong,
                  width: isSelected
                      ? AppSizing.borderWidthSelected
                      : AppSizing.borderWidth,
                ),
              ),
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.md),
                child: Row(
                  children: <Widget>[
                    // Selection is carried by a mark as well as by colour and border
                    // weight, so it survives a greyscale render (SF-07).
                    Icon(
                      isSelected
                          ? Icons.radio_button_checked
                          : Icons.radio_button_unchecked,
                      size: AppSizing.iconMd,
                      color: isSelected
                          ? theme.colorScheme.primary
                          : theme.colorScheme.onSurfaceVariant,
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    Expanded(
                      child: Text(
                        label,
                        // Each row previews its own step, so a user sees what "Larger"
                        // means before choosing it — but never *smaller* than what is
                        // already on screen. `scale.applyTo` is the same floor rule the
                        // engine uses, so a row cannot shrink text below the ambient
                        // scale and breach SF-03 inside the very control that sets it.
                        textScaler: scale.applyTo(
                          MediaQuery.textScalerOf(context),
                        ),
                        style: theme.textTheme.bodyLarge,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
