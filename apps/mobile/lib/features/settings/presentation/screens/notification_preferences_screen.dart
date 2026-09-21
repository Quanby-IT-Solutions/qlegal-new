import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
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

    return QAnalyticsStep(
      flow: 'settings',
      step: 'notification_preferences',
      index: 1,
      count: 1,
      child: Material(
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: SingleChildScrollView(
            padding: AppLayout.pagePadding,
            child: QReadableWidth(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  QBackControl(label: l10n.commonBack, onPressed: onBack),
                  const SizedBox(height: AppSpacing.xs),
                  Semantics(
                    header: true,
                    child: Text(
                      l10n.setNotifications,
                      style: theme.textTheme.headlineMedium,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Text(
                    l10n.notPrePromptBody,
                    style: theme.textTheme.bodyMedium,
                  ),
                  const SizedBox(height: AppSpacing.md),

                  for (final NotificationCategory category
                      in NotificationCategory.values)
                    Padding(
                      padding: const EdgeInsets.only(bottom: AppSpacing.xs),
                      child: QCard(
                        child: Material(
                          type: MaterialType.transparency,
                          child: SwitchListTile.adaptive(
                            value: preferences.allows(category),
                            onChanged: (bool on) =>
                                onCategoryChanged(category, on),
                            contentPadding: EdgeInsets.zero,
                            title: Text(
                              category.labelOf(l10n),
                              style: theme.textTheme.titleMedium,
                            ),
                          ),
                        ),
                      ),
                    ),

                  const SizedBox(height: AppSpacing.md),
                  Semantics(
                    header: true,
                    child: Text(
                      l10n.notQuietHours,
                      style: theme.textTheme.titleMedium,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  QCard(
                    child: Material(
                      type: MaterialType.transparency,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          SwitchListTile.adaptive(
                            value: quiet != null,
                            // The app proposes 9pm–7am rather than opening a time picker
                            // first: a senior user who wants quiet nights should not have to
                            // set two times to find out what the feature does. Editing the
                            // window is a later refinement; switching it on is the decision.
                            onChanged: (bool on) => onQuietHoursChanged(
                              on ? QuietHours.nightly : null,
                            ),
                            contentPadding: EdgeInsets.zero,
                            title: Text(
                              l10n.notQuietHours,
                              style: theme.textTheme.titleMedium,
                            ),
                            subtitle: quiet == null
                                ? null
                                : Text(
                                    l10n.notQuietHoursRange(
                                      quiet.describeFrom(),
                                      quiet.describeTo(),
                                    ),
                                    style: theme.textTheme.bodyMedium,
                                  ),
                          ),
                          if (quiet != null) ...<Widget>[
                            const Divider(),
                            // FR-NOT-05's single permitted override, stated where the user
                            // sets quiet hours rather than discovered at ten at night.
                            SwitchListTile.adaptive(
                              value: preferences.allowTimeCriticalOverride,
                              onChanged: onOverrideChanged,
                              contentPadding: EdgeInsets.zero,
                              title: Text(
                                l10n.notQuietHoursOverride,
                                style: theme.textTheme.bodyMedium,
                              ),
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
    );
  }
}
