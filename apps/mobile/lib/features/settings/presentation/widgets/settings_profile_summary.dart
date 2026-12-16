import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';
import 'package:mobile/features/settings/presentation/widgets/settings_group.dart';
import 'package:mobile/shared/widgets/widgets.dart';

class SettingsProfileSummary extends StatelessWidget {
  const SettingsProfileSummary({
    super.key,
    required this.name,
    required this.email,
    required this.isVerified,
    required this.onVerify,
    this.onOpen,
    this.isUnderReview = false,
    this.isChecking = false,
    this.onCheckAgain,
  }) : assert(!isUnderReview || onCheckAgain != null);

  final String name;
  final String? email;
  final bool isVerified;
  final VoidCallback onVerify;

  /// SET-2 — opens the profile screen. Null leaves the card as it was: a label.
  ///
  /// The card already shows a name, an email and a verification state, which is exactly
  /// the summary a profile screen expands — so it is the door, rather than a new row
  /// somewhere else in Settings that says the same thing twice.
  final VoidCallback? onOpen;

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

    return GuardedSoftCard(
      padding: const EdgeInsets.all(AppSpacing.md),
      onTap: onOpen,
      // The hint rides with the summary so the row announces what it *does*, not only
      // what it holds — SF-30's rule for a control whose label is its content.
      semanticLabel: QSemantics.spoken(<String?>[
        name,
        email,
        state,
        if (onOpen != null) l10n.proOpenFromSettings,
      ]),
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
                      // **Word-safe, because an address is one long word** (SET-2). The
                      // chevron narrowed this column by a chevron's width, and at 200%
                      // that was enough to break "juan@example.ph" across two lines —
                      // which `everything_seen_at_200` reads as a split word, and a user
                      // reads as a different address.
                      QWordSafeText(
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
              // The chevron is the *visible* half of "this opens something" (SET-2). The
              // semantic hint above covers a screen reader; a sighted user needs the card
              // to look like a door before they will try it.
              if (onOpen != null) ...<Widget>[
                const SizedBox(width: AppSpacing.xs),
                Icon(
                  Icons.chevron_right,
                  size: AppSizing.iconMd,
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ],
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
