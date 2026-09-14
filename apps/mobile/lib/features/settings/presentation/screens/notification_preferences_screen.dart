import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/settings/presentation/widgets/settings_viewport_chapter.dart';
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
  });

  final NotificationPreferences preferences;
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
          child: LayoutBuilder(
            builder: (BuildContext context, BoxConstraints constraints) => SingleChildScrollView(
              key: const Key('settings-detail-scroll'),
              padding: AppLayout.pagePadding,
              child: QReadableWidth(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    SettingsViewportChapter(
                      minHeight: constraints.maxHeight - AppSpacing.md,
                      continuationLabel: stacked
                          ? NotificationCategory.values.first.labelOf(l10n)
                          : l10n.notQuietHours,
                      continuationKey: const Key('notification-continuation'),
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
                        if (!stacked) ...<Widget>[
                          const SizedBox(height: AppSpacing.xs),
                          Text(
                            l10n.notPrePromptBody,
                            style: theme.textTheme.bodyMedium,
                          ),
                          const SizedBox(height: AppSpacing.md),
                          categoryGroup,
                        ],
                      ],
                    ),
                    if (stacked) ...<Widget>[
                      Text(
                        l10n.notPrePromptBody,
                        style: theme.textTheme.bodyMedium,
                      ),
                      const SizedBox(height: AppSpacing.md),
                      categoryGroup,
                      const SizedBox(height: AppSpacing.md),
                    ],
                    Semantics(
                      header: true,
                      child: Text(
                        l10n.notQuietHours,
                        style: theme.textTheme.titleMedium,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    QCard(
                      key: const Key('notification-quiet-hours-group'),
                      child: Material(
                        type: MaterialType.transparency,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            _PreferenceSwitch(
                              value: quiet != null,
                              // The app proposes 9pm–7am rather than opening a time picker
                              // first: a senior user who wants quiet nights should not have to
                              // set two times to find out what the feature does. Editing the
                              // window is a later refinement; switching it on is the decision.
                              onChanged: (bool on) => onQuietHoursChanged(
                                on ? QuietHours.nightly : null,
                              ),
                              title: l10n.notQuietHours,
                              subtitle: quiet == null
                                  ? null
                                  : l10n.notQuietHoursRange(
                                      quiet.describeFrom(),
                                      quiet.describeTo(),
                                    ),
                              stacked: stacked,
                            ),
                            if (quiet != null) ...<Widget>[
                              const Divider(),
                              // FR-NOT-05's single permitted override, stated where the user
                              // sets quiet hours rather than discovered at ten at night.
                              _PreferenceSwitch(
                                value: preferences.allowTimeCriticalOverride,
                                onChanged: onOverrideChanged,
                                title: l10n.notQuietHoursOverride,
                                stacked: stacked,
                              ),
                            ],
                          ],
                        ),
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

class _PreferenceSwitch extends StatelessWidget {
  const _PreferenceSwitch({
    required this.title,
    required this.value,
    required this.onChanged,
    required this.stacked,
    this.subtitle,
  });

  final String title;
  final String? subtitle;
  final bool value;
  final ValueChanged<bool> onChanged;
  final bool stacked;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final Widget tile = Material(
      type: MaterialType.transparency,
      child: SwitchListTile.adaptive(
        value: value,
        onChanged: onChanged,
        contentPadding: EdgeInsets.zero,
        title: stacked
            ? const SizedBox.shrink()
            : Text(title, style: theme.textTheme.titleMedium),
        subtitle: stacked && subtitle != null
            ? null
            : subtitle == null
            ? null
            : Text(subtitle!, style: theme.textTheme.bodyMedium),
      ),
    );

    Widget accessible(Widget child) => Semantics(
      label: subtitle == null ? title : '$title. $subtitle',
      toggled: value,
      enabled: true,
      onTap: () => onChanged(!value),
      child: ExcludeSemantics(child: child),
    );

    if (!stacked) return accessible(tile);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        ExcludeSemantics(
          child: Text(title, style: theme.textTheme.titleMedium),
        ),
        if (subtitle != null) ...<Widget>[
          const SizedBox(height: AppSpacing.xxs),
          ExcludeSemantics(
            child: Text(subtitle!, style: theme.textTheme.bodyMedium),
          ),
        ],
        accessible(tile),
      ],
    );
  }
}
