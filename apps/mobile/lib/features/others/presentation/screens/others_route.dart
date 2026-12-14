import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/a11y/feedback_service.dart';
import 'package:mobile/core/auth/sign_out_confirmation.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/text_scale/app_text_scale.dart';
import 'package:mobile/core/text_scale/text_scale_provider.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/account_deletion_flow.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/features/settings/presentation/widgets/compact_text_size_control.dart';
import 'package:mobile/features/settings/presentation/widgets/mfa_preference_tile.dart';

/// The Others tab (VD-26): the account card and the grouped menu that replaces the
/// Settings screen as the client's way into preferences, notifications, help and
/// sign-out. Every row opens an existing screen or setting.
class OthersRoute extends ConsumerWidget {
  const OthersRoute({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final UserProfile? profile = ref.watch(currentProfileProvider).value;
    return OthersScreen(
      name: profile?.name,
      email: profile?.email,
      isVerified: profile?.identityStatus.isVerified ?? false,
      textScale: ref.watch(textScaleControllerProvider),
      locale: ref.watch(localeControllerProvider),
      hapticEnabled: ref.watch(hapticEnabledProvider),
      soundEnabled: ref.watch(soundEnabledProvider),
      onHapticChanged: (bool on) =>
          ref.read(hapticEnabledProvider.notifier).set(enabled: on),
      onSoundChanged: (bool on) =>
          ref.read(soundEnabledProvider.notifier).set(enabled: on),
      onOpenProfile: () => context.push(AppRoutes.settingsProfile),
      onAppearance: () => context.push(AppRoutes.settingsAppearance),
      onLanguage: AppLocale.selectable.length < 2
          ? null
          : () => context.push(AppRoutes.settingsLanguage),
      onNotifications: () => context.go(AppRoutes.notifications),
      onDeleteAccount: () => confirmAndRequestDeletion(context, ref),
      onHelp: () => context.go(AppRoutes.help),
      onContact: () => context.go(
        Uri(
          path: AppRoutes.help,
          queryParameters: <String, String>{'from': AppRoutes.others},
        ).toString(),
      ),
      onLegal: () => context.push(AppRoutes.settingsLegal),
      onSignOut: () async {
        final bool signedOut = await confirmAndSignOut(context, ref);
        if (!signedOut) return;
        if (context.mounted) context.go(AppRoutes.login);
      },
    );
  }
}

class OthersScreen extends StatelessWidget {
  const OthersScreen({
    super.key,
    required this.name,
    required this.email,
    required this.isVerified,
    required this.textScale,
    required this.locale,
    required this.hapticEnabled,
    required this.soundEnabled,
    required this.onHapticChanged,
    required this.onSoundChanged,
    required this.onOpenProfile,
    required this.onAppearance,
    required this.onLanguage,
    required this.onNotifications,
    required this.onDeleteAccount,
    required this.onHelp,
    required this.onContact,
    required this.onLegal,
    required this.onSignOut,
  });

  final String? name;
  final String? email;
  final bool isVerified;
  final AppTextScale textScale;
  final Locale locale;
  final bool hapticEnabled;
  final bool soundEnabled;
  final ValueChanged<bool> onHapticChanged;
  final ValueChanged<bool> onSoundChanged;
  final VoidCallback onOpenProfile;
  final VoidCallback onAppearance;

  /// Null while only one language ships, as on Settings: the row then leads nowhere.
  final VoidCallback? onLanguage;
  final VoidCallback onNotifications;
  final VoidCallback onDeleteAccount;
  final VoidCallback onHelp;
  final VoidCallback onContact;
  final VoidCallback onLegal;
  final VoidCallback onSignOut;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return Material(
      color: theme.colorScheme.surface,
      child: SafeArea(
        bottom: false,
        child: ListView(
          key: const Key('others-scroll'),
          padding: AppLayout.behindBottomBar(
            context,
            const EdgeInsets.fromLTRB(
              AppSpacing.md,
              AppSpacing.md,
              AppSpacing.md,
              AppSpacing.xl,
            ),
          ),
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.only(right: AppSpacing.md),
              child: Semantics(
                header: true,
                child: Text(
                  l10n.othersTitle,
                  style: theme.textTheme.headlineMedium,
                ),
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            Padding(
              padding: const EdgeInsets.only(right: AppSpacing.md),
              child: _AccountCard(
                name: name ?? l10n.setProfileNameUnavailable,
                email: email,
                isVerified: isVerified,
                onTap: onOpenProfile,
              ),
            ),
            const SizedBox(height: _sectionGap),
            _Header(l10n.othersSectionAppearance),
            _MenuGroup(
              children: <Widget>[
                _MenuRow(
                  key: const Key('others-row-text-size'),
                  icon: Icons.format_size,
                  label: l10n.textSizeTitle,
                  value: _stepLabel(l10n, textScale),
                  onTap: () => _showTextSize(context),
                ),
                _MenuRow(
                  key: const Key('others-row-appearance'),
                  icon: Icons.brightness_6_outlined,
                  label: l10n.setAppearance,
                  value: l10n.setAppearanceLight,
                  onTap: onAppearance,
                ),
                _MenuRow(
                  key: const Key('others-row-language'),
                  icon: Icons.language,
                  label: l10n.setLanguage,
                  value: _languageName(l10n, locale),
                  onTap: onLanguage,
                  chevron: onLanguage != null,
                ),
              ],
            ),
            _Header(l10n.othersSectionSounds),
            _MenuGroup(
              children: <Widget>[
                _MenuRow(
                  key: const Key('others-row-vibration'),
                  icon: Icons.vibration,
                  label: l10n.setHaptics,
                  toggle: hapticEnabled,
                  onToggle: onHapticChanged,
                ),
                _MenuRow(
                  key: const Key('others-row-sounds'),
                  icon: Icons.volume_up_outlined,
                  label: l10n.setSounds,
                  toggle: soundEnabled,
                  onToggle: onSoundChanged,
                ),
              ],
            ),
            _Header(l10n.othersSectionNotifications),
            _MenuGroup(
              children: <Widget>[
                _MenuRow(
                  key: const Key('others-row-notifications'),
                  icon: Icons.notifications_outlined,
                  label: l10n.setNotifications,
                  onTap: onNotifications,
                ),
                _MenuRow(
                  key: const Key('others-row-mfa'),
                  icon: Icons.shield_outlined,
                  label: l10n.othersMfa,
                  onTap: () => _showMfa(context),
                ),
                _MenuRow(
                  key: const Key('others-row-delete-account'),
                  icon: Icons.delete_outline,
                  label: l10n.setRightDelete,
                  onTap: onDeleteAccount,
                ),
              ],
            ),
            _Header(l10n.othersSectionAbout),
            _MenuGroup(
              children: <Widget>[
                _MenuRow(
                  key: const Key('others-row-legal'),
                  icon: Icons.description_outlined,
                  label: l10n.setLegal,
                  onTap: onLegal,
                ),
                _MenuRow(
                  key: const Key('others-row-contact'),
                  icon: Icons.support_agent,
                  label: l10n.setContact,
                  onTap: onContact,
                ),
              ],
            ),
            _MenuGroup(
              children: <Widget>[
                _MenuRow(
                  key: const Key('others-row-help'),
                  icon: Icons.help_outline,
                  label: l10n.othersHelpMe,
                  onTap: onHelp,
                ),
                _MenuRow(
                  key: const Key('others-row-sign-out'),
                  icon: Icons.logout,
                  label: l10n.setSignOut,
                  destructive: true,
                  chevron: false,
                  onTap: onSignOut,
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  void _showTextSize(BuildContext context) {
    final AppL10n l10n = context.l10n;
    showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      builder: (BuildContext sheet) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(
            AppSpacing.md,
            0,
            AppSpacing.md,
            AppSpacing.lg,
          ),
          child: CompactTextSizeControl(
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
        ),
      ),
    );
  }

  /// MFA is the existing email-code-at-sign-in switch, which lived on Settings.
  void _showMfa(BuildContext context) {
    showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      builder: (BuildContext sheet) => const SafeArea(
        child: Padding(
          padding: EdgeInsets.fromLTRB(
            AppSpacing.md,
            0,
            AppSpacing.md,
            AppSpacing.lg,
          ),
          child: MfaPreferenceTile(),
        ),
      ),
    );
  }
}

String _stepLabel(AppL10n l10n, AppTextScale scale) => switch (scale) {
  AppTextScale.normal => l10n.textSizeStepNormal,
  AppTextScale.large => l10n.textSizeStepLarge,
  AppTextScale.larger => l10n.textSizeStepLarger,
  AppTextScale.largest => l10n.textSizeStepLargest,
  AppTextScale.maximum => l10n.textSizeStepMaximum,
};

String _languageName(AppL10n l10n, Locale locale) =>
    switch (AppLocale.tag(locale)) {
      'en' => l10n.localeNameEnglish,
      final String tag => tag,
    };

class _AccountCard extends StatelessWidget {
  const _AccountCard({
    required this.name,
    required this.email,
    required this.isVerified,
    required this.onTap,
  });

  final String name;
  final String? email;
  final bool isVerified;
  final VoidCallback onTap;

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
    final String initials = _initials;
    return Semantics(
      button: true,
      label: <String?>[
        name,
        email,
        if (isVerified) l10n.othersVerified,
      ].whereType<String>().join(', '),
      excludeSemantics: true,
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: AppPalette.white,
          borderRadius: BorderRadius.circular(16),
          boxShadow: <BoxShadow>[
            BoxShadow(
              color: AppPalette.navy.withValues(alpha: 0.08),
              blurRadius: 16,
              offset: const Offset(0, 4),
            ),
          ],
        ),
        child: Material(
          type: MaterialType.transparency,
          child: InkWell(
            key: const Key('others-account-card'),
            borderRadius: BorderRadius.circular(16),
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.all(AppSpacing.md),
              child: Row(
                children: <Widget>[
                  CircleAvatar(
                    radius: 26,
                    backgroundColor: AppPalette.lightBlue,
                    child: initials.isEmpty
                        ? const Icon(
                            Icons.person_outline,
                            color: AppPalette.navy,
                          )
                        : Text(
                            initials,
                            style: theme.textTheme.titleMedium?.copyWith(
                              color: AppPalette.navy,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                  ),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Row(
                          children: <Widget>[
                            Flexible(
                              child: Text(
                                name,
                                style: theme.textTheme.titleMedium?.copyWith(
                                  color: AppPalette.navy,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                            if (isVerified) ...<Widget>[
                              const SizedBox(width: AppSpacing.xs),
                              Container(
                                key: const Key('others-verified-chip'),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 6,
                                  vertical: 2,
                                ),
                                decoration: BoxDecoration(
                                  color: AppSemanticColors.successContainer,
                                  borderRadius: BorderRadius.circular(999),
                                ),
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: <Widget>[
                                    const Icon(
                                      Icons.check_circle,
                                      size: 12,
                                      color: AppSemanticColors.success,
                                    ),
                                    const SizedBox(width: 3),
                                    Text(
                                      l10n.othersVerified,
                                      style: theme.textTheme.labelSmall
                                          ?.copyWith(
                                            fontSize: 11,
                                            color: AppSemanticColors.success,
                                            fontWeight: FontWeight.w600,
                                          ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ],
                        ),
                        if (email case final String address) ...<Widget>[
                          const SizedBox(height: 2),
                          Text(
                            address,
                            style: theme.textTheme.bodySmall?.copyWith(
                              color: AppSemanticColors.disabledForeground,
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                  const Icon(Icons.chevron_right, color: AppPalette.navy),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header(this.text);

  final String text;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.xs),
      child: Semantics(
        header: true,
        child: Text(
          text.toUpperCase(),
          style: theme.textTheme.labelSmall?.copyWith(
            color: AppSemanticColors.disabledForeground,
            letterSpacing: 0.8,
            fontWeight: FontWeight.w600,
          ),
        ),
      ),
    );
  }
}

class _MenuGroup extends StatelessWidget {
  const _MenuGroup({required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    // iOS Settings style: the section's rows share one rounded white card, inset from
    // the card's left edge, with the dividers running to its right edge. The last row
    // has no divider.
    final List<Widget> rows = <Widget>[
      for (int i = 0; i < children.length; i++)
        if (children[i] case final _MenuRow row)
          row._withDivider(i < children.length - 1)
        else
          children[i],
    ];
    return Padding(
      padding: const EdgeInsets.only(bottom: _sectionGap),
      child: Container(
        key: const Key('others-card'),
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(
          color: AppPalette.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: AppPalette.navy.withValues(alpha: 0.08)),
          boxShadow: <BoxShadow>[
            BoxShadow(
              color: AppPalette.navy.withValues(alpha: 0.05),
              blurRadius: 10,
              offset: const Offset(0, 2),
            ),
          ],
        ),
        padding: const EdgeInsets.only(left: AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: rows,
        ),
      ),
    );
  }
}

/// Gap between one card's end and the next category header (VD-26 round 2).
const double _sectionGap = 26;

/// Where a row's label starts: the icon, the gap after it, and the list's left padding
/// is outside. The divider starts at the label.
const double _iconBox = 24;
const double _iconGap = AppSpacing.md;
const double _labelInset = _iconBox + _iconGap;

class _MenuRow extends StatelessWidget {
  const _MenuRow({
    super.key,
    required this.icon,
    required this.label,
    this.value,
    this.onTap,
    this.toggle,
    this.onToggle,
    this.chevron = true,
    this.destructive = false,
    this.showDivider = true,
  });

  /// False on the last row of a card.
  final bool showDivider;

  _MenuRow _withDivider(bool show) => _MenuRow(
    key: key,
    icon: icon,
    label: label,
    value: value,
    onTap: onTap,
    toggle: toggle,
    onToggle: onToggle,
    chevron: chevron,
    destructive: destructive,
    showDivider: show,
  );

  final IconData icon;
  final String label;
  final String? value;
  final VoidCallback? onTap;
  final bool? toggle;
  final ValueChanged<bool>? onToggle;
  final bool chevron;
  final bool destructive;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final Color colour = destructive
        ? AppPalette.accentRed
        : (theme.brightness == Brightness.dark
              ? theme.colorScheme.onSurface
              : AppPalette.navy);
    final bool isToggle = toggle != null;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        InkWell(
          onTap: isToggle ? () => onToggle?.call(!toggle!) : onTap,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 52),
            child: Padding(
              padding: const EdgeInsets.only(right: AppSpacing.md),
              child: Row(
                children: <Widget>[
                  SizedBox(
                    width: _iconBox,
                    child: Icon(icon, size: 22, color: colour),
                  ),
                  const SizedBox(width: _iconGap),
                  Expanded(
                    child: Text(
                      label,
                      style: theme.textTheme.bodyLarge?.copyWith(color: colour),
                    ),
                  ),
                  if (value case final String v) ...<Widget>[
                    const SizedBox(width: AppSpacing.xs),
                    Text(
                      v,
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: AppSemanticColors.disabledForeground,
                      ),
                    ),
                  ],
                  if (isToggle)
                    Switch.adaptive(value: toggle!, onChanged: onToggle)
                  else if (chevron && onTap != null)
                    Icon(
                      Icons.chevron_right,
                      color: AppPalette.navy.withValues(alpha: 0.6),
                    ),
                ],
              ),
            ),
          ),
        ),
        if (showDivider)
          Padding(
            // Starts exactly where the label text starts, runs to the card's right edge.
            padding: const EdgeInsets.only(left: _labelInset),
            child: Container(
              key: const Key('others-divider'),
              height: 1,
              color: AppPalette.navy.withValues(alpha: 0.09),
            ),
          ),
      ],
    );
  }
}
