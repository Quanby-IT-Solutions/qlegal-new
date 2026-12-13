import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';

/// What a status means.
///
/// Every tone pairs a colour with a **distinct icon**, because SF-07 requires that no
/// information depend on colour alone and AC-A-03 demands a greyscale render proving it.
/// Rendered in greyscale, these five badges remain five different marks.
enum QStatusTone { neutral, inProgress, success, warning, error }

/// The status badge — Annex A-2's "In Progress", "Completed", "Waiting for notary".
class QStatusBadge extends StatelessWidget {
  const QStatusBadge({
    super.key,
    required this.label,
    required this.tone,
    this.wordSafe = false,
    this.icon,
  }) : assert(label != '', 'A status with no words is a coloured dot (SF-07).');

  /// The status in words, from the LOC-1 catalogue.
  final String label;

  final QStatusTone tone;

  /// Wrap between words and scale down only for a single word wider than the badge
  /// (NTF-22), instead of splitting it. Off by default: it is built on a
  /// `LayoutBuilder`, which cannot sit under an `IntrinsicHeight`.
  final bool wordSafe;

  /// Replaces the tone's icon where the tone's own would misread (PAL-132: a cancelled
  /// request sharing the neutral clock reads as pending). Null keeps the tone's icon.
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

    final TextStyle? style = theme.textTheme.labelSmall?.copyWith(
      color: foreground,
    );

    return Container(
      // Padding, never a fixed height: at 200% scale the label grows and the badge
      // must grow with it rather than clip (DES-20, SF-03).
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.sm,
        vertical: AppSpacing.xxs,
      ),
      decoration: BoxDecoration(
        color: background,
        borderRadius: AppRadius.controlAll,
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          Icon(icon ?? toneIcon, size: AppSizing.iconSm, color: foreground),
          const SizedBox(width: AppSpacing.xxs),
          Flexible(
            child: wordSafe
                ? QWordSafeText(label, style: style)
                : Text(label, style: style),
          ),
        ],
      ),
    );
  }
}
