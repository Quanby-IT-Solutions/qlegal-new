import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/presentation/widgets/notification_pre_prompt.dart';
import 'package:mobile/features/notifications/presentation/widgets/notifications_blocked_notice.dart';
import 'package:mobile/features/settings/presentation/widgets/compact_settings_switch.dart';
import 'package:mobile/features/settings/presentation/widgets/settings_group.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';
import 'package:mobile/core/a11y/semantics_defaults.dart';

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
    final Widget categoryGroup = GuardedSoftCard(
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
            // The bottom inset as end padding, as Settings has had since MQA-2 F4: the help
            // pill is drawn over pushed screens, and at 200% it covered the last control
            // with no scroll left to clear it (MQA-9, 10/29).
            padding:
                AppLayout.pagePadding +
                EdgeInsets.only(bottom: MediaQuery.paddingOf(context).bottom),
            child: QReadableWidth(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  QBackControl(label: l10n.commonBack, onPressed: onBack),
                  const SizedBox(height: AppSpacing.xs),
                  // Shrinks only when the word is wider than the page: at 310% it
                  // broke as "Notification" / "s" (NTF-19 row 22, as the centre did).
                  Semantics(
                    key: const Key('settings-detail-header'),
                    header: true,
                    child: FittedBox(
                      fit: BoxFit.scaleDown,
                      alignment: AlignmentDirectional.centerStart,
                      child: Text(
                        l10n.setNotifications,
                        maxLines: 1,
                        style: stacked
                            ? theme.textTheme.titleLarge
                            : theme.textTheme.headlineMedium,
                      ),
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  // NTF-16: the screen's own description. It used the pre-prompt's body,
                  // which is consent copy, and it now also says plainly what is
                  // delivered today (NTF-1: in-app only until push is set up).
                  Text(
                    l10n.setNotificationsIntro,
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
                  GuardedSoftCard(
                    key: const Key('notification-quiet-hours-group'),
                    // Stacked (large text), the switch has no inset of its own and the
                    // title ran flush to the card's edge (MQA-9, 10/29); the categories
                    // above get the same inset from their own Padding.
                    padding: stacked ? _stackedInset : EdgeInsets.zero,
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
                  // NTF-6: the window is described only while it is in force, and directly
                  // under its switch. Off, the screen states nothing: a sentence about a
                  // window that is not set read as a rule the app was applying.
                  if (quiet != null) ...<Widget>[
                    const SizedBox(height: AppSpacing.sm),
                    Text(
                      key: const Key('notification-quiet-hours-range'),
                      l10n.notQuietHoursRange(
                        quiet.describeFrom(),
                        quiet.describeTo(),
                      ),
                      style: theme.textTheme.bodyMedium,
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    _QuietHoursTimes(
                      key: const Key('notification-quiet-hours-times'),
                      quietHours: quiet,
                      onChanged: onQuietHoursChanged,
                      stacked: stacked,
                    ),
                    // No "Continue" cue above the override (`NPH-UI-4`): it read like a
                    // button and did nothing when tapped.
                    const SizedBox(height: AppSpacing.md),
                    GuardedSoftCard(
                      key: const Key('notification-quiet-hours-override-group'),
                      padding: stacked ? _stackedInset : EdgeInsets.zero,
                      child: Material(
                        type: MaterialType.transparency,
                        // NTF-16: a short label, with the sentence it used to be
                        // labelled with as its subtitle.
                        child: _PreferenceSwitch(
                          title: l10n.notQuietHoursOverrideLabel,
                          subtitle: l10n.notQuietHoursOverride,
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

/// The "From" and "To" rows that make the quiet-hours window editable (NTF-6, FR-NOT-05).
///
/// Each row opens the platform time picker and writes the new window straight back through
/// `onQuietHoursChanged`, so persistence stays with the preferences controller. Crossing
/// midnight is the normal case and needs no handling here; `QuietHours.contains` owns the
/// wrap. The one value refused is `from == to`: the domain treats it as silencing nothing,
/// and a user who picked it would read it as silencing everything.
/// The horizontal inset a stacked switch row needs inside a card with no padding.
const EdgeInsets _stackedInset = EdgeInsets.symmetric(
  horizontal: AppSpacing.md,
);

class _QuietHoursTimes extends StatefulWidget {
  const _QuietHoursTimes({
    super.key,
    required this.quietHours,
    required this.onChanged,
    required this.stacked,
  });

  final QuietHours quietHours;
  final void Function(QuietHours? quietHours) onChanged;
  final bool stacked;

  @override
  State<_QuietHoursTimes> createState() => _QuietHoursTimesState();
}

class _QuietHoursTimesState extends State<_QuietHoursTimes> {
  bool _refusedSameTime = false;

  Future<void> _pick({required bool from}) async {
    final AppL10n l10n = context.l10n;
    final QuietHours current = widget.quietHours;
    final int minute = from ? current.fromMinute : current.toMinute;
    final TimeOfDay? picked = await showTimePicker(
      context: context,
      initialTime: TimeOfDay(hour: minute ~/ 60, minute: minute % 60),
      helpText: from ? l10n.notQuietHoursFrom : l10n.notQuietHoursTo,
      // NFR-LOC-02: the screen states the window in 12-hour time, so the picker does too,
      // whatever the handset's own 24-hour setting.
      builder: (BuildContext context, Widget? child) => MediaQuery(
        data: MediaQuery.of(context).copyWith(alwaysUse24HourFormat: false),
        child: child!,
      ),
    );
    if (picked == null || !mounted) return;
    final int pickedMinute = picked.hour * 60 + picked.minute;
    final QuietHours next = from
        ? QuietHours(fromMinute: pickedMinute, toMinute: current.toMinute)
        : QuietHours(fromMinute: current.fromMinute, toMinute: pickedMinute);
    setState(() => _refusedSameTime = next.isEmpty);
    if (next.isEmpty) return;
    widget.onChanged(next);
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        GuardedSoftCard(
          padding: EdgeInsets.zero,
          child: Material(
            type: MaterialType.transparency,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                _TimeRow(
                  key: const Key('notification-quiet-hours-from'),
                  label: l10n.notQuietHoursFrom,
                  time: widget.quietHours.describeFrom(),
                  stacked: widget.stacked,
                  onTap: () => _pick(from: true),
                ),
                const Divider(height: AppSpacing.xs),
                _TimeRow(
                  key: const Key('notification-quiet-hours-to'),
                  label: l10n.notQuietHoursTo,
                  time: widget.quietHours.describeTo(),
                  stacked: widget.stacked,
                  onTap: () => _pick(from: false),
                ),
              ],
            ),
          ),
        ),
        if (_refusedSameTime) ...<Widget>[
          const SizedBox(height: AppSpacing.xs),
          Semantics(
            liveRegion: true,
            child: Text(
              key: const Key('notification-quiet-hours-same-time'),
              l10n.notQuietHoursSameTime,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.error,
              ),
            ),
          ),
        ],
      ],
    );
  }
}

class _TimeRow extends StatelessWidget {
  const _TimeRow({
    super.key,
    required this.label,
    required this.time,
    required this.stacked,
    required this.onTap,
  });

  final String label;
  final String time;
  final bool stacked;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final Text labelText = Text(label, style: theme.textTheme.titleMedium);
    final Text timeText = Text(
      time,
      style: theme.textTheme.titleMedium?.copyWith(
        color: theme.colorScheme.primary,
      ),
    );
    return Semantics(
      button: true,
      label: label,
      value: time,
      onTap: onTap,
      child: ExcludeSemantics(
        child: InkWell(
          onTap: onTap,
          child: ConstrainedBox(
            constraints: const BoxConstraints(
              minHeight: kMinInteractiveDimension,
            ),
            child: Padding(
              padding: const EdgeInsets.symmetric(
                horizontal: AppSpacing.md,
                vertical: AppSpacing.xs,
              ),
              // At large text the label and the time stack, as the switches do, so
              // "9:00 PM" never has to share a line it cannot fit on.
              child: stacked
                  ? Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: <Widget>[labelText, timeText],
                    )
                  : Row(
                      children: <Widget>[
                        Expanded(child: labelText),
                        const SizedBox(width: AppSpacing.sm),
                        timeText,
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
    this.subtitle,
  });

  final String title;

  /// A supporting sentence under the title, spoken after it ("title. subtitle").
  final String? subtitle;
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
              subtitle: subtitle,
              value: value,
              onChanged: onChanged,
            ),
    );

    // The label merges onto the switch's own node rather than replacing it, so the
    // switch's tap handler still sends the event TalkBack reads the new state from
    // (see CompactSettingsSwitch).
    Widget accessible(Widget child) => MergeSemantics(
      child: Semantics(
        label: QSemantics.spoken(<String?>[title, subtitle]),
        child: child,
      ),
    );

    if (!stacked) return tile;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        ExcludeSemantics(
          // NTF-22: "Your documents" broke as "document" / "s" at 310% on iOS.
          child: QWordSafeText(title, style: theme.textTheme.titleMedium),
        ),
        if (subtitle != null)
          ExcludeSemantics(
            child: Text(
              subtitle!,
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ),
        accessible(tile),
      ],
    );
  }
}
