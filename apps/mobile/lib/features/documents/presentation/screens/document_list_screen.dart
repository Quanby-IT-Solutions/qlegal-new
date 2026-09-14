import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/a11y/semantics_defaults.dart';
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

  /// The status the list is narrowed to, or null for all of them.
  ///
  /// Held here rather than pushed up: it is a way of looking at the list, not a fact about
  /// it, and a refresh that reset the user's filter would be a refresh that moved their
  /// documents while they were reading.
  PlainStatus? _filter;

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
    final DocumentList searched = widget.list.search(query);

    // **Counted before the status filter, never after.** Counting the filtered list would
    // leave every chip but the selected one reading zero, which is the one number on the
    // row that cannot be useful.
    final Map<PlainStatus, int> counts = searched.countsByStatus;

    // A filter whose pile has emptied — the last cancelled document was refiled, or the
    // search excluded it — falls back to all rather than showing a screen with nothing on
    // it and a chip insisting something is selected.
    final PlainStatus? filter = counts.containsKey(_filter) ? _filter : null;
    final DocumentList shown = searched.whereStatus(filter);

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
              // DES-22 on a tablet (`WN-242`): a list of documents 1366 points wide puts
              // the title at one edge and the status at the other.
              child: QReadableWidth(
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
                      const SizedBox(height: AppSpacing.sm),
                    ],

                    // **The status filter, above the rows it narrows** (`WN-227`). The list
                    // was one scroll through everything, so "which of mine is waiting on a
                    // quote?" was answered by reading every row. Only statuses the user
                    // actually has get a chip, and each carries its count, so the row doubles
                    // as the summary the screen never had.
                    //
                    // Drawn only when there is more than one pile: a single chip beside
                    // "All" is two controls that do the same thing.
                    if (counts.length > 1) ...<Widget>[
                      _StatusFilterRow(
                        counts: counts,
                        selected: filter,
                        total: searched.documents.length,
                        onSelect: (PlainStatus? status) =>
                            setState(() => _filter = status),
                      ),
                      const SizedBox(height: AppSpacing.md),
                    ],

                    if (widget.list.isEmpty)
                      QGuidanceSlot(
                        title: l10n.docListEmptyTitle,
                        message: l10n.docListEmptyBody,
                        tone: QCardTone.tinted,
                        // Decorative: the title and body already say there is nothing here
                        // and what will fill it. The picture repeats that, it does not add
                        // to it — so announcing it would be noise (DES-11, SF-30).
                        mascot: const QIllustration(
                          QIllustrations.addDocument,
                          height: AppSizing.illustrationSm,
                          semantics: QImageSemantics.decorative(),
                        ),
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
                    else if (filter != null)
                      // **No section headings under a filter.** The chip already names the
                      // one status on screen, and "In Progress" over a list of cancelled
                      // documents — which is where `isFinished` would put them — would
                      // contradict it.
                      _Section(
                        documents: shown.documents,
                        onOpen: widget.onOpen,
                        onGetHelp: widget.onGetHelp,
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
      ),
    );
  }
}

/// The status filter — one chip per pile the user actually has (`WN-227`).
///
/// **Chips rather than a dropdown or tabs.** A dropdown hides the counts behind a tap, and
/// the counts are half the point: the row answers "what is waiting on me?" without
/// selecting anything. Tabs would fix the set at build time, but which statuses a person
/// has varies — most have three, and a fixed row of ten would be mostly empty categories.
///
/// **The labels are the row labels.** Every chip reuses `PlainStatus.labelOf`, the same
/// approved string the document rows carry, so the filter and the thing it filters cannot
/// drift into two vocabularies for one state.
class _StatusFilterRow extends StatelessWidget {
  const _StatusFilterRow({
    required this.counts,
    required this.selected,
    required this.total,
    required this.onSelect,
  });

  final Map<PlainStatus, int> counts;
  final PlainStatus? selected;
  final int total;
  final void Function(PlainStatus?) onSelect;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;

    return Semantics(
      // Says what changed, for a user who cannot see the list shorten under them.
      liveRegion: true,
      label: selected == null
          ? null
          : l10n.docListFilterSelected(
              selected!.labelOf(l10n),
              l10n.docListFilterCount(counts[selected] ?? 0),
            ),
      // **Wrapped, not a horizontal strip.** A scrolling row puts the later piles —
      // "Notarized", "Cancelled" — off the right edge, which is the same "it is all
      // hidden below/beside the fold" the filter exists to fix, and it hides them behind
      // a swipe (SF-14). Wrapping costs a second line and shows every pile at once, which
      // is what makes the row readable as a summary.
      // **Every chip capped at the line width** (DES-20, SF-03). `Wrap` hands its children
      // unbounded width, so a chip wider than the screen does not wrap — it overflows its
      // line and the label is cut off mid-word. At 200% text scale "Waiting for notary 1"
      // lost its last word and its count, which on a filter row means losing the number
      // that is half the reason the row exists. Capped, the label wraps inside the chip
      // and the chip grows taller instead.
      child: LayoutBuilder(
        builder: (BuildContext context, BoxConstraints constraints) => Wrap(
          spacing: AppSpacing.xs, // SF-11's minimum between adjacent controls.
          runSpacing: AppSpacing.xs,
          children: <Widget>[
            _FilterChip(
              label: l10n.docListFilterAll,
              count: total,
              isSelected: selected == null,
              maxWidth: constraints.maxWidth,
              onSelected: () => onSelect(null),
            ),
            for (final MapEntry<PlainStatus, int> entry in counts.entries)
              _FilterChip(
                label: entry.key.labelOf(l10n),
                count: entry.value,
                isSelected: selected == entry.key,
                maxWidth: constraints.maxWidth,
                onSelected: () => onSelect(entry.key),
              ),
          ],
        ),
      ),
    );
  }
}

class _FilterChip extends StatelessWidget {
  const _FilterChip({
    required this.label,
    required this.count,
    required this.isSelected,
    required this.maxWidth,
    required this.onSelected,
  });

  final String label;
  final int count;
  final bool isSelected;

  /// The widest this chip may be — the row's own width. See [_StatusFilterRow].
  final double maxWidth;

  /// Width the chip spends on its tick, its gaps and its padding, before any label.
  static const double _chipFurniture =
      AppSizing.iconSm + AppSpacing.xxs + AppSpacing.sm * 2 + AppSpacing.xs * 2;

  final VoidCallback onSelected;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;

    final ThemeData theme = Theme.of(context);

    return QTapTarget(
      child: ConstrainedBox(
        constraints: BoxConstraints(maxWidth: maxWidth),
        child: FilterChip(
          selected: isSelected,
          onSelected: (bool _) => onSelected(),
          // **Never re-selectable into nothing.** `FilterChip` reports the new value, and
          // honouring a `false` would let a tap on the selected chip clear the filter — a
          // second, undiscoverable way to do what the "All" chip does visibly.

          // **The tick is the point, not decoration** (SF-07). Selection carried by fill
          // colour alone is exactly what the criterion forbids, and the first render proved
          // why: the selected chip lost its outline to the page background and read as a
          // heading rather than the control it is.
          showCheckmark: true,
          checkmarkColor: theme.colorScheme.onPrimaryContainer,
          selectedColor: theme.colorScheme.primaryContainer,
          side: BorderSide(
            color: isSelected
                ? theme.colorScheme.primary
                : theme.colorScheme.outlineVariant,
          ),
          labelStyle: theme.textTheme.labelLarge?.copyWith(
            color: isSelected
                ? theme.colorScheme.onPrimaryContainer
                : theme.colorScheme.onSurfaceVariant,
          ),
          // "Cancelled, 3 documents" rather than "Cancelled 3": the number is a count, and a
          // screen reader reading the digit alone gives it no noun. The eye gets the short
          // form, the ear gets the sentence.
          label: Semantics(
            label: '$label, ${l10n.docListFilterCount(count)}',
            excludeSemantics: true,
            // **The label, not the chip, is what has to be told how wide it may be.**
            // Capping the chip alone left the text laying itself out unbounded and being
            // clipped inside it — at 200% "Waiting for notary  1" lost its last word and
            // its count, which on a filter row is half of what the chip is for. The
            // reserve is the chip's own furniture: tick, gap and padding.
            child: ConstrainedBox(
              constraints: BoxConstraints(
                maxWidth: (maxWidth - _chipFurniture).clamp(
                  AppSizing.minTouchTarget,
                  double.infinity,
                ),
              ),
              // `Chip` puts a `softWrap: false` default style over its label, which is
              // what turned a too-long label into a fade instead of a second line. The
              // `Text`'s own values win over the inherited ones.
              child: Text(
                '$label  $count',
                softWrap: true,
                // `maxLines` is inherited too, and `Chip`'s default is 1 — so wrapping
                // alone still truncated, one line lower down. Three is enough for the
                // longest status at 200%; the chip grows to fit rather than cutting.
                maxLines: 3,
                overflow: TextOverflow.visible,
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
            QIcon(QIcons.warning, color: theme.colorScheme.onSurfaceVariant),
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
    required this.documents,
    required this.onOpen,
    required this.onGetHelp,
    this.title,
  });

  /// Null under a status filter, where the chip is the heading.
  final String? title;
  final List<DocumentSummary> documents;
  final void Function(DocumentSummary) onOpen;
  final void Function(DocumentSummary) onGetHelp;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        if (title != null) ...<Widget>[
          Semantics(
            header: true,
            child: Text(title!, style: theme.textTheme.titleMedium),
          ),
          const SizedBox(height: AppSpacing.xs),
        ],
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
      padding: const EdgeInsets.all(AppSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              DecoratedBox(
                decoration: BoxDecoration(
                  color: theme.colorScheme.primaryContainer,
                  borderRadius: AppRadius.controlAll,
                ),
                child: Padding(
                  padding: const EdgeInsets.all(AppSpacing.xs),
                  child: QIcon(
                    _iconFor(status),
                    color: theme.colorScheme.primary,
                  ),
                ),
              ),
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
                QIcon(QIcons.next, color: theme.colorScheme.onSurfaceVariant),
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
                  icon: const QIcon(QIcons.support, size: AppSizing.iconSm),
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
  static String _iconFor(PlainStatus status) => switch (status) {
    PlainStatus.beingChecked || PlainStatus.unknown => QIcons.clock,
    PlainStatus.needsAnotherCopy => QIcons.retry,
    PlainStatus.waitingForNotary => QIcons.trackStatus,
    PlainStatus.quoteReady => QIcons.receipt,
    PlainStatus.sessionLive => QIcons.videoSession,
    PlainStatus.readyToSign => QIcons.signature,
    PlainStatus.invitedToSign => QIcons.inviteSigner,
    PlainStatus.notarized => QIcons.notarizedDocument,
    PlainStatus.expired => QIcons.warning,
    PlainStatus.cancelled => QIcons.close,
  };
}
