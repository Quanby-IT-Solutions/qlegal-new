import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/text_scale/app_text_scale.dart';
import 'package:mobile/core/text_scale/text_scale_control.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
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
            padding: AppLayout.pagePadding,
            // DES-22 on a tablet (`WN-242`): a settings row spanning the glass separates
            // its label from its control by the width of the screen.
            child: QReadableWidth(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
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

                  _ProfileCard(
                    key: const Key('settings-profile-summary'),
                    name: accountName ?? l10n.setProfileNameUnavailable,
                    email: accountEmail,
                    isVerified: isVerified,
                    onVerify: onVerifyIdentity,
                  ),
                  const SizedBox(height: AppSpacing.md),

                  _SectionHeading(l10n.setSectionDisplay),
                  _SettingsGroup(
                    key: const Key('settings-group-display'),
                    children: <Widget>[
                      // FND-2 owns the preference engine. The settings surface only
                      // groups its existing control with the other display choices.
                      Padding(
                        padding: const EdgeInsets.all(AppSpacing.md),
                        child: QTextSizeControl(
                          title: l10n.textSizeTitle,
                          description: l10n.textSizeDescription,
                          previewText: l10n.textSizePreview,
                          stepLabel: (AppTextScale scale) =>
                              _stepLabel(l10n, scale),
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
                      _NavigationRow(
                        key: const Key('settings-row-appearance'),
                        icon: QIcons.settings,
                        title: l10n.setAppearance,
                        subtitle: l10n.setAppearanceSubtitle,
                        onTap: onAppearance,
                      ),
                      _NavigationRow(
                        key: const Key('settings-row-language'),
                        icon: QIcons.chat,
                        title: l10n.setLanguage,
                        onTap: onLanguage,
                      ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.md),

                  _SectionHeading(l10n.setSectionFeedback),
                  _SettingsGroup(
                    key: const Key('settings-group-feedback'),
                    children: <Widget>[
                      _SwitchRow(
                        key: const Key('settings-row-haptics'),
                        icon: QIcons.phone,
                        title: l10n.setHaptics,
                        subtitle: l10n.setHapticsSubtitle,
                        value: hapticEnabled,
                        onChanged: onHapticChanged,
                      ),
                      _SwitchRow(
                        key: const Key('settings-row-sounds'),
                        icon: QIcons.speaker,
                        title: l10n.setSounds,
                        subtitle: l10n.setSoundsSubtitle,
                        value: soundEnabled,
                        onChanged: onSoundChanged,
                      ),
                      _NavigationRow(
                        key: const Key('settings-row-notifications'),
                        icon: QIcons.notifications,
                        title: l10n.setNotifications,
                        subtitle: l10n.setNotificationsSubtitle,
                        onTap: onNotifications,
                      ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.md),

                  _SectionHeading(l10n.setSectionPrivacy),
                  _SettingsGroup(
                    key: const Key('settings-group-privacy'),
                    children: <Widget>[
                      _NavigationRow(
                        key: const Key('settings-row-privacy'),
                        icon: QIcons.privacy,
                        title: l10n.setSectionPrivacy,
                        subtitle: l10n.setPrivacySubtitle,
                        onTap: onPrivacy,
                      ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.md),

                  _SectionHeading(l10n.setSectionAbout),
                  _SettingsGroup(
                    key: const Key('settings-group-about'),
                    children: <Widget>[
                      _NavigationRow(
                        key: const Key('settings-row-legal'),
                        icon: QIcons.notary,
                        title: l10n.setLegal,
                        onTap: onLegal,
                      ),
                      _NavigationRow(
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
    super.key,
    required this.name,
    required this.email,
    required this.isVerified,
    required this.onVerify,
  });

  final String name;

  /// The address the account is anchored to, or `null` when it is not known yet.
  final String? email;

  final bool isVerified;
  final VoidCallback onVerify;

  /// Up to two initials, for the avatar.
  ///
  /// **Not `name[0]`.** A single letter is a weaker cue than two, and a name whose first
  /// character is a space or a diacritic-carrying letter still has to come out right — so
  /// the parts are split and trimmed rather than indexed into. Empty when there is nothing
  /// to take, and the avatar falls back to a person glyph rather than a blank circle.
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
      semanticLabel: <String?>[name, email, state].nonNulls.join('. '),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              // The avatar `mock_settings.png` draws: initials on a tinted disc. It carries
              // no information the text does not, so it is excluded from semantics — a
              // screen reader should hear the name once, not the name and then its first
              // two letters.
              ExcludeSemantics(
                child: CircleAvatar(
                  radius: AppSizing.iconLg,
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
                    // **Wraps rather than sits in a Row.** The mock puts the address and
                    // the state on one line with a separator; at 200% text scale, or with
                    // a long address, a Row would overflow — which is the defect `WN-097`
                    // found on the sign-in screen.
                    Wrap(
                      crossAxisAlignment: WrapCrossAlignment.center,
                      spacing: AppSpacing.xs,
                      children: <Widget>[
                        if (email != null)
                          Text(
                            email!,
                            style: theme.textTheme.bodyMedium?.copyWith(
                              color: theme.colorScheme.onSurfaceVariant,
                            ),
                          ),
                        // Words and a colour, never the colour alone (SF-07) — and the
                        // icon carries it for anyone who cannot see the green.
                        Row(
                          mainAxisSize: MainAxisSize.min,
                          children: <Widget>[
                            QIcon(
                              isVerified
                                  ? QIcons.shieldCheck
                                  : QIcons.information,
                              size: AppSizing.iconSm,
                              color: isVerified
                                  ? context.semanticColors.success
                                  : theme.colorScheme.onSurfaceVariant,
                            ),
                            const SizedBox(width: AppSpacing.xxs),
                            // **Flexible, not bare.** A `Row` hands unbounded width to a
                            // non-flex child, so a longer state word — or the same word at
                            // 200% — overflowed by 38pt. The same defect `WN-097` found on
                            // the sign-in screen, in the same shape.
                            Flexible(
                              child: Text(
                                state,
                                style: theme.textTheme.bodyMedium?.copyWith(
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

/// One board-style settings section: a single quiet surface whose rows are separated by
/// dividers. Grouping related choices this way preserves the board's compact density
/// without turning each preference into another elevated card.
class _SettingsGroup extends StatelessWidget {
  const _SettingsGroup({super.key, required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) => QCard(
    padding: EdgeInsets.zero,
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        for (int index = 0; index < children.length; index++) ...<Widget>[
          if (index > 0) const Divider(height: AppSpacing.xs),
          children[index],
        ],
      ],
    ),
  );
}

class _NavigationRow extends StatelessWidget {
  const _NavigationRow({
    super.key,
    required this.icon,
    required this.title,
    required this.onTap,
    this.subtitle,
  });

  final String icon;
  final String title;
  final String? subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final bool stacked =
        MediaQuery.textScalerOf(context).scale(AppSpacing.md) >= AppSpacing.xl;
    final Widget text = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Text(
          title,
          style: theme.textTheme.titleMedium?.copyWith(
            fontWeight: FontWeight.w600,
          ),
        ),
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
    );
    final Widget end = QIcon(
      QIcons.next,
      color: theme.colorScheme.onSurfaceVariant,
    );

    return Semantics(
      button: true,
      label: subtitle == null ? title : '$title. $subtitle',
      excludeSemantics: true,
      child: QTapTarget(
        child: Material(
          type: MaterialType.transparency,
          child: InkWell(
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.all(AppSpacing.md),
              child: stacked
                  ? Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        _RowIcon(icon),
                        const SizedBox(height: AppSpacing.sm),
                        text,
                        const SizedBox(height: AppSpacing.sm),
                        end,
                      ],
                    )
                  : Row(
                      children: <Widget>[
                        _RowIcon(icon),
                        const SizedBox(width: AppSpacing.sm),
                        Expanded(child: text),
                        const SizedBox(width: AppSpacing.xs),
                        end,
                      ],
                    ),
            ),
          ),
        ),
      ),
    );
  }
}

/// The tinted plate behind a settings row's icon (`mock_settings.png`).
///
/// Its own widget so the profile avatar and every row share one shape, and so a future row
/// cannot quietly use a different corner radius.
class _RowIcon extends StatelessWidget {
  const _RowIcon(this.icon);

  final String icon;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return DecoratedBox(
      decoration: BoxDecoration(
        color: theme.colorScheme.primaryContainer,
        borderRadius: AppRadius.controlAll,
      ),
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.xs),
        child: QIcon(
          icon,
          size: AppSizing.iconMd,
          color: theme.colorScheme.primary,
        ),
      ),
    );
  }
}

class _SwitchRow extends StatelessWidget {
  const _SwitchRow({
    super.key,
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.value,
    required this.onChanged,
  });

  final String icon;
  final String title;
  final String subtitle;
  final bool value;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final bool stacked =
        MediaQuery.textScalerOf(context).scale(AppSpacing.md) >= AppSpacing.xl;
    final Widget control = Material(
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
    );
    final Widget stackedControl = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        ExcludeSemantics(
          child: Text(title, style: theme.textTheme.titleMedium),
        ),
        const SizedBox(height: AppSpacing.xxs),
        ExcludeSemantics(
          child: Text(
            subtitle,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
        ),
        Semantics(
          label: '$title. $subtitle',
          child: Material(
            type: MaterialType.transparency,
            child: SwitchListTile.adaptive(
              value: value,
              onChanged: onChanged,
              contentPadding: EdgeInsets.zero,
              title: const SizedBox.shrink(),
            ),
          ),
        ),
      ],
    );

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
      child: stacked
          ? Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                const SizedBox(height: AppSpacing.md),
                _RowIcon(icon),
                const SizedBox(height: AppSpacing.xs),
                stackedControl,
                const SizedBox(height: AppSpacing.xs),
              ],
            )
          : Row(
              crossAxisAlignment: CrossAxisAlignment.center,
              children: <Widget>[
                _RowIcon(icon),
                const SizedBox(width: AppSpacing.xs),
                Expanded(child: control),
              ],
            ),
    );
  }
}
