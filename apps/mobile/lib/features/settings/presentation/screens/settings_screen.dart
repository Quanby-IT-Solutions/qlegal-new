import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/text_scale/app_text_scale.dart';
import 'package:mobile/core/text_scale/text_scale_control.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Settings (SET-1, FR-SET-01..06).
///
/// **Every engine here belongs to someone else.** FND-2 owns text scaling, LOC-1 the
/// locale, FND-3 the feedback toggles, NOT-1 the notification preferences. SET-1 owns only
/// the controls that drive them, which is why this screen holds no state of its own and
/// `QTextSizeControl` is embedded rather than reimplemented.
class SettingsScreen extends StatelessWidget {
  const SettingsScreen({
    super.key,
    required this.releaseVersion,
    required this.releaseBuild,
    required this.isVerified,
    required this.onLanguage,
    required this.onNotifications,
    required this.onPrivacy,
    required this.onLegal,
    required this.onContact,
    required this.onSignOut,
    required this.onVerifyIdentity,
    required this.hapticEnabled,
    required this.soundEnabled,
    required this.onHapticChanged,
    required this.onSoundChanged,
    this.accountName,
  });

  final String releaseVersion;
  final String releaseBuild;
  final bool isVerified;

  /// Null whenever the account's name cannot be read — which is today, always. The card
  /// falls back to a neutral heading rather than inventing one (`WN-057`).
  final String? accountName;

  final VoidCallback onLanguage;
  final VoidCallback onNotifications;
  final VoidCallback onPrivacy;
  final VoidCallback onLegal;
  final VoidCallback onContact;
  final VoidCallback onSignOut;
  final VoidCallback onVerifyIdentity;

  final bool hapticEnabled;
  final bool soundEnabled;
  final ValueChanged<bool> onHapticChanged;
  final ValueChanged<bool> onSoundChanged;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'settings',
      step: 'settings',
      index: 1,
      count: 1,
      child: Material(
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: SingleChildScrollView(
            padding: AppLayout.pagePadding,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Semantics(
                  header: true,
                  child: Text(
                    l10n.setTitle,
                    style: theme.textTheme.headlineMedium,
                  ),
                ),
                const SizedBox(height: AppSpacing.md),

                _ProfileCard(
                  name: accountName ?? l10n.setProfileNameUnavailable,
                  isVerified: isVerified,
                  onVerify: onVerifyIdentity,
                ),
                const SizedBox(height: AppSpacing.md),

                _SectionHeading(l10n.setSectionDisplay),
                // FND-2's own control, embedded, with the copy FND-2 said would arrive
                // "from the Copy Deck, via SET-1" — the catalogue already carries it.
                // Reimplementing a slider here would give the app two text-size settings
                // that could disagree.
                QCard(
                  child: QTextSizeControl(
                    title: l10n.textSizeTitle,
                    description: l10n.textSizeDescription,
                    previewText: l10n.textSizePreview,
                    stepLabel: (AppTextScale scale) => _stepLabel(l10n, scale),
                    stepSemanticLabel:
                        (AppTextScale scale, int index, int total) =>
                            l10n.textSizeStepSemantics(
                              _stepLabel(l10n, scale),
                              scale.percent,
                              index,
                              total,
                            ),
                  ),
                ),
                const SizedBox(height: AppSpacing.xs),
                _NavigationRow(
                  icon: Icons.translate_outlined,
                  title: l10n.setLanguage,
                  onTap: onLanguage,
                ),
                const SizedBox(height: AppSpacing.md),

                _SectionHeading(l10n.setSectionFeedback),
                _SwitchRow(
                  title: l10n.setHaptics,
                  subtitle: l10n.setHapticsSubtitle,
                  value: hapticEnabled,
                  onChanged: onHapticChanged,
                ),
                const SizedBox(height: AppSpacing.xs),
                _SwitchRow(
                  title: l10n.setSounds,
                  subtitle: l10n.setSoundsSubtitle,
                  value: soundEnabled,
                  onChanged: onSoundChanged,
                ),
                const SizedBox(height: AppSpacing.xs),
                _NavigationRow(
                  icon: Icons.notifications_outlined,
                  title: l10n.setNotifications,
                  subtitle: l10n.setNotificationsSubtitle,
                  onTap: onNotifications,
                ),
                const SizedBox(height: AppSpacing.md),

                _SectionHeading(l10n.setSectionPrivacy),
                _NavigationRow(
                  icon: Icons.privacy_tip_outlined,
                  title: l10n.setSectionPrivacy,
                  subtitle: l10n.setPrivacySubtitle,
                  onTap: onPrivacy,
                ),
                const SizedBox(height: AppSpacing.md),

                _SectionHeading(l10n.setSectionAbout),
                _NavigationRow(
                  icon: Icons.gavel_outlined,
                  title: l10n.setLegal,
                  onTap: onLegal,
                ),
                const SizedBox(height: AppSpacing.xs),
                _NavigationRow(
                  icon: Icons.support_agent_outlined,
                  title: l10n.setContact,
                  onTap: onContact,
                ),
                const SizedBox(height: AppSpacing.xs),
                // Version and build, plainly. It is the first thing support asks for, and
                // a user who cannot find it reads it off a settings screen they were told
                // to "scroll to the bottom of".
                Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: AppSpacing.xs,
                  ),
                  child: Text(
                    l10n.setVersion(releaseVersion, releaseBuild),
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ),
                const SizedBox(height: AppSpacing.xl),

                QButton.destructive(
                  label: l10n.setSignOut,
                  onPressed: onSignOut,
                  analyticsAction: 'settings_sign_out',
                ),
                const SizedBox(height: AppSpacing.xl),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// The visible name of a text-size step.
///
/// Lives beside the only screen that draws the control, rather than on `AppTextScale`: the
/// enum is FND-2's engine and must not depend on the string catalogue, which is LOC-1's.
String _stepLabel(AppL10n l10n, AppTextScale scale) => switch (scale) {
  AppTextScale.normal => l10n.textSizeStepNormal,
  AppTextScale.large => l10n.textSizeStepLarge,
  AppTextScale.larger => l10n.textSizeStepLarger,
  AppTextScale.largest => l10n.textSizeStepLargest,
  AppTextScale.maximum => l10n.textSizeStepMaximum,
};

class _SectionHeading extends StatelessWidget {
  const _SectionHeading(this.title);

  final String title;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: AppSpacing.xs, left: AppSpacing.xs),
    child: Semantics(
      header: true,
      child: Text(title, style: Theme.of(context).textTheme.titleMedium),
    ),
  );
}

class _ProfileCard extends StatelessWidget {
  const _ProfileCard({
    required this.name,
    required this.isVerified,
    required this.onVerify,
  });

  final String name;
  final bool isVerified;
  final VoidCallback onVerify;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String state = isVerified
        ? l10n.setProfileVerified
        : l10n.setProfileUnverified;

    return QCard(
      semanticLabel: '$name. $state',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Icon(
                isVerified
                    ? Icons.verified_user_outlined
                    : Icons.person_outline,
                color: theme.colorScheme.onSurfaceVariant,
              ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(name, style: theme.textTheme.titleMedium),
                    const SizedBox(height: AppSpacing.xxs),
                    // Words and an icon, never the tick alone (SF-07).
                    Text(state, style: theme.textTheme.bodyMedium),
                  ],
                ),
              ),
            ],
          ),
          if (!isVerified) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            Align(
              alignment: Alignment.centerLeft,
              child: QTapTarget(
                child: TextButton(
                  onPressed: onVerify,
                  child: Text(l10n.setProfileVerify),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _NavigationRow extends StatelessWidget {
  const _NavigationRow({
    required this.icon,
    required this.title,
    required this.onTap,
    this.subtitle,
  });

  final IconData icon;
  final String title;
  final String? subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return QCard(
      onTap: onTap,
      semanticLabel: subtitle == null ? title : '$title. $subtitle',
      child: Row(
        children: <Widget>[
          Icon(icon, color: theme.colorScheme.onSurfaceVariant),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(title, style: theme.textTheme.titleMedium),
                if (subtitle != null) ...<Widget>[
                  const SizedBox(height: AppSpacing.xxs),
                  Text(
                    subtitle!,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(width: AppSpacing.xs),
          Icon(Icons.chevron_right, color: theme.colorScheme.onSurfaceVariant),
        ],
      ),
    );
  }
}

class _SwitchRow extends StatelessWidget {
  const _SwitchRow({
    required this.title,
    required this.subtitle,
    required this.value,
    required this.onChanged,
  });

  final String title;
  final String subtitle;
  final bool value;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return QCard(
      // Transparent Material so the switch's ink splash is visible inside the card — a
      // toggle with no tap feedback is one a senior user taps twice.
      child: Material(
        type: MaterialType.transparency,
        child: SwitchListTile.adaptive(
          value: value,
          onChanged: onChanged,
          contentPadding: EdgeInsets.zero,
          title: Text(title, style: theme.textTheme.titleMedium),
          subtitle: Text(
            subtitle,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
        ),
      ),
    );
  }
}
