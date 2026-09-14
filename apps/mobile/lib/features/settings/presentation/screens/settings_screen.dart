import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/text_scale/app_text_scale.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/settings/presentation/widgets/compact_text_size_control.dart';
import 'package:mobile/features/settings/presentation/widgets/settings_group.dart';
import 'package:mobile/features/settings/presentation/widgets/settings_profile_summary.dart';
import 'package:mobile/features/settings/presentation/widgets/settings_viewport_chapter.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Settings (SET-1, FR-SET-01..06).
///
/// **Every engine here belongs to someone else.** FND-2 owns text scaling, LOC-1 the
/// locale, FND-3 the feedback toggles, NOT-1 the notification preferences. SET-1 owns only
/// the controls that drive them, which is why this screen holds no state of its own and
/// its compact text-size row delegates directly to the existing controller.
class SettingsScreen extends StatelessWidget {
  const SettingsScreen({
    super.key,
    required this.releaseVersion,
    required this.releaseBuild,
    required this.isVerified,
    required this.onBack,
    required this.onAppearance,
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
    this.accountEmail,
  });

  final String releaseVersion;
  final String releaseBuild;
  final bool isVerified;

  /// Opens the appearance chooser (`WN-140`).
  final VoidCallback onAppearance;

  /// Where the user came from. Required, not optional: an optional way out is one a screen
  /// can be built without, which is exactly how this one shipped without it.
  final VoidCallback onBack;

  /// Null whenever the account's name cannot be read — which is today, always. The card
  /// falls back to a neutral heading rather than inventing one (`WN-057`).
  final String? accountName;

  /// The address the account is anchored to. Null until WIR-11's profile has loaded, and
  /// then simply omitted — an account is recognisable by its name alone, and a placeholder
  /// where an address goes is worse than a gap.
  final String? accountEmail;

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
    final bool reflow = MediaQuery.textScalerOf(context).scale(1) > 1.3;
    final Widget displayPreferences = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        SettingsSectionHeading(l10n.setSectionDisplay),
        SettingsGroup(
          key: const Key('settings-group-display'),
          children: <Widget>[
            CompactTextSizeControl(
              title: l10n.textSizeTitle,
              description: l10n.textSizeDescription,
              stepLabel: (AppTextScale scale) => _stepLabel(l10n, scale),
              stepSemanticLabel: (AppTextScale scale, int index, int total) =>
                  l10n.textSizeStepSemantics(
                    _stepLabel(l10n, scale),
                    scale.percent,
                    index,
                    total,
                  ),
            ),
            SettingsNavigationRow(
              key: const Key('settings-row-appearance'),
              icon: QIcons.settings,
              title: l10n.setAppearance,
              subtitle: l10n.setAppearanceSubtitle,
              onTap: onAppearance,
            ),
            SettingsNavigationRow(
              key: const Key('settings-row-language'),
              icon: QIcons.chat,
              title: l10n.setLanguage,
              onTap: onLanguage,
            ),
          ],
        ),
      ],
    );

    return QAnalyticsStep(
      flow: 'settings',
      step: 'settings',
      index: 1,
      count: 1,
      child: Material(
        key: const Key('settings-screen-viewport'),
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: LayoutBuilder(
            builder: (BuildContext context, BoxConstraints constraints) => SingleChildScrollView(
              key: const Key('settings-screen-scroll'),
              padding: AppLayout.pagePadding,
              child: QReadableWidth(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    SettingsViewportChapter(
                      minHeight: constraints.maxHeight - AppSpacing.md,
                      continuationLabel: reflow
                          ? l10n.setSectionDisplay
                          : l10n.setSectionFeedback,
                      continuationKey: const Key('settings-main-continuation'),
                      children: <Widget>[
                        // **The way out** (`WN-132`). SET-1 is `isFullScreen`, so Annex A-2's
                        // four-tab bar is not underneath it, and the router reaches it with `go`,
                        // which replaces the stack rather than pushing — so there was no system
                        // back either. Its own three child screens have carried this control since
                        // SET-1; the root, which is the only one a user arrives at from elsewhere,
                        // did not. SF-26 prohibits dead-end screens and this was one.
                        QBackControl(label: l10n.commonBack, onPressed: onBack),
                        const SizedBox(height: AppSpacing.xs),
                        Semantics(
                          header: true,
                          child: Text(
                            l10n.setTitle,
                            style: theme.textTheme.headlineMedium,
                          ),
                        ),
                        const SizedBox(height: AppSpacing.md),

                        SettingsProfileSummary(
                          key: const Key('settings-profile-summary'),
                          name: accountName ?? l10n.setProfileNameUnavailable,
                          email: accountEmail,
                          isVerified: isVerified,
                          onVerify: onVerifyIdentity,
                        ),
                        const SizedBox(height: AppSpacing.md),

                        if (!reflow) displayPreferences,
                      ],
                    ),
                    if (reflow) ...<Widget>[
                      displayPreferences,
                      const SizedBox(height: AppSpacing.md),
                    ],
                    SettingsSectionHeading(l10n.setSectionFeedback),
                    SettingsGroup(
                      key: const Key('settings-group-feedback'),
                      children: <Widget>[
                        SettingsSwitchRow(
                          key: const Key('settings-row-haptics'),
                          icon: QIcons.phone,
                          title: l10n.setHaptics,
                          subtitle: l10n.setHapticsSubtitle,
                          value: hapticEnabled,
                          onChanged: onHapticChanged,
                        ),
                        SettingsSwitchRow(
                          key: const Key('settings-row-sounds'),
                          icon: QIcons.speaker,
                          title: l10n.setSounds,
                          subtitle: l10n.setSoundsSubtitle,
                          value: soundEnabled,
                          onChanged: onSoundChanged,
                        ),
                        SettingsNavigationRow(
                          key: const Key('settings-row-notifications'),
                          icon: QIcons.notifications,
                          title: l10n.setNotifications,
                          subtitle: l10n.setNotificationsSubtitle,
                          onTap: onNotifications,
                        ),
                      ],
                    ),
                    const SizedBox(height: AppSpacing.md),

                    SettingsSectionHeading(l10n.setSectionPrivacy),
                    SettingsGroup(
                      key: const Key('settings-group-privacy'),
                      children: <Widget>[
                        SettingsNavigationRow(
                          key: const Key('settings-row-privacy'),
                          icon: QIcons.privacy,
                          title: l10n.setSectionPrivacy,
                          subtitle: l10n.setPrivacySubtitle,
                          onTap: onPrivacy,
                        ),
                      ],
                    ),
                    const SizedBox(height: AppSpacing.md),

                    SettingsSectionHeading(l10n.setSectionAbout),
                    SettingsGroup(
                      key: const Key('settings-group-about'),
                      children: <Widget>[
                        SettingsNavigationRow(
                          key: const Key('settings-row-legal'),
                          icon: QIcons.notary,
                          title: l10n.setLegal,
                          onTap: onLegal,
                        ),
                        SettingsNavigationRow(
                          key: const Key('settings-row-contact'),
                          icon: QIcons.support,
                          title: l10n.setContact,
                          onTap: onContact,
                        ),
                      ],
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

                    // **A centred text action, as `mock_settings.png` draws it.** Sign-out was a
                    // filled destructive block, which gave the heaviest control on the screen to
                    // the one action a user is least often here to take — and destructive
                    // styling belongs to things that cannot be undone, which this can: signing
                    // back in restores everything the confirmation dialog warned about.
                    //
                    // The confirmation itself is unchanged, so the safeguard is where it always
                    // was: in the dialog, not in the colour.
                    Center(
                      child: QButton.tertiary(
                        label: l10n.setSignOut,
                        onPressed: onSignOut,
                        analyticsAction: 'settings_sign_out',
                      ),
                    ),
                    const SizedBox(height: AppSpacing.xl),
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
