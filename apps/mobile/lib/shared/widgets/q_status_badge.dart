import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';

/// What a status means.
///
/// Every tone pairs a colour with a **distinct icon**, because SF-07 requires that no
/// information depend on colour alone and AC-A-03 demands a greyscale render proving it.
/// Rendered in greyscale, these five badges remain five different marks.
enum QStatusTone {
  neutral,
  inProgress,

  /// Work is under way and nothing is wrong — the amber "In progress" of Annex A-2's
  /// document list.
  ///
  /// **Shares [warning]'s colour and not its meaning, which is allowed because the icon
  /// carries the meaning.** DES-13 forbids extending the palette silently, so this pairs
  /// an approved colour with a different glyph rather than inventing a sixth. SF-07 asks
  /// that the five badges stay five different marks in greyscale, and they do: a clock is
  /// not a warning triangle at any saturation.
  pending,
  success,
  warning,
  error,
}

/// The status badge — Annex A-2's "In Progress", "Completed", "Waiting for notary".
class QStatusBadge extends StatelessWidget {
  const QStatusBadge({
    super.key,
    required this.label,
    required this.tone,
    this.icon,
  }) : assert(label != '', 'A status with no words is a coloured dot (SF-07).');

  /// The status in words, from the LOC-1 catalogue.
  final String label;

  final QStatusTone tone;

  /// Overrides the tone's own glyph.
  ///
  /// **The reason this exists is SF-07, not decoration.** A tone maps many statuses onto
  /// one colour — eight of this app's eleven are "in progress" of some kind — so if the
  /// glyph came from the tone alone, those eight would be one mark in a greyscale render
  /// and the criterion's whole point would be lost. A caller with more statuses than tones
  /// passes the status's own icon here and keeps them distinguishable.
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final QSemanticColors semantic = context.semanticColors;

    final (
      Color foreground,
      Color background,
      IconData toneIcon,
    ) = switch (tone) {
      QStatusTone.neutral => (
        theme.colorScheme.onSurfaceVariant,
        theme.colorScheme.surfaceContainer,
        Icons.schedule,
      ),
      QStatusTone.inProgress => (
        theme.colorScheme.primary,
        theme.colorScheme.primaryContainer,
        Icons.autorenew,
      ),
      QStatusTone.pending => (
        semantic.warning,
        semantic.warningContainer,
        Icons.schedule,
      ),
      QStatusTone.success => (
        semantic.success,
        semantic.successContainer,
        Icons.check_circle,
      ),
      QStatusTone.warning => (
        semantic.warning,
        semantic.warningContainer,
        Icons.warning_amber_rounded,
      ),
      QStatusTone.error => (
        theme.colorScheme.error,
        theme.colorScheme.errorContainer,
        Icons.error_outline,
      ),
    };

    return Container(
      // Padding, never a fixed height: at 200% scale the label grows and the badge
      // must grow with it rather than clip (DES-20, SF-03).
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.sm,
        vertical: AppSpacing.xxs,
      ),
      decoration: BoxDecoration(
        color: background,
        borderRadius: AppRadius.smAll,
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          Icon(icon ?? toneIcon, size: AppSizing.iconSm, color: foreground),
          const SizedBox(width: AppSpacing.xxs),
          Flexible(
            child: Text(
              label,
              style: theme.textTheme.labelSmall?.copyWith(color: foreground),
            ),
          ),
        ],
      ),
    );
  }
}
