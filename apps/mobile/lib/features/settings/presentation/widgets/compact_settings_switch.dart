import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/core/a11y/semantics_defaults.dart';

/// A compact, whole-row switch used by grouped settings at standard text size.
class CompactSettingsSwitch extends StatelessWidget {
  const CompactSettingsSwitch({
    super.key,
    required this.title,
    required this.value,
    required this.onChanged,
    this.subtitle,
    this.leading,
  });

  final String title;
  final String? subtitle;
  final bool value;
  final ValueChanged<bool> onChanged;
  final Widget? leading;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final String semanticLabel = QSemantics.spoken(<String?>[title, subtitle]);
    // One merged node whose toggle state belongs to the real Switch. A hand-set
    // `Semantics(toggled:, onTap:)` over an excluded Switch read correctly on focus but
    // toggled in silence under TalkBack: only the Switch's own tap handler sends the
    // tap event Android turns into TYPE_VIEW_CLICKED (NTF-19 row 24).
    return MergeSemantics(
      child: InkWell(
        onTap: () => onChanged(!value),
        child: Padding(
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.md,
            vertical: AppSpacing.xxs,
          ),
          child: Row(
            children: <Widget>[
              if (leading != null) ...<Widget>[
                ExcludeSemantics(child: leading!),
                const SizedBox(width: AppSpacing.sm),
              ],
              Expanded(
                child: ExcludeSemantics(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      Text(title, style: theme.textTheme.titleMedium),
                      if (subtitle != null) ...<Widget>[
                        const SizedBox(height: AppSpacing.xxs),
                        Text(
                          subtitle!,
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
              const SizedBox(width: AppSpacing.xs),
              Semantics(
                label: semanticLabel,
                child: Switch.adaptive(value: value, onChanged: onChanged),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
