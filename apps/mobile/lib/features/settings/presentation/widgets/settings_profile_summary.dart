import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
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
    this.isUnderReview = false,
    this.isChecking = false,
    this.onCheckAgain,
  }) : assert(!isUnderReview || onCheckAgain != null);

  final String name;
  final String? email;
  final bool isVerified;
  final VoidCallback onVerify;

  /// A person is reviewing the identity check (PAL-92). The card says so and offers
  /// [onCheckAgain] instead of [onVerify], which the server would refuse.
  final bool isUnderReview;
  final VoidCallback? onCheckAgain;

  /// The status is being re-read: the reload control spins and cannot be pressed twice.
  /// This is the card's feedback, since Settings has no Scaffold for a snackbar.
  final bool isChecking;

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
        : isUnderReview
        ? l10n.setProfileUnderReview
        : l10n.setProfileUnverified;
    final String initials = _initials;

    return QCard(
      padding: const EdgeInsets.all(AppSpacing.md),
      semanticLabel: QSemantics.spoken(<String?>[name, email, state]),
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
                    // PAL-92 (Miguel, 2026-10-07): a reload control in the card's top
                    // corner, on the name line, while a person reviews the check. A
                    // spinner while the status is being re-read, since Settings has no
                    // Scaffold for a snackbar.
                    Row(
                      children: <Widget>[
                        Expanded(
                          child: Text(
                            name,
                            style: theme.textTheme.titleMedium?.copyWith(
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                        if (isUnderReview)
                          QTapTarget(
                            child: IconButton(
                              key: const Key('settings-identity-check-again'),
                              tooltip: isChecking
                                  ? l10n.identityReviewChecking
                                  : l10n.identityReviewCheckAgain,
                              onPressed: isChecking ? null : onCheckAgain,
                              icon: isChecking
                                  ? const SizedBox.square(
                                      dimension: AppSizing.iconSm,
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2,
                                      ),
                                    )
                                  : QIcon(
                                      QIcons.retry,
                                      color: theme.colorScheme.primary,
                                    ),
                            ),
                          ),
                      ],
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
                          isVerified
                              ? QIcons.shieldCheck
                              : isUnderReview
                              ? QIcons.clock
                              : QIcons.information,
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
          if (!isVerified && !isUnderReview) ...<Widget>[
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
