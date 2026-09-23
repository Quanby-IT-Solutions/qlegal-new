import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/mascot_slot.dart';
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
    this.onOpenProfile,
    this.initials,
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

  /// Opens Settings from the header avatar, the way the documents list does (`WN-059`).
  final VoidCallback? onOpenProfile;

  /// The signed-in account's initials, for that avatar.
  final String? initials;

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
                      // The app header the reference sheets draw above every tabbed screen.
                      // **No bell here**: it opens this screen, and a control whose only
                      // outcome is nothing happening is worse than an absent one — the same
                      // reasoning WN-052 recorded for "Mark all as read" a few lines below.
                      QScreenHeader(
                        onOpenProfile: onOpenProfile,
                        initials: initials,
                      ),
                      const SizedBox(height: AppSpacing.sm),

                      Semantics(
                        header: true,
                        child: Text(
                          l10n.notCentreTitle,
                          style: theme.textTheme.headlineLarge,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.xxs),
                      _Standfirst(unread: inbox.unreadCount),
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
                            // Annex A-2 puts it in the Today bar. Only when something is
                            // unread — see WN-052 above.
                            onMarkAllRead: inbox.unreadCount > 0
                                ? onMarkAllRead
                                : null,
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

/// The standfirst and Qee, as the reference sheet draws them (`WN-257`).
///
/// **Qee says what is true, not what the mock says.** The sheet draws "You're all caught
/// up!" beside three unread rows; that sentence over unread notifications is one the
/// screen itself contradicts, so the bubble carries the count while anything is unread and
/// the caught-up line only when it is earned.
///
/// **The pose is an approved one.** The sheet shows Qee holding a bell, and there is no
/// bell pose in the Client's asset set — DES-10 forbids drawing, re-posing or animating
/// him beyond it, and Annex E open item #13 is what would supply one. `celebration` is the
/// nearest approved pose and the right mood for the line it sits under.
class _Standfirst extends StatelessWidget {
  const _Standfirst({required this.unread});

  final int unread;

  /// Past this, the mascot moves below the text instead of competing with it for width
  /// (SF-03) — the same threshold `QOptionTile` uses.
  static const double _reflowTextScale = 1.3;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final bool stacked =
        MediaQuery.textScalerOf(context).scale(1) > _reflowTextScale;

    final Widget words = Text(
      l10n.notCentreSubtitle,
      style: theme.textTheme.bodyLarge?.copyWith(
        color: theme.colorScheme.onSurfaceVariant,
      ),
    );

    final Widget mascot = Column(
      crossAxisAlignment: CrossAxisAlignment.end,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        QSpeechBubble(
          message: unread > 0 ? l10n.notUnreadCount(unread) : l10n.notCaughtUp,
          tail: QSpeechTail.end,
        ),
        const SizedBox(height: AppSpacing.xxs),
        const QMascotSlot(
          pose: QeePose.celebration,
          height: AppSizing.illustrationSm,
          semantics: QImageSemantics.decorative(),
        ),
      ],
    );

    if (stacked) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          words,
          const SizedBox(height: AppSpacing.sm),
          mascot,
        ],
      );
    }
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Expanded(child: words),
        const SizedBox(width: AppSpacing.xs),
        Flexible(child: mascot),
      ],
    );
  }
}

class _Section extends StatelessWidget {
  const _Section({
    required this.title,
    required this.notifications,
    required this.now,
    required this.onOpen,
    this.onMarkAllRead,
  });

  final String title;
  final List<AppNotification> notifications;
  final DateTime now;
  final void Function(AppNotification) onOpen;

  /// Null on a section with nothing to mark — see WN-052.
  final VoidCallback? onMarkAllRead;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final Widget heading = Semantics(
      header: true,
      child: Text(
        title,
        style: theme.textTheme.titleMedium?.copyWith(
          fontWeight: FontWeight.w700,
        ),
      ),
    );
    final Widget? action = onMarkAllRead == null
        ? null
        : QTapTarget(
            child: TextButton.icon(
              onPressed: onMarkAllRead,
              icon: const Icon(Icons.done_all, size: AppSizing.iconSm),
              label: Text(l10n.notMarkAllRead),
            ),
          );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        // Annex A-2 draws the section name in a tinted bar the width of the list, with the
        // bulk action sitting in it rather than floating beside the page heading.
        QCard(
          tone: QCardTone.tinted,
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.md,
            vertical: AppSpacing.sm,
          ),
          // **A `Wrap`, not a heuristic.** The bar holds a short name and one action, and
          // whether they share a line depends on the label, the font and the scale
          // together — "Mark all as read" and a double-check glyph do not fit beside
          // "Today" on a narrow screen at a large scale. A `Wrap` measures instead of
          // guessing: one line where they fit, the action on its own line where they do
          // not, and never an overflow (SF-03 asks for reflow, and this is reflow).
          child: Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            runSpacing: AppSpacing.xxs,
            children: <Widget>[heading, ?action],
          ),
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

    final Widget title = Text(
      notification.title,
      style: theme.textTheme.titleMedium?.copyWith(
        fontWeight: unread ? FontWeight.w700 : FontWeight.w600,
      ),
    );
    final Widget stamp = Text(
      notification.stampFor(now),
      style: theme.textTheme.bodySmall?.copyWith(
        color: theme.colorScheme.onSurfaceVariant,
      ),
    );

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
          // Annex A-2's unread dot, leading the row. Decorative: the row's semantic label
          // already says "Unread", and a second announcement would repeat it. The space is
          // reserved on read rows too, so the two do not sit at different indents and the
          // list keeps one left edge.
          ExcludeSemantics(
            child: Container(
              width: AppSizing.unreadDot,
              height: AppSizing.unreadDot,
              margin: const EdgeInsets.only(top: AppSpacing.sm),
              decoration: BoxDecoration(
                color: unread ? theme.colorScheme.primary : Colors.transparent,
                shape: BoxShape.circle,
              ),
            ),
          ),
          const SizedBox(width: AppSpacing.sm),

          // The icon in a rounded tile rather than bare on the card, which is what the
          // sheet draws and what keeps the glyph a fixed size while the text beside it
          // grows with the scale.
          ExcludeSemantics(
            child: Container(
              width: AppSizing.minTouchTarget,
              height: AppSizing.minTouchTarget,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: theme.colorScheme.primaryContainer,
                borderRadius: AppRadius.mdAll,
              ),
              child: Icon(
                _iconFor(notification.category),
                color: theme.colorScheme.primary,
              ),
            ),
          ),
          const SizedBox(width: AppSpacing.sm),

          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                // Title and stamp share a line, the stamp hard right — the sheet's own
                // arrangement. **Until it does not fit**: past the reflow scale the stamp
                // moves under the title rather than being squeezed off the card, which is
                // SF-03's reflow-don't-shrink rule and what the 200% pass caught.
                if (stacked) ...<Widget>[
                  title,
                  const SizedBox(height: AppSpacing.xxs),
                  stamp,
                ] else
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Flexible(child: title),
                      const SizedBox(width: AppSpacing.xs),
                      Flexible(child: stamp),
                    ],
                  ),
                const SizedBox(height: AppSpacing.xxs),
                Text(notification.body, style: theme.textTheme.bodyMedium),
              ],
            ),
          ),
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
