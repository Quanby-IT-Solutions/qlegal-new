import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Annex A-2 screen 10 — the document list (DOC-2, FR-DOC-05, FR-DOC-06, FR-DOC-09).
class DocumentListScreen extends StatefulWidget {
  const DocumentListScreen({
    super.key,
    required this.list,
    required this.onOpen,
    required this.onGetHelp,
    this.onRefresh,
    this.now,
  });

  final DocumentList list;

  /// Fetches the list again (`WN-183`). Null where there is nothing to fetch — the error
  /// branch already offers its own way forward.
  final Future<void> Function()? onRefresh;

  /// Called only for a row that is actionable (FR-DOC-05).
  final void Function(DocumentSummary document) onOpen;

  /// One-tap support, for a refused or unrecognised row.
  final void Function(DocumentSummary document) onGetHelp;

  final DateTime? now;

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
  State<DocumentListScreen> createState() => _DocumentListScreenState();
}

class _DocumentListScreenState extends State<DocumentListScreen> {
  final TextEditingController _search = TextEditingController();

  @override
  void initState() {
    super.initState();
    _search.addListener(() => setState(() {}));
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String query = _search.text.trim();
    final DocumentList shown = widget.list.search(query);

    return QAnalyticsStep(
      flow: 'documents',
      step: 'document_list',
      index: 1,
      count: 1,
      child: Material(
        // Transparent: no visual change, but the search field no longer depends on an
        // ancestor this screen does not own.
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: QRefreshable(
            onRefresh: widget.onRefresh ?? () async {},
            child: SingleChildScrollView(
              // Always scrollable, or a list shorter than the viewport cannot be pulled and
              // the gesture silently does nothing.
              physics: const AlwaysScrollableScrollPhysics(),
              padding: AppLayout.pagePadding,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Semantics(
                    header: true,
                    child: Text(
                      l10n.docListTitle,
                      style: theme.textTheme.headlineMedium,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),

                  // FR-DOC-09 / NFR-OFF-04 — the staleness indication, above the list so it
                  // is read before the rows it qualifies rather than after them.
                  if (widget.list.isStale) ...<Widget>[
                    _StaleNotice(
                      retrievedAt: widget.list.retrievedAt,
                      now: widget.now ?? DateTime.now(),
                    ),
                    const SizedBox(height: AppSpacing.md),
                  ],

                  if (!widget.list.isEmpty) ...<Widget>[
                    QTextField(
                      label: l10n.docListSearchHint,
                      controller: _search,
                      keyboardType: TextInputType.text,
                      autocorrect: false,
                    ),
                    const SizedBox(height: AppSpacing.md),
                  ],

                  if (widget.list.isEmpty)
                    QGuidanceSlot(
                      title: l10n.docListEmptyTitle,
                      message: l10n.docListEmptyBody,
                      tone: QCardTone.tinted,
                    )
                  else if (shown.isEmpty)
                    // Not the same state as having no documents, and saying so matters: one
                    // is "you have nothing", the other is "your search found nothing".
                    QCard(
                      tone: QCardTone.tinted,
                      child: Text(
                        l10n.docListNoMatches(query),
                        style: theme.textTheme.bodyMedium,
                      ),
                    )
                  else ...<Widget>[
                    if (shown.inProgress.isNotEmpty)
                      _Section(
                        title: l10n.docListSectionInProgress,
                        documents: shown.inProgress,
                        onOpen: widget.onOpen,
                        onGetHelp: widget.onGetHelp,
                      ),
                    if (shown.completed.isNotEmpty)
                      _Section(
                        title: l10n.docListSectionCompleted,
                        documents: shown.completed,
                        onOpen: widget.onOpen,
                        onGetHelp: widget.onGetHelp,
                      ),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _StaleNotice extends StatelessWidget {
  const _StaleNotice({required this.retrievedAt, required this.now});

  final DateTime? retrievedAt;
  final DateTime now;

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
                    : l10n.docListOfflineNotice(
                        DocumentListScreen.staleness(l10n, at, now),
                      ),
                style: theme.textTheme.bodyMedium,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Section extends StatelessWidget {
  const _Section({
    required this.title,
    required this.documents,
    required this.onOpen,
    required this.onGetHelp,
  });

  final String title;
  final List<DocumentSummary> documents;
  final void Function(DocumentSummary) onOpen;
  final void Function(DocumentSummary) onGetHelp;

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
        for (final DocumentSummary document in documents)
          Padding(
            padding: const EdgeInsets.only(bottom: AppSpacing.xs),
            child: _DocumentRow(
              document: document,
              onOpen: () => onOpen(document),
              onGetHelp: () => onGetHelp(document),
            ),
          ),
        const SizedBox(height: AppSpacing.md),
      ],
    );
  }
}

class _DocumentRow extends StatelessWidget {
  const _DocumentRow({
    required this.document,
    required this.onOpen,
    required this.onGetHelp,
  });

  final DocumentSummary document;
  final VoidCallback onOpen;
  final VoidCallback onGetHelp;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final PlainStatus status = document.status;
    final String label = status.labelOf(l10n);
    final String? detail = status.detailOf(l10n);
    final String? date = document.updatedAt == null
        ? null
        : PhFormats.date(document.updatedAt!);

    // One node per row: title, reference, status, and — when it cannot be opened — why.
    // Five fragments read separately is how a screen-reader user loses the row they are on.
    final String announcement = <String>[
      document.title,
      if (document.reference != null)
        l10n.docListReference(document.reference!),
      label,
      ?detail,
      ?date,
      if (!status.isActionable) l10n.docListNotActionable,
    ].join('. ');

    // A `Material` of its own rather than relying on an ambient `Scaffold`. In the app
    // this row sits inside `QAppShell`, but a row that only renders when someone else
    // supplies the ancestor is a row that breaks the first time it is reused — and the
    // evidence harness, which mounts screens directly, is the first such reuse.
    return QCard(
      // FR-DOC-05 — a document still being checked is **not actionable**. `onTap` is null
      // rather than a handler that does nothing: a tap that silently fails is how a user
      // decides the app is broken, and the row says why instead.
      onTap: status.isActionable ? onOpen : null,
      semanticLabel: announcement,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Icon(_iconFor(status), color: theme.colorScheme.onSurfaceVariant),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(document.title, style: theme.textTheme.titleMedium),
                    if (document.reference != null) ...<Widget>[
                      const SizedBox(height: AppSpacing.xxs),
                      Text(
                        l10n.docListReference(document.reference!),
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              if (status.isActionable) ...<Widget>[
                const SizedBox(width: AppSpacing.xs),
                Icon(
                  Icons.chevron_right,
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ],
            ],
          ),
          const SizedBox(height: AppSpacing.xs),
          // **Status as its own line, not a badge beside the title.** Annex A-2's list
          // draws it that way — the chip belongs to the home screen — and a chip competing
          // with the title for one row's width is what overflows once the words get
          // longer, which for a Filipino translation they will. The status is still text
          // *and* icon (SF-07): the icon is the leading one.
          Text(
            label,
            style: theme.textTheme.bodyMedium?.copyWith(
              fontWeight: FontWeight.w600,
            ),
          ),
          if (detail != null || date != null) ...<Widget>[
            const SizedBox(height: AppSpacing.xxs),
            Text(
              detail ?? date!,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ],
          if (!status.isActionable) ...<Widget>[
            const SizedBox(height: AppSpacing.xxs),
            Text(
              l10n.docListNotActionable,
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ],
          if (status.offersSupport) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            Align(
              alignment: Alignment.centerLeft,
              child: QTapTarget(
                child: TextButton.icon(
                  onPressed: onGetHelp,
                  icon: const Icon(
                    Icons.support_agent_outlined,
                    size: AppSizing.iconSm,
                  ),
                  label: Text(l10n.docListGetHelp),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }

  /// The icon is a second channel for the status, never the only one (SF-07, DES-27).
  static IconData _iconFor(PlainStatus status) => switch (status) {
    PlainStatus.beingChecked || PlainStatus.unknown => Icons.hourglass_empty,
    PlainStatus.needsAnotherCopy => Icons.refresh,
    PlainStatus.waitingForNotary => Icons.schedule_outlined,
    // A price to look at, and the second channel SF-07 requires beside the words.
    PlainStatus.quoteReady => Icons.receipt_long_outlined,
    PlainStatus.sessionLive => Icons.videocam_outlined,
    PlainStatus.readyToSign => Icons.edit_outlined,
    PlainStatus.invitedToSign => Icons.mail_outline,
    PlainStatus.notarized => Icons.verified_outlined,
    PlainStatus.expired => Icons.history_toggle_off,
    PlainStatus.cancelled => Icons.cancel_outlined,
  };
}
