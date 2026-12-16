/// Copy for the restyled QChat list (spec §4.10). The l10n catalogue belongs to phase p0,
/// so the few new words live here.
class QChatStrings {
  QChatStrings._();

  static const String searchHint = 'Search conversations';
  static const String segmentAll = 'All';

  /// Web archives a conversation only for Superadmins, and the mobile conversation model
  /// carries no archive flag, so the second segment is the one a notary can use.
  static const String segmentUnread = 'Unread';
  static const String noMatch = 'No conversations match';
  static const String noUnread = 'No unread conversations';
  static const String clearFilters = 'Clear filters';
}
