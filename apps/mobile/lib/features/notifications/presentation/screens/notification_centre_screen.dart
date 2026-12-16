import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/presentation/widgets/notification_pre_prompt.dart';
import 'package:mobile/features/notifications/presentation/widgets/notifications_blocked_notice.dart';
import 'package:mobile/features/settings/presentation/widgets/settings_group.dart';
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
    this.onOpenNotificationSettings,
    this.onOpenProfile,
    this.initials,
    this.onOpenPreferences,
    this.isLawyer = false,
    this.onBack,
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

  /// Non-null when the phone is refusing this app's notifications (NTF-4): draws the
  /// blocked notice, whose action opens the system settings screen.
  final VoidCallback? onOpenNotificationSettings;

  /// Opens the signed-in account's profile from the header avatar. Null draws no avatar.
  final VoidCallback? onOpenProfile;

  /// The signed-in account's initials, for that avatar. Null draws the generic glyph —
  /// a name we do not have is not a reason to show two letters we invented.
  final String? initials;

  /// Opens the notification preferences from the header (NTF-14). Null draws no control.
  final VoidCallback? onOpenPreferences;

  /// A lawyer (ENP) account: the permission card and the empty state speak about
  /// requests and bookings rather than a notary and a document.
  final bool isLawyer;

  /// When set, draws [QBackControl] + the page title instead of brand/avatar
  /// (ENP-002 / ENP-010 / R-02 / R-18).
  final VoidCallback? onBack;

  @override
  State<NotificationCentreScreen> createState() =>
      _NotificationCentreScreenState();
}

class _NotificationCentreScreenState extends State<NotificationCentreScreen> {
  bool _showUnreadOnly = false;

  /// How many rows are on screen (`WN-283`).
  ///
  /// **NTF-17 bounds the inbox, but only on one side.** Read entries age out and the
  /// oldest go first past [NotificationInbox.retainedLimit] — *unread* ones are never
  /// ours to throw away, and the retention note says so in as many words. A phone that
  /// has been collecting notifications nobody opened holds every one of them, and this
  /// screen drew all of them into a single `Column` on every build.
  ///
  /// The same window as the document list, for the same reasons — including why it is a
  /// window and not a lazy builder: this screen passes
  /// [QRefreshable.unboundedCacheExtent] so nothing below the fold leaves the semantics
  /// tree (SF-03).
  int _shown = _pageSize;

  static const int _pageSize = 20;

  /// How close to the end a scroll gets before the next page is added.
  static const double _extendWithin = 400;

  final ScrollController _scroll = ScrollController();

  /// Whether the last build had rows it did not draw.
  bool _hasMore = false;

  @override
  void initState() {
    super.initState();
    _scroll.addListener(_extendNearTheEnd);
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  void _extendNearTheEnd() {
    if (!_scroll.hasClients || !_hasMore) return;
    final ScrollPosition position = _scroll.position;
    if (!position.hasContentDimensions) return;
    if (position.extentAfter > _extendWithin) return;
    // Never synchronously: a `setState` inside a scroll notification relayouts the
    // viewport mid-frame.
    WidgetsBinding.instance.addPostFrameCallback((Duration _) {
      if (mounted && _hasMore) setState(() => _shown += _pageSize);
    });
  }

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
    final List<AppNotification> allToday = visibleInbox.today(widget.now);
    final List<AppNotification> allEarlier = visibleInbox.earlier(widget.now);

    // The window (`WN-283`), counted across both sections in the order they are drawn, so
    // Today fills before Earlier starts.
    final int total = allToday.length + allEarlier.length;
    final int visible = _shown < total ? _shown : total;
    _hasMore = visible < total;
    final List<AppNotification> today = allToday.take(visible).toList();
    final List<AppNotification> earlier = allEarlier
        .take(visible - today.length)
        .toList();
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
            // A `ListView`, never a `SingleChildScrollView` (NTF-9) — see `QRefreshable`'s
            // doc comment for why (the iOS refresh-jitter fix).
            child: ListView(
              controller: _scroll,
              // Always scrollable, or a short list cannot be pulled.
              physics: const AlwaysScrollableScrollPhysics(),
              padding: AppLayout.behindBottomBar(
                context,
                EdgeInsets.symmetric(
                  // R-14: 16 dp only when ENP sets onBack; client keeps pageGutter.
                  horizontal: widget.onBack != null
                      ? AppLayout.compactPageGutter
                      : AppLayout.pageGutter,
                  vertical: AppSpacing.xl,
                ),
              ),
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
                      if (widget.onBack != null)
                        QPageHeader.pushed(
                          title: l10n.notCentreTitle,
                          onBack: widget.onBack!,
                          trailing: widget.inbox.markableUnreadCount > 0
                              ? QTapTarget(
                                  child: TextButton(
                                    onPressed: widget.onMarkAllRead,
                                    child: Text(l10n.enpPagesMarkAllRead),
                                  ),
                                )
                              : null,
                        )
                      else if (widget.onOpenProfile != null ||
                          widget.onOpenPreferences != null) ...<Widget>[
                        // **The mark comes from one place or the other, never both.**
                        // `QScreenHeader` draws the lockup itself; keeping the centred one as
                        // well put two NotarioPH marks on the screen.
                        //
                        // The avatar, drawn only where the route supplied somewhere for it to
                        // go. The bell is omitted deliberately: this *is* the bell's
                        // destination, and a control that leads back to the screen you are
                        // already on is noise.
                        QScreenHeader(
                          onOpenProfile: widget.onOpenProfile,
                          initials: widget.initials,
                          onOpenNotificationPreferences:
                              widget.onOpenPreferences,
                        ),
                        const SizedBox(height: AppSpacing.sm),
                      ] else
                        Center(
                          child: QBrandLockup(
                            height: AppSizing.brandLockupHeight,
                            semantics: QImageSemantics.informative(
                              l10n.appTitle,
                            ),
                          ),
                        ),
                      if (widget.onBack == null) ...<Widget>[
                        // Sentence case: the letter-spaced eyebrow belongs to Welcome alone (`NPH-UI-5`).
                        Text(
                          l10n.notCentreEyebrow,
                          style: theme.textTheme.labelLarge?.copyWith(
                            color: theme.colorScheme.primary,
                          ),
                        ),
                        const SizedBox(height: AppSpacing.xxs),
                      ],
                      if (widget.onBack == null) ...<Widget>[
                        // **The heading and "Mark all as read" share a line**, as the
                        // reference sets them — and wrap onto two once the text is large
                        // enough that they would otherwise squeeze each other (SF-03).
                        Wrap(
                          alignment: WrapAlignment.spaceBetween,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          spacing: AppSizing.minNeighbourSpacing,
                          runSpacing: AppSpacing.xxs,
                          children: <Widget>[
                            // Shrinks only when the word is wider than the page: at 310%
                            // the step-down below still left "Notifications" too wide, and
                            // it broke mid-word (NTF-19 row 22).
                            Semantics(
                              header: true,
                              child: FittedBox(
                                fit: BoxFit.scaleDown,
                                alignment: AlignmentDirectional.centerStart,
                                child: Text(
                                  l10n.notCentreTitle,
                                  maxLines: 1,
                                  style: enlargedText
                                      ? theme.textTheme.titleLarge
                                      : theme.textTheme.displaySmall,
                                ),
                              ),
                            ),
                            // "Mark all as read" appears only when something is unread. Annex A-2
                            // draws it always, but a control that provably does nothing is worse
                            // than an absent one: a user taps it, nothing changes, and the app
                            // looks broken. Divergence recorded in WN-052.
                            if (widget.inbox.markableUnreadCount > 0)
                              QTapTarget(
                                child: TextButton(
                                  onPressed: widget.onMarkAllRead,
                                  child: Text(l10n.notMarkAllRead),
                                ),
                              ),
                          ],
                        ),
                      ],
                      const SizedBox(height: AppSpacing.xxs),
                      Text(
                        l10n.notCentreSubtitle,
                        style: theme.textTheme.bodyLarge?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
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
                                  setState(() {
                                    _showUnreadOnly = false;
                                    _shown = _pageSize;
                                  });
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
                                  setState(() {
                                    _showUnreadOnly = true;
                                    _shown = _pageSize;
                                  });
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
                          isLawyer: widget.isLawyer,
                        ),
                        const SizedBox(height: AppSpacing.md),
                      ],

                      if (widget.onOpenNotificationSettings !=
                          null) ...<Widget>[
                        NotificationsBlockedNotice(
                          onOpenSettings: widget.onOpenNotificationSettings!,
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

                      // NTF-7: an empty *filtered* view is not an empty inbox. Saying
                      // "nothing has arrived" under the Unread chip, with read rows one tap
                      // away under All, read as data loss.
                      if (widget.inbox.isEmpty)
                        QGuidanceSlot(
                          title: l10n.notEmptyTitle,
                          // While the permission card is above, it has just said when
                          // the user will be told things; the empty state repeating it
                          // read as the same sentence twice.
                          message: widget.prePromptMoment != null
                              ? l10n.notEmptyBodyWhileAsking
                              : widget.isLawyer
                              ? l10n.notEmptyBodyLawyer
                              : l10n.notEmptyBody,
                        )
                      else if (visibleInbox.isEmpty)
                        QGuidanceSlot(
                          key: const Key('notification-no-unread'),
                          title: l10n.notNoUnreadTitle,
                          message: l10n.notNoUnreadBody,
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

                        // How much of the inbox is drawn, and the way to draw the rest.
                        // The scroll adds pages on its own as the end comes near; the
                        // button is what makes that reachable without a gesture (SF-05).
                        if (_hasMore) ...<Widget>[
                          Semantics(
                            liveRegion: true,
                            child: Text(
                              l10n.notShowingCount(visible, total),
                              style: theme.textTheme.bodyMedium?.copyWith(
                                color: theme.colorScheme.onSurfaceVariant,
                              ),
                            ),
                          ),
                          const SizedBox(height: AppSpacing.xs),
                          QButton.secondary(
                            label: l10n.notShowMore,
                            onPressed: () =>
                                setState(() => _shown += _pageSize),
                            analyticsAction: 'notifications_show_more',
                          ),
                          const SizedBox(height: AppSpacing.md),
                        ],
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
    final bool stacked = MediaQuery.textScalerOf(context).scale(1) > 1.3;

    // One node per row, read state included **in words**. Annex A-2 shows the state as a
    // dot and a tint; a dot is a shape and therefore a second channel beside the colour
    // (SF-07), but neither reaches a screen reader, which would otherwise announce two
    // identical-sounding rows one of which the user has already dealt with.
    // A support reply has no body by design (WN-259); an empty line would be read as
    // ". ." and drawn as a gap.
    final bool hasBody = notification.body.trim().isNotEmpty;
    final String announcement = QSemantics.spoken(<String?>[
      unread ? l10n.notUnread : l10n.notRead,
      notification.title,
      notification.body,
      notification.stampFor(now),
    ]);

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
    final Widget stamp = Text(
      notification.stampFor(now),
      style: theme.textTheme.bodySmall?.copyWith(
        color: theme.colorScheme.onSurfaceVariant,
      ),
    );
    final Widget text = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        // **The title takes the whole width of its column** (UI pass 1014, finding 8). The
        // time used to share the title's line and, beside a long title in the narrow
        // column left by the dot, icon and chevron, left it a four-line strip; the time
        // now sits on its own line below the copy.
        Text(
          notification.title,
          style: theme.textTheme.titleMedium?.copyWith(
            fontWeight: unread ? FontWeight.w700 : FontWeight.w600,
          ),
        ),
        if (hasBody) ...<Widget>[
          const SizedBox(height: AppSpacing.xxs),
          Text(notification.body, style: theme.textTheme.bodyMedium),
        ],
        const SizedBox(height: AppSpacing.xxs),
        stamp,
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

    return GuardedSoftCard(
      tinted: unread,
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
                // **The dot leads the row**, as the reference draws it, and the read rows
                // hold its width empty so every icon in the list lines up.
                if (unread)
                  unreadDot
                else
                  const SizedBox(width: AppSizing.unreadDot),
                const SizedBox(width: AppSpacing.xs),
                icon,
                const SizedBox(width: AppSpacing.sm),
                Expanded(child: text),
                const SizedBox(width: AppSpacing.xs),
                Icon(
                  Icons.chevron_right,
                  size: AppSizing.iconSm,
                  color: theme.colorScheme.primary,
                ),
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
