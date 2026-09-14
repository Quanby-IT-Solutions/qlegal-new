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
class NotificationCentreScreen extends StatefulWidget {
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
  State<NotificationCentreScreen> createState() =>
      _NotificationCentreScreenState();
}

class _NotificationCentreScreenState extends State<NotificationCentreScreen> {
  bool _showUnreadOnly = false;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final NotificationInbox visibleInbox = _showUnreadOnly
        ? NotificationInbox(
            widget.inbox.notifications
                .where((AppNotification notification) => !notification.isRead)
                .toList(),
          )
        : widget.inbox;
    final List<AppNotification> today = visibleInbox.today(widget.now);
    final List<AppNotification> earlier = visibleInbox.earlier(widget.now);
    final bool enlargedText = MediaQuery.textScalerOf(context).scale(1) >= 1.75;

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
            onRefresh: widget.onRefresh ?? () async {},
            child: SingleChildScrollView(
              // Always scrollable, or a short list cannot be pulled.
              physics: const AlwaysScrollableScrollPhysics(),
              padding: AppLayout.pagePadding,
              child: QReadableWidth(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Semantics(
                          header: true,
                          child: Text(
                            l10n.notCentreTitle,
                            style: enlargedText
                                ? theme.textTheme.titleLarge
                                : theme.textTheme.headlineMedium,
                          ),
                        ),
                        // "Mark all as read" appears only when something is unread. Annex A-2
                        // draws it always, but a control that provably does nothing is worse
                        // than an absent one: a user taps it, nothing changes, and the app
                        // looks broken. Divergence recorded in WN-052.
                        if (widget.inbox.unreadCount > 0)
                          Padding(
                            padding: const EdgeInsets.only(top: AppSpacing.xs),
                            child: QTapTarget(
                              child: TextButton(
                                onPressed: widget.onMarkAllRead,
                                child: Text(l10n.notMarkAllRead),
                              ),
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: AppSpacing.md),

                    if (!widget.inbox.isEmpty) ...<Widget>[
                      Wrap(
                        key: const Key('notification-filters'),
                        spacing: AppSpacing.xs,
                        runSpacing: AppSpacing.xs,
                        children: <Widget>[
                          QTapTarget(
                            key: const Key('notification-filter-all'),
                            child: ChoiceChip(
                              label: Text(l10n.docListFilterAll),
                              selected: !_showUnreadOnly,
                              onSelected: (bool selected) {
                                if (!selected) return;
                                setState(() => _showUnreadOnly = false);
                              },
                            ),
                          ),
                          QTapTarget(
                            key: const Key('notification-filter-unread'),
                            child: ChoiceChip(
                              label: Text(l10n.notUnread),
                              selected: _showUnreadOnly,
                              onSelected: (bool selected) {
                                if (!selected) return;
                                setState(() => _showUnreadOnly = true);
                              },
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: AppSpacing.md),
                    ],

                    if (widget.prePromptMoment != null) ...<Widget>[
                      NotificationPrePrompt(
                        moment: widget.prePromptMoment!,
                        onAllow: widget.onAllowNotifications!,
                        onDecline: widget.onDeclineNotifications!,
                      ),
                      const SizedBox(height: AppSpacing.md),
                    ],

                    if (widget.isPushUnavailable) ...<Widget>[
                      QGuidanceSlot(
                        title: l10n.notUnavailableTitle,
                        message: l10n.notUnavailableBody,
                      ),
                      const SizedBox(height: AppSpacing.md),
                    ],

                    if (visibleInbox.isEmpty)
                      QGuidanceSlot(
                        title: l10n.notEmptyTitle,
                        message: l10n.notEmptyBody,
                      )
                    else ...<Widget>[
                      if (today.isNotEmpty)
                        _Section(
                          title: l10n.notSectionToday,
                          notifications: today,
                          now: widget.now,
                          onOpen: widget.onOpen,
                        ),
                      if (earlier.isNotEmpty)
                        _Section(
                          title: l10n.notSectionEarlier,
                          notifications: earlier,
                          now: widget.now,
                          onOpen: widget.onOpen,
                        ),
                    ],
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
    final bool stacked = MediaQuery.textScalerOf(context).scale(1) > 1.3;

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

    final Widget icon = DecoratedBox(
      decoration: BoxDecoration(
        color: unread
            ? theme.colorScheme.surfaceContainerLowest
            : theme.colorScheme.primaryContainer,
        borderRadius: AppRadius.controlAll,
      ),
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.xs),
        child: QIcon(
          _iconFor(notification.category),
          color: theme.colorScheme.primary,
        ),
      ),
    );
    final Widget text = Column(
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
    );
    final Widget unreadDot = ExcludeSemantics(
      child: Container(
        width: AppSizing.unreadDot,
        height: AppSizing.unreadDot,
        margin: const EdgeInsets.only(top: AppSpacing.xxs),
        decoration: BoxDecoration(
          color: theme.colorScheme.primary,
          shape: BoxShape.circle,
        ),
      ),
    );

    return QCard(
      tone: unread ? QCardTone.tinted : QCardTone.surface,
      onTap: onOpen,
      semanticLabel: announcement,
      padding: const EdgeInsets.all(AppSpacing.md),
      child: stacked
          ? Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Row(
                  children: <Widget>[
                    icon,
                    if (unread) ...<Widget>[const Spacer(), unreadDot],
                  ],
                ),
                const SizedBox(height: AppSpacing.sm),
                text,
              ],
            )
          : Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                icon,
                const SizedBox(width: AppSpacing.sm),
                Expanded(child: text),
                if (unread) ...<Widget>[
                  const SizedBox(width: AppSpacing.xs),
                  unreadDot,
                ],
              ],
            ),
    );
  }

  /// A second channel for the category, never the only one (SF-07, DES-27).
  static String _iconFor(NotificationCategory category) => switch (category) {
    NotificationCategory.session => QIcons.videoSession,
    NotificationCategory.document => QIcons.notarizedDocument,
    NotificationCategory.invitation => QIcons.inviteSigner,
    NotificationCategory.account => QIcons.profile,
    NotificationCategory.message => QIcons.chat,
  };
}
