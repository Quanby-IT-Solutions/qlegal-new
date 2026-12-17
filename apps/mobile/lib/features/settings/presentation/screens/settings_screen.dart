import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/text_scale/app_text_scale.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/settings/presentation/widgets/compact_text_size_control.dart';
import 'package:mobile/features/settings/presentation/widgets/settings_group.dart';
import 'package:mobile/features/settings/presentation/widgets/settings_profile_summary.dart';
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
    required this.onLegal,
    required this.onContact,
    required this.onOpenProfile,
    required this.onSignOut,
    required this.onVerifyIdentity,
    required this.hapticEnabled,
    required this.soundEnabled,
    required this.onHapticChanged,
    required this.onSoundChanged,
    this.accountName,
    this.accountEmail,
    this.dailyLiveness,
    this.signInSecurity,
    this.isUnderReview = false,
    this.isCheckingIdentity = false,
    this.onCheckIdentityAgain,
    this.onDeleteAccount,
    this.enpChrome = false,
    this.onAlertsForNewRequests,
  });

  final String releaseVersion;
  final String releaseBuild;
  final bool isVerified;

  /// ENP-only H3 header + "Alerts for new requests" (clean layout §2.19).
  /// Client keeps [QBackControl] + [headlineMedium] from 5116cc6ad.
  final bool enpChrome;

  /// Opens the ENP availability sheet. Null hides the row (client / non-ENP).
  final VoidCallback? onAlertsForNewRequests;

  /// A person is reviewing the identity check (PAL-92); see [SettingsProfileSummary].
  final bool isUnderReview;
  final bool isCheckingIdentity;
  final VoidCallback? onCheckIdentityAgain;

  /// "Delete my account" (SHIP-5, App Store guideline 5.1.1(v)). The row is drawn only
  /// when this is set, so a screen built without a deletion path never offers one.
  final VoidCallback? onDeleteAccount;

  /// The email-code-at-sign-in switch (FR-AU-03).
  ///
  /// A slot for the same reason as [dailyLiveness]: the control is backed by a server
  /// round trip and three states, and this screen stays a `StatelessWidget` that is handed
  /// everything it draws.
  final Widget? signInSecurity;

  /// Today's liveness check, when the account owes one.
  ///
  /// **A slot rather than a flag.** The check has its own transport, its own three-state
  /// status and its own hosted hand-off, and this screen stays a `StatelessWidget` that is
  /// handed everything it draws — passing the widget keeps it that way, and lets the design
  /// gallery render Settings without a `ProviderScope`. Null where the rule does not apply,
  /// which is also what the slot's own widget collapses to.
  final Widget? dailyLiveness;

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
  final VoidCallback onLegal;
  final VoidCallback onContact;

  /// SET-2 — opens the profile from the account card at the top of this screen.
  final VoidCallback onOpenProfile;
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
            // **One language is information, not a choice** (MQA-13 P). The page it
            // opened listed English alone under "You can change it back any time"; the
            // row names the language and leads nowhere until a second one ships.
            SettingsNavigationRow(
              key: const Key('settings-row-language'),
              icon: QIcons.chat,
              title: l10n.setLanguage,
              subtitle: AppLocale.selectable.length < 2
                  ? _onlyLanguageName(l10n)
                  : null,
              onTap: AppLocale.selectable.length < 2 ? null : onLanguage,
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
          child: SingleChildScrollView(
            key: const Key('settings-screen-scroll'),
            // **The bottom inset as scroll padding** (MQA-2, 2026-10-27). Settings is a
            // pushed screen now (`WN-159`), so the help pill is drawn over it, and the
            // `bottom: false` above (from when it was a tab) left Sign out under the pill
            // at the end of the page. Rows still scroll beneath the pill; the last one
            // stops clear of it.
            // ENP-013 / N-11: ENP uses 16 dp gutters; client keeps pageGutter.
            padding:
                EdgeInsets.fromLTRB(
                  enpChrome
                      ? AppLayout.compactPageGutter
                      : AppLayout.pageGutter,
                  AppLayout.pagePadding.top,
                  enpChrome
                      ? AppLayout.compactPageGutter
                      : AppLayout.pageGutter,
                  MediaQuery.paddingOf(context).bottom,
                ),
            child: QReadableWidth(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  if (enpChrome)
                    QPageHeader.pushed(
                      title: l10n.setTitle,
                      onBack: onBack,
                    )
                  else ...<Widget>[
                    QBackControl(label: l10n.commonBack, onPressed: onBack),
                    const SizedBox(height: AppSpacing.xs),
                    Semantics(
                      header: true,
                      child: Text(
                        l10n.setTitle,
                        style: theme.textTheme.headlineMedium,
                      ),
                    ),
                  ],
                  const SizedBox(height: AppSpacing.sm),
                  SettingsProfileSummary(
                    key: const Key('settings-profile-summary'),
                    name: accountName ?? l10n.setProfileNameUnavailable,
                    email: accountEmail,
                    onOpen: onOpenProfile,
                    isVerified: isVerified,
                    onVerify: onVerifyIdentity,
                    isUnderReview: isUnderReview,
                    isChecking: isCheckingIdentity,
                    onCheckAgain: onCheckIdentityAgain,
                  ),
                  // Directly beneath identity, because it is the second half of the same
                  // subject: one check proves who you are once, the other proves you are
                  // here today. Above the display preferences, because a blocked meeting
                  // outranks a text size.
                  if (dailyLiveness case final Widget slot?) ...<Widget>[
                    const SizedBox(height: AppSpacing.sm),
                    slot,
                  ],
                  const SizedBox(height: AppSpacing.sm),
                  displayPreferences,
                  const SizedBox(height: AppSpacing.xs),
                  SettingsSectionHeading(l10n.setSectionFeedback),
                  SettingsGroup(
                    key: const Key('settings-group-feedback'),
                    children: <Widget>[
                      SettingsSwitchRow(
                        key: const Key('settings-row-haptics'),
                        icon: QIcons.vibration,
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
                    ],
                  ),
                  const SizedBox(height: AppSpacing.md),

                  // **One "Notifications and privacy" group** (`NPH-UI-4`, Miguel
                  // 2026-09-25).
                  // Notifications sat under "Sounds and vibration", which it is not, and
                  // Privacy had a heading repeating its only row. Together they are what
                  // the app sends the user and what it keeps about them.
                  SettingsSectionHeading(l10n.setSectionAccount),
                  SettingsGroup(
                    key: const Key('settings-group-account'),
                    children: <Widget>[
                      SettingsNavigationRow(
                        key: const Key('settings-row-notifications'),
                        icon: QIcons.notifications,
                        title: l10n.setNotifications,
                        subtitle: l10n.setNotificationsSubtitle,
                        onTap: onNotifications,
                      ),
                      if (onAlertsForNewRequests
                          case final VoidCallback openAlerts)
                        SettingsNavigationRow(
                          key: const Key('settings-row-alerts-new-requests'),
                          icon: QIcons.notifications,
                          title: l10n.enpPagesAlertsNewRequests,
                          subtitle: l10n.enpPagesAlertsNewRequestsSubtitle,
                          onTap: openAlerts,
                        ),
                      // SHIP-5: with the other things the app does to the account, two
                      // taps from Settings (this row, then the confirmation).
                      if (onDeleteAccount case final VoidCallback delete)
                        SettingsNavigationRow(
                          key: const Key('settings-row-delete-account'),
                          icon: QIcons.delete,
                          title: l10n.setRightDelete,
                          subtitle: l10n.setDeleteAccountSubtitle,
                          onTap: delete,
                        ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.md),

                  // **Above "About this app", below notifications and privacy.** What
                  // happens when you sign in belongs with the other things the app does
                  // to your account, and ahead of the group that is only version numbers
                  // and documents. Web files it under a "Security" tab; this screen has no
                  // tabs, and `setSectionSignIn` says the same thing in the voice the rest
                  // of these headings use.
                  if (signInSecurity case final Widget slot?) ...<Widget>[
                    SettingsSectionHeading(l10n.setSectionSignIn),
                    SettingsGroup(
                      key: const Key('settings-group-sign-in'),
                      children: <Widget>[slot],
                    ),
                    const SizedBox(height: AppSpacing.md),
                  ],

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
                      // A block body, so nothing is returned to the tap guard (MQA-13 J).
                      // The route's handler awaits the confirmation dialog first; handed a
                      // Future, the guard marked the screen busy ("Just a moment") while
                      // the dialog was still waiting for an answer. The dialog is modal,
                      // so a second tap cannot reach this button meanwhile.
                      onPressed: () {
                        onSignOut();
                      },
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

/// The one selectable language's name, in that language.
String _onlyLanguageName(AppL10n l10n) =>
    switch (AppLocale.tag(AppLocale.selectable.single)) {
      'en' => l10n.localeNameEnglish,
      final String tag => tag,
    };
