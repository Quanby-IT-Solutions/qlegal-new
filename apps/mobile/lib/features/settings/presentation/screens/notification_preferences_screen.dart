import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/presentation/widgets/notification_pre_prompt.dart';
import 'package:mobile/features/notifications/presentation/widgets/notifications_blocked_notice.dart';
import 'package:mobile/features/settings/presentation/widgets/compact_settings_switch.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Notification preferences (SET-1, FR-SET-03; NOT-1 owns the rules).
///
/// **Drives NOT-1's `NotificationPreferences` and holds no rules of its own.** The ticket
/// puts the preference API in NOT-1 and the screen in SET-1 precisely so the delivery
/// decision and the settings screen cannot drift apart — quiet hours are evaluated where
/// the message arrives, not here.
class NotificationPreferencesScreen extends StatelessWidget {
  const NotificationPreferencesScreen({
    super.key,
    required this.preferences,
    required this.onCategoryChanged,
    required this.onQuietHoursChanged,
    required this.onOverrideChanged,
    required this.onBack,
    this.prePromptCategory,
    this.onAllowNotifications,
    this.onDeclineNotifications,
    this.onOpenNotificationSettings,
  });

  final NotificationPreferences preferences;

  /// The category the user just switched on, while the OS has never been asked (NTF-3,
  /// FR-NOT-02). When set, the pre-prompt is shown under the switches, naming it; null
  /// otherwise. Whether to ask is the route's decision, not this screen's.
  final NotificationCategory? prePromptCategory;
  final VoidCallback? onAllowNotifications;
  final VoidCallback? onDeclineNotifications;

  /// Non-null when the phone is refusing this app's notifications (NTF-4). Draws the
  /// blocked notice **above** the switches: they are inert while the OS refuses, and the
  /// user should learn that before flipping them.
  final VoidCallback? onOpenNotificationSettings;
  final void Function(NotificationCategory category, bool on) onCategoryChanged;
  final void Function(QuietHours? quietHours) onQuietHoursChanged;
  final ValueChanged<bool> onOverrideChanged;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final QuietHours? quiet = preferences.quietHours;
    final bool stacked = MediaQuery.textScalerOf(context).scale(1) > 1.3;
    final Widget categoryGroup = QCard(
      key: const Key('notification-category-group'),
      padding: EdgeInsets.zero,
      child: Column(
        children: <Widget>[
          for (
            int index = 0;
            index < NotificationCategory.values.length;
            index++
          ) ...<Widget>[
            if (index > 0) const Divider(height: AppSpacing.xs),
            Padding(
              key: Key(
                'notification-category-${NotificationCategory.values[index].name}',
              ),
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
              child: _PreferenceSwitch(
                title: NotificationCategory.values[index].labelOf(l10n),
                value: preferences.allows(NotificationCategory.values[index]),
                onChanged: (bool on) =>
                    onCategoryChanged(NotificationCategory.values[index], on),
                stacked: stacked,
              ),
            ),
          ],
        ],
      ),
    );

    return QAnalyticsStep(
      flow: 'settings',
      step: 'notification_preferences',
      index: 1,
      count: 1,
      child: Material(
        key: const Key('settings-detail-viewport'),
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: SingleChildScrollView(
            key: const Key('settings-detail-scroll'),
            padding: AppLayout.pagePadding,
            child: QReadableWidth(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  QBackControl(label: l10n.commonBack, onPressed: onBack),
                  const SizedBox(height: AppSpacing.xs),
                  Semantics(
                    key: const Key('settings-detail-header'),
                    header: true,
                    child: Text(
                      l10n.setNotifications,
                      style: stacked
                          ? theme.textTheme.titleLarge
                          : theme.textTheme.headlineMedium,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Text(
                    l10n.notPrePromptBody,
                    style: theme.textTheme.bodyMedium,
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  if (onOpenNotificationSettings != null) ...<Widget>[
                    NotificationsBlockedNotice(
                      onOpenSettings: onOpenNotificationSettings!,
                    ),
                    const SizedBox(height: AppSpacing.md),
                  ],
                  categoryGroup,
                  if (prePromptCategory != null) ...<Widget>[
                    const SizedBox(height: AppSpacing.md),
                    NotificationPrePrompt(
                      key: const Key('notification-preferences-pre-prompt'),
                      moment: PermissionMoment.preferenceEnabled,
                      rationale: prePromptCategory,
                      onAllow: onAllowNotifications ?? () {},
                      onDecline: onDeclineNotifications ?? () {},
                    ),
                  ],
                  // No "Quiet hours" divider here (`NPH-UI-4`): the switch just below
                  // carries the same words, so the screen said it twice in a row.
                  const SizedBox(height: AppSpacing.md),
                  Text(
                    l10n.notQuietHoursRange(
                      (quiet ?? QuietHours.nightly).describeFrom(),
                      (quiet ?? QuietHours.nightly).describeTo(),
                    ),
                    style: theme.textTheme.bodyMedium,
                  ),
                  const SizedBox(height: AppSpacing.xl),
                  QCard(
                    key: const Key('notification-quiet-hours-group'),
                    padding: EdgeInsets.zero,
                    child: Material(
                      type: MaterialType.transparency,
                      child: _PreferenceSwitch(
                        value: quiet != null,
                        // The app proposes 9pm–7am rather than opening a time picker
                        // first: a senior user who wants quiet nights should not have to
                        // set two times to find out what the feature does.
                        onChanged: (bool on) =>
                            onQuietHoursChanged(on ? QuietHours.nightly : null),
                        title: l10n.notQuietHours,
                        stacked: stacked,
                      ),
                    ),
                  ),
                  if (quiet != null) ...<Widget>[
                    // No "Continue" cue above the override (`NPH-UI-4`): it read like a
                    // button and did nothing when tapped.
                    const SizedBox(height: AppSpacing.md),
                    QCard(
                      key: const Key('notification-quiet-hours-override-group'),
                      padding: EdgeInsets.zero,
                      child: Material(
                        type: MaterialType.transparency,
                        child: _PreferenceSwitch(
                          title: l10n.notQuietHoursOverride,
                          value: preferences.allowTimeCriticalOverride,
                          onChanged: onOverrideChanged,
                          stacked: stacked,
                        ),
                      ),
                    ),
                  ],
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

class _PreferenceSwitch extends StatelessWidget {
  const _PreferenceSwitch({
    required this.title,
    required this.value,
    required this.onChanged,
    required this.stacked,
  });

  final String title;
  final bool value;
  final ValueChanged<bool> onChanged;
  final bool stacked;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final Widget tile = Material(
      type: MaterialType.transparency,
      child: stacked
          ? SwitchListTile.adaptive(
              value: value,
              onChanged: onChanged,
              contentPadding: EdgeInsets.zero,
              title: const SizedBox.shrink(),
            )
          : CompactSettingsSwitch(
              title: title,
              value: value,
              onChanged: onChanged,
            ),
    );

    Widget accessible(Widget child) => Semantics(
      label: title,
      toggled: value,
      enabled: true,
      onTap: () => onChanged(!value),
      child: ExcludeSemantics(child: child),
    );

    if (!stacked) return tile;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        ExcludeSemantics(
          child: Text(title, style: theme.textTheme.titleMedium),
        ),
        accessible(tile),
      ],
    );
  }
}
