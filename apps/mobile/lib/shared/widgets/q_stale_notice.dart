import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_card.dart';

/// Says how old a cached list is, in the words a person would use (FR-DOC-09, NFR-OFF-04).
///
/// **Shared because two screens show the same cached list and must not disagree about its
/// age.** DOC-2's document list and NAV-1's Home both render from
/// `DocumentListController`, so a notice built twice is a rule maintained twice: the
/// thresholds, the copy and the never-invent-a-time behaviour would drift the moment one
/// screen was edited and the other was not. It lives in the FND-1 library for the reason
/// the library's own doc gives — a feature that re-implements one of these is a defect.
///
/// It was private to `document_list_screen.dart` until QA-HOME-1 found Home showing stale
/// rows with nothing to say they were stale, while the Documents tab, over the same cache
/// at the same moment, reported "last updated 2 minutes ago".
class QStaleNotice extends StatelessWidget {
  const QStaleNotice({super.key, required this.retrievedAt, required this.now});

  /// When the server last answered. Null when the cache carries no timestamp.
  final DateTime? retrievedAt;

  final DateTime now;

  /// How stale the list is, in the words a person would use.
  static String staleness(AppL10n l10n, DateTime retrievedAt, DateTime now) {
    final Duration elapsed = now.difference(retrievedAt);
    return switch (elapsed) {
      _ when elapsed.inMinutes < 1 => l10n.docListRelativeJustNow,
      _ when elapsed.inMinutes < 60 => l10n.docListRelativeMinutes(
        elapsed.inMinutes,
      ),
      _ when elapsed.inHours < 24 => l10n.docListRelativeHours(elapsed.inHours),
      _ => l10n.docListRelativeDays(elapsed.inDays),
    };
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final DateTime? at = retrievedAt;

    return Semantics(
      liveRegion: true,
      child: QCard(
        tone: QCardTone.tinted,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            // Icon and words together — the notice must not depend on the tint (SF-07).
            Icon(
              Icons.cloud_off_outlined,
              color: theme.colorScheme.onSurfaceVariant,
            ),
            const SizedBox(width: AppSpacing.xs),
            Expanded(
              child: Text(
                at == null
                    // Never invents a time. "Last updated" with a made-up value is worse
                    // than admitting we do not know.
                    ? l10n.docListOfflineNoticeUnknown
                    : l10n.docListOfflineNotice(staleness(l10n, at, now)),
                style: theme.textTheme.bodyMedium,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
