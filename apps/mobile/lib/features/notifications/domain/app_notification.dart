import 'package:mobile/core/l10n/ph_formats.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';

/// One entry in the notification centre (NOT-1, FR-NOT-04).
class AppNotification {
  const AppNotification({
    required this.id,
    required this.category,
    required this.title,
    required this.body,
    required this.receivedAt,
    this.isRead = false,
    this.deepLink,
  });

  /// The server's identifier. Used to de-duplicate: push and the in-app list are two
  /// deliveries of the same event, and a user who taps a notification then opens the tab
  /// must not find the same message twice.
  final String id;

  final NotificationCategory category;

  /// Plain title, already localised by the sender (FR-NOT-04, SF-15).
  final String title;
  final String body;
  final DateTime receivedAt;
  final bool isRead;

  /// Where tapping goes — a **path**, resolved against the FR-NAV-07 registry before use.
  final String? deepLink;

  AppNotification markRead() => isRead ? this : _copyWith(isRead: true);

  /// A conversation's card (NTF-23): derived from the server, never stored or bulk-read.
  bool get isMessageCard => category == NotificationCategory.message;

  AppNotification _copyWith({bool? isRead}) => AppNotification(
    id: id,
    category: category,
    title: title,
    body: body,
    receivedAt: receivedAt,
    isRead: isRead ?? this.isRead,
    deepLink: deepLink,
  );

  /// The stamp Annex A-2 screen 11 shows: a time for today, a date and time before that.
  ///
  /// Annex A-2 draws `10:48 AM` on today's rows and `Aug 26, 10:43 AM` on earlier ones,
  /// and the difference carries meaning — a bare time on a three-day-old message would
  /// read as "just now".
  String stampFor(DateTime now) => isToday(now)
      ? PhFormats.time(receivedAt)
      : PhFormats.dateTime(receivedAt);

  /// Whether this arrived on the same Manila day as [now].
  bool isToday(DateTime now) {
    final DateTime a = PhFormats.toManila(receivedAt);
    final DateTime b = PhFormats.toManila(now);
    return a.year == b.year && a.month == b.month && a.day == b.day;
  }

  Map<String, Object?> toJson() => <String, Object?>{
    'id': id,
    'category': category.name,
    'title': title,
    'body': body,
    'receivedAt': receivedAt.toUtc().toIso8601String(),
    'isRead': isRead,
    if (deepLink != null) 'deepLink': deepLink,
  };

  /// Returns `null` for anything unreadable rather than throwing.
  ///
  /// One malformed row must not cost the user the whole list — the caller drops the row
  /// and keeps the rest.
  static AppNotification? fromJson(Map<String, Object?> json) {
    final Object? id = json['id'];
    final Object? title = json['title'];
    final Object? body = json['body'];
    final NotificationCategory? category = NotificationCategory.parse(
      json['category'] as String?,
    );
    final DateTime? at = DateTime.tryParse(json['receivedAt'] as String? ?? '');
    if (id is! String || title is! String || body is! String) return null;
    if (category == null || at == null) return null;
    return AppNotification(
      id: id,
      category: category,
      title: title,
      body: body,
      receivedAt: at,
      isRead: json['isRead'] == true,
      deepLink: json['deepLink'] as String?,
    );
  }
}

/// The notification centre's contents (FR-NOT-04).
///
/// Sorted newest first and split into the two sections Annex A-2 screen 11 draws.
class NotificationInbox {
  NotificationInbox(List<AppNotification> notifications)
    : notifications = List<AppNotification>.unmodifiable(
        <AppNotification>[...notifications]..sort(
          (AppNotification a, AppNotification b) =>
              b.receivedAt.compareTo(a.receivedAt),
        ),
      );

  static final NotificationInbox empty = NotificationInbox(
    const <AppNotification>[],
  );

  final List<AppNotification> notifications;

  bool get isEmpty => notifications.isEmpty;

  int get unreadCount =>
      notifications.where((AppNotification n) => !n.isRead).length;

  /// Unread notifications that "Mark all as read" can clear (NTF-23): everything except a
  /// message card, which is unread for exactly as long as its conversation is.
  int get markableUnreadCount => notifications
      .where((AppNotification n) => !n.isRead && !n.isMessageCard)
      .length;

  /// The inbox without message cards: what may be stored (NTF-23). A message card is
  /// derived from the server's unread list on every build (`WN-259`); a stored copy
  /// outlives the conversation's state and, once read, held it "Read." for good.
  NotificationInbox get withoutMessageCards =>
      withoutWhere((AppNotification n) => n.isMessageCard);

  List<AppNotification> today(DateTime now) =>
      notifications.where((AppNotification n) => n.isToday(now)).toList();

  List<AppNotification> earlier(DateTime now) =>
      notifications.where((AppNotification n) => !n.isToday(now)).toList();

  NotificationInbox markRead(String id) => NotificationInbox(
    notifications
        .map((AppNotification n) => n.id == id ? n.markRead() : n)
        .toList(),
  );

  /// FR-NOT-04's "Mark all as read". Idempotent: running it twice is running it once.
  ///
  /// **Message cards are skipped** (NTF-23). One clears when its conversation is opened,
  /// which also tells the server; marking it read from here would either be undone by the
  /// next build or, done on the server, show the sender a read receipt for messages nobody
  /// opened.
  NotificationInbox markAllRead() => NotificationInbox(
    notifications
        .map((AppNotification n) => n.isMessageCard ? n : n.markRead())
        .toList(),
  );

  /// Drops every entry [doomed] accepts (`WN-263`, widened by `WN-264`).
  ///
  /// **For a card whose subject is gone.** A notification points at something; when the
  /// server says that thing does not exist, the card can never do anything again —
  /// tapping it 404s, retrying it 404s, and nothing else removes it, because the inbox is
  /// a record of events and a deleted conversation raises no event. Leaving it is leaving
  /// a permanently broken row the user cannot act on or dismiss.
  ///
  /// **A predicate, not an id.** One conversation has been keyed two ways across the
  /// app's life — `dm:<id>` before `WN-256` and `support-reply-<id>` after — and the rows
  /// still on disk are the old ones. Matching a single constructed id removed nothing
  /// from exactly the inbox that needed it.
  NotificationInbox withoutWhere(bool Function(AppNotification) doomed) =>
      NotificationInbox(
        notifications.where((AppNotification n) => !doomed(n)).toList(),
      );

  /// The most entries kept on the device (NTF-17).
  static const int retainedLimit = 100;

  /// How long a **read** entry is kept (NTF-17).
  static const Duration readRetention = Duration(days: 90);

  /// This inbox within NTF-17's retention rule, as of [now].
  ///
  /// **Read entries age out; unread ones never do.** A read entry older than
  /// [readRetention] is dropped, and past [retainedLimit] the oldest read entries go first.
  /// An unread entry is something the user has not seen yet, so it is never ours to throw
  /// away, which means a phone holding more than [retainedLimit] *unread* entries keeps
  /// them all. Nothing here needs keeping for audit: every entry is derived from a server
  /// event, and the server holds the record (decision in
  /// `docs/integrations/ntf-17-inbox-retention.md`).
  NotificationInbox pruned(DateTime now) {
    final DateTime cutoff = now.subtract(readRetention);
    final List<AppNotification> kept = notifications
        .where(
          (AppNotification n) => !n.isRead || !n.receivedAt.isBefore(cutoff),
        )
        .toList();
    int excess = kept.length - retainedLimit;
    // Newest first, so walking from the end removes the oldest read entries first.
    for (int i = kept.length - 1; i >= 0 && excess > 0; i--) {
      if (kept[i].isRead) {
        kept.removeAt(i);
        excess--;
      }
    }
    return kept.length == notifications.length ? this : NotificationInbox(kept);
  }

  /// Adds [incoming], replacing any entry with the same id.
  ///
  /// The read state of an entry already in the list **survives** — a re-delivery of a
  /// message the user has already read must not make it unread again, which is how a
  /// badge that will not clear starts.
  NotificationInbox merge(Iterable<AppNotification> incoming) {
    final Map<String, AppNotification> byId = <String, AppNotification>{
      for (final AppNotification n in notifications) n.id: n,
    };
    for (final AppNotification n in incoming) {
      final AppNotification? existing = byId[n.id];
      byId[n.id] = existing != null && existing.isRead ? n.markRead() : n;
    }
    return NotificationInbox(byId.values.toList());
  }
}
