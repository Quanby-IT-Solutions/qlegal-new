import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/presentation/widgets/notification_pre_prompt.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Annex A-2 screen 11 — the notification centre (NOT-1, FR-NOT-04).
class NotificationCentreScreen extends StatelessWidget {
  const NotificationCentreScreen({
    super.key,
    required this.inbox,
    required this.onOpen,
    required this.onMarkAllRead,
    required this.now,
    this.onRefresh,
    this.prePromptMoment,
    this.onAllowNotifications,
    this.onDeclineNotifications,
    this.isPushUnavailable = false,
  }) : assert(
         prePromptMoment == null ||
             (onAllowNotifications != null && onDeclineNotifications != null),
         'FR-NOT-02: a pre-prompt with no answers is a notice, not a choice.',
       );

  /// Fetches the inbox again (`WN-183`).
  final Future<void> Function()? onRefresh;

  final NotificationInbox inbox;

  /// Tapping a row. Marks it read and follows its deep link (FR-NOT-03, FR-NOT-04).
  final void Function(AppNotification notification) onOpen;

  final VoidCallback onMarkAllRead;

  /// Injected so the today/earlier split is testable and so every row on screen agrees
  /// about what "today" is — reading the clock per row can straddle midnight.
  final DateTime now;

  /// Non-null when the pre-prompt may be shown here (FR-NOT-02).
  final PermissionMoment? prePromptMoment;
  final VoidCallback? onAllowNotifications;
  final VoidCallback? onDeclineNotifications;

  /// Whether push has no transport at all (INT-08).
  final bool isPushUnavailable;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final List<AppNotification> today = inbox.today(now);
    final List<AppNotification> earlier = inbox.earlier(now);

    return QAnalyticsStep(
      flow: 'notifications',
      step: 'notification_centre',
      index: 1,
      count: 1,
      child: Material(
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: QRefreshable(
            onRefresh: onRefresh ?? () async {},
            // A `ListView`, never a `SingleChildScrollView` — see `QRefreshable`'s doc
            // comment for why (`WN-183` follow-up, the iOS refresh-jitter fix).
            child: ListView(
              // Always scrollable, or a short list cannot be pulled.
              physics: const AlwaysScrollableScrollPhysics(),
              padding: AppLayout.pagePadding,
              // See `QRefreshable.unboundedCacheExtent` — without it a control below the
              // fold can drop out of the semantics tree (SF-03).
              scrollCacheExtent: QRefreshable.unboundedCacheExtent,
              // One opaque page child, not an itemised list — see `QRefreshable`'s doc
              // comment for what leaving indexing on does to the semantics tree.
              addSemanticIndexes: false,
              children: <Widget>[
                QReadableWidth(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          Expanded(
                            child: Semantics(
                              header: true,
                              child: Text(
                                l10n.notCentreTitle,
                                style: theme.textTheme.headlineMedium,
                              ),
                            ),
                          ),
                          // "Mark all as read" appears only when something is unread. Annex A-2
                          // draws it always, but a control that provably does nothing is worse
                          // than an absent one: a user taps it, nothing changes, and the app
                          // looks broken. Divergence recorded in WN-052.
                          if (inbox.unreadCount > 0)
                            // `Flexible`, not a bare child: at 200% "Mark all as read" is wider
                            // than the space left beside the heading, and an unconstrained
                            // button overflows the row by 29px rather than wrapping its label.
                            // Found by the 200% pass, not by looking at it (SF-03).
                            Flexible(
                              child: QTapTarget(
                                child: TextButton(
                                  onPressed: onMarkAllRead,
                                  child: Text(l10n.notMarkAllRead),
                                ),
                              ),
                            ),
                        ],
                      ),
                      const SizedBox(height: AppSpacing.md),

                      if (prePromptMoment != null) ...<Widget>[
                        NotificationPrePrompt(
                          moment: prePromptMoment!,
                          onAllow: onAllowNotifications!,
                          onDecline: onDeclineNotifications!,
                        ),
                        const SizedBox(height: AppSpacing.md),
                      ],

                      if (isPushUnavailable) ...<Widget>[
                        QGuidanceSlot(
                          title: l10n.notUnavailableTitle,
                          message: l10n.notUnavailableBody,
                        ),
                        const SizedBox(height: AppSpacing.md),
                      ],

                      if (inbox.isEmpty)
                        QGuidanceSlot(
                          title: l10n.notEmptyTitle,
                          message: l10n.notEmptyBody,
                        )
                      else ...<Widget>[
                        if (today.isNotEmpty)
                          _Section(
                            title: l10n.notSectionToday,
                            notifications: today,
                            now: now,
                            onOpen: onOpen,
                          ),
                        if (earlier.isNotEmpty)
                          _Section(
                            title: l10n.notSectionEarlier,
                            notifications: earlier,
                            now: now,
                            onOpen: onOpen,
                          ),
                      ],
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _Section extends StatelessWidget {
  const _Section({
    required this.title,
    required this.notifications,
    required this.now,
    required this.onOpen,
  });

  final String title;
  final List<AppNotification> notifications;
  final DateTime now;
  final void Function(AppNotification) onOpen;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Semantics(
          header: true,
          child: Text(title, style: theme.textTheme.titleMedium),
        ),
        const SizedBox(height: AppSpacing.xs),
        for (final AppNotification notification in notifications)
          Padding(
            padding: const EdgeInsets.only(bottom: AppSpacing.xs),
            child: _NotificationRow(
              notification: notification,
              now: now,
              onOpen: () => onOpen(notification),
            ),
          ),
        const SizedBox(height: AppSpacing.md),
      ],
    );
  }
}

class _NotificationRow extends StatelessWidget {
  const _NotificationRow({
    required this.notification,
    required this.now,
    required this.onOpen,
  });

  final AppNotification notification;
  final DateTime now;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final bool unread = !notification.isRead;

    // One node per row, read state included **in words**. Annex A-2 shows the state as a
    // dot and a tint; a dot is a shape and therefore a second channel beside the colour
    // (SF-07), but neither reaches a screen reader, which would otherwise announce two
    // identical-sounding rows one of which the user has already dealt with.
    final String announcement = <String>[
      unread ? l10n.notUnread : l10n.notRead,
      notification.title,
      notification.body,
      notification.stampFor(now),
    ].join('. ');

    return QCard(
      tone: unread ? QCardTone.tinted : QCardTone.surface,
      onTap: onOpen,
      semanticLabel: announcement,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Icon(
            _iconFor(notification.category),
            color: theme.colorScheme.onSurfaceVariant,
          ),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  notification.title,
                  style: theme.textTheme.titleMedium?.copyWith(
                    fontWeight: unread ? FontWeight.w700 : FontWeight.w600,
                  ),
                ),
                const SizedBox(height: AppSpacing.xxs),
                Text(notification.body, style: theme.textTheme.bodyMedium),
                const SizedBox(height: AppSpacing.xxs),
                Text(
                  notification.stampFor(now),
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          ),
          if (unread) ...<Widget>[
            const SizedBox(width: AppSpacing.xs),
            // Annex A-2's unread dot. Decorative: the row's semantic label already says
            // "Unread", and a second announcement would repeat it.
            ExcludeSemantics(
              child: Container(
                width: AppSizing.unreadDot,
                height: AppSizing.unreadDot,
                margin: const EdgeInsets.only(top: AppSpacing.xxs),
                decoration: BoxDecoration(
                  color: theme.colorScheme.primary,
                  shape: BoxShape.circle,
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }

  /// A second channel for the category, never the only one (SF-07, DES-27).
  static IconData _iconFor(NotificationCategory category) => switch (category) {
    NotificationCategory.session => Icons.videocam_outlined,
    NotificationCategory.document => Icons.description_outlined,
    NotificationCategory.invitation => Icons.mail_outline,
    NotificationCategory.account => Icons.person_outline,
    NotificationCategory.message => Icons.chat_bubble_outline,
  };
}
