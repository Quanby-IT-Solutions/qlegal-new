import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

class SettingsProfileSummary extends StatelessWidget {
  const SettingsProfileSummary({
    super.key,
    required this.name,
    required this.email,
    required this.isVerified,
    required this.onVerify,
  });

  final String name;
  final String? email;
  final bool isVerified;
  final VoidCallback onVerify;

  String get _initials {
    final List<String> parts = name
        .trim()
        .split(RegExp(r'\s+'))
        .where((String part) => part.isNotEmpty)
        .toList();
    if (parts.isEmpty) return '';
    if (parts.length == 1) return parts.first.characters.first.toUpperCase();
    return (parts.first.characters.first + parts.last.characters.first)
        .toUpperCase();
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String state = isVerified
        ? l10n.setProfileVerified
        : l10n.setProfileUnverified;
    final String initials = _initials;

    return QCard(
      padding: const EdgeInsets.all(AppSpacing.md),
      semanticLabel: <String?>[name, email, state].nonNulls.join('. '),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              ExcludeSemantics(
                child: CircleAvatar(
                  radius: AppSizing.iconMd,
                  backgroundColor: theme.colorScheme.primaryContainer,
                  child: initials.isEmpty
                      ? QIcon(QIcons.profile, color: theme.colorScheme.primary)
                      : Text(
                          initials,
                          style: theme.textTheme.titleMedium?.copyWith(
                            color: theme.colorScheme.primary,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      name,
                      style: theme.textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.xxs),
                    if (email != null)
                      Text(
                        email!,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                    const SizedBox(height: AppSpacing.xxs),
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: <Widget>[
                        QIcon(
                          isVerified ? QIcons.shieldCheck : QIcons.information,
                          size: AppSizing.iconSm,
                          color: isVerified
                              ? context.semanticColors.success
                              : theme.colorScheme.onSurfaceVariant,
                        ),
                        const SizedBox(width: AppSpacing.xxs),
                        Flexible(
                          child: Text(
                            state,
                            style: theme.textTheme.bodySmall?.copyWith(
                              color: isVerified
                                  ? context.semanticColors.success
                                  : theme.colorScheme.onSurfaceVariant,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
          if (!isVerified) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            QTapTarget(
              child: TextButton(
                onPressed: onVerify,
                child: Text(l10n.setProfileVerify),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
