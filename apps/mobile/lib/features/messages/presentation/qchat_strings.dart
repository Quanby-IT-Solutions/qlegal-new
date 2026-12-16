import 'package:mobile/core/l10n/l10n.dart';

/// Thin l10n accessors for QChat list copy. Prefer context.l10n keys directly when convenient.
abstract final class QChatStrings {
  QChatStrings._();
  static String searchHint(AppL10n l10n) => l10n.qchatSearchHint;
  static String segmentAll(AppL10n l10n) => l10n.qchatSegmentAll;
  static String segmentArchived(AppL10n l10n) => l10n.qchatSegmentArchived;
  static String noMatch(AppL10n l10n) => l10n.qchatNoMatch;
  static String noArchived(AppL10n l10n) => l10n.qchatNoArchived;
  static String clearFilters(AppL10n l10n) => l10n.qchatClearFilters;
  static String newMessageSearchHint(AppL10n l10n) => l10n.qchatNewMessageSearchHint;
  static String newMessageTitle(AppL10n l10n) => l10n.qchatNewMessageTitle;
}
