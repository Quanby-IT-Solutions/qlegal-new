import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';

enum IenCalloutTone { info, success, warning, error }

/// A white inner callout on a grey card (spec §1.1: icons tiles, date blocks and info boxes
/// sit white **inside** a grey card, never grey on grey). Status is never colour alone: each
/// tone carries its own icon.
class IenCallout extends StatelessWidget {
  const IenCallout({
    super.key,
    required this.text,
    this.tone = IenCalloutTone.info,
    this.live = false,
    this.trailing,
    this.child,
  });

  final String text;
  final IenCalloutTone tone;

  /// Announced to a screen reader when it appears (errors, progress).
  final bool live;
  final Widget? trailing;

  /// Extra content under the text, such as an action.
  final Widget? child;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final (IconData icon, Color ink, Color wash) = switch (tone) {
      IenCalloutTone.info => (
        Icons.info_outline,
        AppSemanticColors.info,
        AppSemanticColors.infoContainer,
      ),
      IenCalloutTone.success => (
        Icons.check_circle_outline,
        AppSemanticColors.success,
        AppSemanticColors.successContainer,
      ),
      IenCalloutTone.warning => (
        Icons.warning_amber_rounded,
        const Color(0xFF7A3A06),
        AppSemanticColors.warningContainer,
      ),
      IenCalloutTone.error => (
        Icons.error_outline,
        AppSurfaces.formError,
        AppSemanticColors.errorContainer,
      ),
    };
    final Widget body = DecoratedBox(
      decoration: BoxDecoration(
        color: tone == IenCalloutTone.info
            ? theme.colorScheme.surfaceContainerLowest
            : wash,
        borderRadius: BorderRadius.circular(AppRadius.field),
        border: Border.all(color: theme.colorScheme.outlineVariant),
      ),
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.sm),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Icon(icon, size: 20, color: ink),
            const SizedBox(width: AppSpacing.xs),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    text,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: tone == IenCalloutTone.info
                          ? AppSemanticColors.textBody
                          : ink,
                    ),
                  ),
                  if (child != null) ...<Widget>[
                    const SizedBox(height: AppSpacing.xs),
                    child!,
                  ],
                ],
              ),
            ),
            if (trailing != null) ...<Widget>[
              const SizedBox(width: AppSpacing.xs),
              trailing!,
            ],
          ],
        ),
      ),
    );
    return live ? Semantics(liveRegion: true, child: body) : body;
  }
}

/// A white tile with an icon: the leading mark of a hub row.
class IenIconTile extends StatelessWidget {
  const IenIconTile({
    super.key,
    required this.icon,
    this.color = AppSemanticColors.info,
  });

  final IconData icon;
  final Color color;

  @override
  Widget build(BuildContext context) => Container(
    width: 40,
    height: 40,
    decoration: BoxDecoration(
      color: Theme.of(context).colorScheme.surfaceContainerLowest,
      borderRadius: BorderRadius.circular(AppRadius.field),
    ),
    alignment: Alignment.center,
    child: ExcludeSemantics(child: Icon(icon, size: 22, color: color)),
  );
}

/// A row of equal segments; [done] of [total] are filled. Decoration only: the step is
/// always also written in words next to it.
class IenSegments extends StatelessWidget {
  const IenSegments({super.key, required this.done, required this.total});

  final int done;
  final int total;

  @override
  Widget build(BuildContext context) {
    final ColorScheme scheme = Theme.of(context).colorScheme;
    return ExcludeSemantics(
      child: Row(
        children: <Widget>[
          for (int i = 0; i < total; i++) ...<Widget>[
            if (i > 0) const SizedBox(width: 4),
            Expanded(
              child: Container(
                height: 4,
                decoration: BoxDecoration(
                  color: i < done
                      ? scheme.primary
                      : scheme.surfaceContainerHigh,
                  borderRadius: BorderRadius.circular(2),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// A small outlined pill for a roster state ("Signed", "Waiting").
class IenPill extends StatelessWidget {
  const IenPill({
    super.key,
    required this.label,
    this.icon,
    this.tone = IenCalloutTone.info,
  });

  final String label;
  final IconData? icon;
  final IenCalloutTone tone;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final (Color ink, Color fill) = switch (tone) {
      IenCalloutTone.success => (
        AppSemanticColors.success,
        AppSemanticColors.successContainer,
      ),
      IenCalloutTone.warning => (
        const Color(0xFF7A3A06),
        AppSemanticColors.warningContainer,
      ),
      IenCalloutTone.error => (
        AppSurfaces.formError,
        AppSemanticColors.errorContainer,
      ),
      IenCalloutTone.info => (
        AppSemanticColors.info,
        AppSemanticColors.infoContainer,
      ),
    };
    return DecoratedBox(
      decoration: BoxDecoration(
        color: fill,
        borderRadius: BorderRadius.circular(AppRadius.pill),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            if (icon != null) ...<Widget>[
              Icon(icon, size: 14, color: ink),
              const SizedBox(width: 4),
            ],
            Flexible(
              child: Text(
                label,
                style: theme.textTheme.labelMedium?.copyWith(
                  color: ink,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// A small uppercase-free section label for the hub and handoff screens.
class IenSectionLabel extends StatelessWidget {
  const IenSectionLabel(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(
      left: AppSpacing.xs,
      top: AppSpacing.md,
      bottom: AppSpacing.xs,
    ),
    child: Semantics(
      header: true,
      child: Text(
        text,
        style: Theme.of(context).textTheme.labelLarge?.copyWith(
          color: AppSemanticColors.textSecondary,
          fontWeight: FontWeight.w700,
          letterSpacing: 0.4,
        ),
      ),
    ),
  );
}

/// Two-letter initials of a name, for the handoff signer card.
String ienInitials(String name) {
  final List<String> parts = name
      .trim()
      .split(RegExp(r'\s+'))
      .where((String p) => p.isNotEmpty)
      .toList();
  if (parts.isEmpty) return '?';
  if (parts.length == 1) return parts.first.characters.first.toUpperCase();
  return (parts.first.characters.first + parts.last.characters.first)
      .toUpperCase();
}
