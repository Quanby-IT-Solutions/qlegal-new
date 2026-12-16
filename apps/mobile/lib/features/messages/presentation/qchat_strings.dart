/// Copy for the restyled QChat list (spec §4.10). The l10n catalogue belongs to phase p0,
/// so the few new words live here.
class QChatStrings {
  QChatStrings._();

  static const String searchHint = 'Search conversations';
  static const String segmentAll = 'All';

  /// Matches web's Archived filter (same `superAdminArchivedAt` field from
  /// `GET /messages/conversations`). Non-superadmins typically see an empty Archived list.
  static const String segmentArchived = 'Archived';
  static const String noMatch = 'No conversations match';
  static const String noArchived = 'No archived conversations';
  static const String clearFilters = 'Clear filters';
  static const String newMessageSearchHint = 'Search people';
  static const String newMessageTitle = 'New message';
}
