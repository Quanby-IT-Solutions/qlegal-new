import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/brand/mascot_slot.dart';
import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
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
    this.onOpenNotifications,
    this.unreadNotifications = 0,
    this.onOpenProfile,
    this.initials,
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

  /// Opens the notification centre from the header. Null draws no bell.
  ///
  /// **Optional because the header is the route's to wire, not the screen's to assume.**
  /// This screen is mounted directly by the evidence harness and by its own tests, neither
  /// of which has a notification centre to open; a header that required one would make the
  /// screen untestable in isolation to gain nothing.
  final VoidCallback? onOpenNotifications;

  /// How many unread notifications the bell should mark. Zero draws no marker.
  final int unreadNotifications;

  /// Opens the user's profile from the header avatar. Null draws no avatar.
  final VoidCallback? onOpenProfile;

  /// The user's initials, drawn in the avatar. Null draws the generic glyph instead —
  /// a name we do not have is not a reason to show two letters we invented.
  final String? initials;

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

  /// Whether the status chips are showing.
  ///
  /// **Collapsed by default, which the reference sheet's single "Filter" control implies.**
  /// The chips are still the filter — this only decides whether they are on screen — so
  /// nothing about `WN-227`'s reasoning changes: they remain visible chips with counts
  /// rather than a dropdown, one tap away instead of zero. A filter already applied keeps
  /// them open, so the narrowing is never invisible.
  bool _filtersOpen = false;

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
            // A `ListView`, never a `SingleChildScrollView` — see `QRefreshable`'s doc
            // comment for why (`WN-183` follow-up, the iOS refresh-jitter fix).
            child: ListView(
              // Always scrollable, or a list shorter than the viewport cannot be pulled and
              // the gesture silently does nothing.
              physics: const AlwaysScrollableScrollPhysics(),
              padding: AppLayout.pagePadding,
              // See `QRefreshable.unboundedCacheExtent` — without it a control below the
              // fold can drop out of the semantics tree (SF-03).
              scrollCacheExtent: QRefreshable.unboundedCacheExtent,
              // One opaque page child, not an itemised list — see `QRefreshable`'s doc
              // comment for what leaving indexing on does to the semantics tree.
              addSemanticIndexes: false,
              children: <Widget>[
                // DES-22 on a tablet (`WN-242`): a list of documents 1366 points wide puts
                // the title at one edge and the status at the other.
                QReadableWidth(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      // The header the reference sheet draws: the mark, the bell and the
                      // avatar. Drawn only where the route supplied somewhere for them to go.
                      if (widget.onOpenNotifications != null ||
                          widget.onOpenProfile != null) ...<Widget>[
                        _ScreenHeader(
                          onOpenNotifications: widget.onOpenNotifications,
                          unread: widget.unreadNotifications,
                          onOpenProfile: widget.onOpenProfile,
                          initials: widget.initials,
                        ),
                        const SizedBox(height: AppSpacing.md),
                      ],

                      // **Title, its sentence, and Qee beside them.** The three are one
                      // block: he holds the document the words are about, so splitting them
                      // across the column would leave him illustrating whatever came next.
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              mainAxisSize: MainAxisSize.min,
                              children: <Widget>[
                                Semantics(
                                  header: true,
                                  child: Text(
                                    l10n.docListTitle,
                                    style: theme.textTheme.headlineLarge,
                                  ),
                                ),
                                const SizedBox(height: AppSpacing.xs),
                                Text(
                                  l10n.docListSubtitle,
                                  style: theme.textTheme.bodyMedium?.copyWith(
                                    color: theme.colorScheme.onSurfaceVariant,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(width: AppSpacing.sm),
                          const QMascotSlot(
                            pose: QeePose.holdingId,
                            height: AppSizing.illustrationMd,
                            semantics: QImageSemantics.decorative(),
                          ),
                        ],
                      ),
                      const SizedBox(height: AppSpacing.md),

                      // FR-DOC-09 / NFR-OFF-04 — the staleness indication, above the list so it
                      // is read before the rows it qualifies rather than after them.
                      if (widget.list.isStale) ...<Widget>[
                        QStaleNotice(
                          retrievedAt: widget.list.retrievedAt,
                          now: widget.now ?? DateTime.now(),
                        ),
                        const SizedBox(height: AppSpacing.md),
                      ],

                      if (!widget.list.isEmpty) ...<Widget>[
                        Row(
                          // **End, not start.** `QTextField` sets its label above the input,
                          // so aligning the tops put the filter control level with the word
                          // "Search" and floating above the box it belongs beside. Aligning
                          // the bottoms lands it on the field itself, which is where the
                          // reference sheet draws it.
                          crossAxisAlignment: CrossAxisAlignment.end,
                          children: <Widget>[
                            Expanded(
                              child: QTextField(
                                label: l10n.docListSearchHint,
                                controller: _search,
                                keyboardType: TextInputType.text,
                                autocorrect: false,
                              ),
                            ),
                            // The filter control only where there is more than one pile to
                            // choose between — see the chip row's own note.
                            if (counts.length > 1) ...<Widget>[
                              const SizedBox(width: AppSpacing.sm),
                              _FilterToggle(
                                isOpen: _filtersOpen,
                                isActive: filter != null,
                                onPressed: () => setState(
                                  () => _filtersOpen = !_filtersOpen,
                                ),
                              ),
                            ],
                          ],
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
                      if (counts.length > 1 && _filtersOpen) ...<Widget>[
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
                            detail: l10n.docListSectionInProgressDetail,
                            tone: QStatusTone.pending,
                            documents: shown.inProgress,
                            onOpen: widget.onOpen,
                            onGetHelp: widget.onGetHelp,
                          ),
                        if (shown.completed.isNotEmpty)
                          _Section(
                            title: l10n.docListSectionCompleted,
                            detail: l10n.docListSectionCompletedDetail,
                            tone: QStatusTone.success,
                            documents: shown.completed,
                            onOpen: widget.onOpen,
                            onGetHelp: widget.onGetHelp,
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

/// The header the reference sheet draws: the mark, the bell, the avatar.
///
/// **Built here rather than in the shell, for now.** `QAppShell` owns the *bottom* bar and
/// draws no top chrome, so there is nowhere shared to put this yet. It is written as its
/// own widget with no dependency on this screen so that moving it into the shell later is
/// a relocation rather than a rewrite — which is the shape this wants once a second screen
/// needs the same header.
class _ScreenHeader extends StatelessWidget {
  const _ScreenHeader({
    required this.onOpenNotifications,
    required this.unread,
    required this.onOpenProfile,
    required this.initials,
  });

  final VoidCallback? onOpenNotifications;
  final int unread;
  final VoidCallback? onOpenProfile;
  final String? initials;

  /// The avatar's diameter. At [AppSizing.minTouchTarget] it is its own tap target
  /// without needing to be padded into one.
  static const double _avatarSize = AppSizing.minTouchTarget;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return Row(
      children: <Widget>[
        const Expanded(
          child: Align(
            alignment: AlignmentDirectional.centerStart,
            // DES-11: the lockup names the product, so it is not decorative.
            child: QBrandLockup(
              height: AppSizing.brandLockupHeight,
              semantics: QImageSemantics.informative('Quanby Legal'),
            ),
          ),
        ),
        if (onOpenNotifications != null)
          QTapTarget(
            child: IconButton(
              onPressed: onOpenNotifications,
              tooltip: l10n.navNotifications,
              icon: Stack(
                clipBehavior: Clip.none,
                children: <Widget>[
                  const Icon(Icons.notifications_outlined),
                  if (unread > 0)
                    PositionedDirectional(
                      top: -AppSpacing.xxs,
                      end: -AppSpacing.xxs,
                      // **A marker, not a count.** The exact number lives in the
                      // notification centre; here it would be a two-digit label inside a
                      // ten-point dot. It is announced rather than drawn, so a
                      // screen-reader user is told there is something unread (SF-07,
                      // SF-30) — the dot alone would tell them nothing.
                      child: Semantics(
                        label: l10n.notUnread,
                        child: Container(
                          height: AppSizing.unreadDot,
                          width: AppSizing.unreadDot,
                          decoration: BoxDecoration(
                            color: theme.colorScheme.error,
                            shape: BoxShape.circle,
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
        if (onOpenProfile != null) ...<Widget>[
          const SizedBox(width: AppSpacing.xxs),
          QTapTarget(
            child: Semantics(
              button: true,
              label: l10n.docListOpenProfile,
              excludeSemantics: true,
              child: InkWell(
                onTap: onOpenProfile,
                customBorder: const CircleBorder(),
                child: Container(
                  height: _avatarSize,
                  width: _avatarSize,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: theme.colorScheme.primaryContainer,
                    shape: BoxShape.circle,
                  ),
                  child: initials == null
                      ? Icon(
                          Icons.person_outline,
                          color: theme.colorScheme.primary,
                        )
                      : Text(
                          initials!,
                          style: theme.textTheme.labelMedium?.copyWith(
                            color: theme.colorScheme.primary,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                ),
              ),
            ),
          ),
        ],
      ],
    );
  }
}

/// The control that shows and hides the status chips.
///
/// Icon **and** word (SF-07, DES-27): "Filter" is what the reference sheet labels it, and
/// the sliders glyph alone would leave a control whose meaning has to be guessed.
class _FilterToggle extends StatelessWidget {
  const _FilterToggle({
    required this.isOpen,
    required this.isActive,
    required this.onPressed,
  });

  final bool isOpen;

  /// Whether a status is currently selected — drawn as a filled state, so a narrowed list
  /// never looks like a complete one.
  final bool isActive;

  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final Color foreground = isActive
        ? theme.colorScheme.onPrimaryContainer
        : theme.colorScheme.primary;

    return QTapTarget(
      child: Semantics(
        button: true,
        expanded: isOpen,
        label: l10n.docListFilterAction,
        excludeSemantics: true,
        child: InkWell(
          onTap: onPressed,
          borderRadius: AppRadius.mdAll,
          child: Container(
            padding: const EdgeInsets.symmetric(
              horizontal: AppSpacing.sm,
              vertical: AppSpacing.xs,
            ),
            constraints: const BoxConstraints(
              minHeight: AppSizing.minTouchTarget,
              minWidth: AppSizing.minTouchTarget,
            ),
            decoration: BoxDecoration(
              color: isActive
                  ? theme.colorScheme.primaryContainer
                  : theme.colorScheme.surfaceContainerLowest,
              borderRadius: AppRadius.mdAll,
              border: Border.all(
                color: isActive
                    ? theme.colorScheme.primary
                    : theme.colorScheme.outlineVariant,
                width: isActive
                    ? AppSizing.borderWidthSelected
                    : AppSizing.borderWidth,
              ),
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              mainAxisAlignment: MainAxisAlignment.center,
              children: <Widget>[
                Icon(Icons.tune, size: AppSizing.iconMd, color: foreground),
                Text(
                  l10n.docListFilterAction,
                  style: theme.textTheme.labelSmall?.copyWith(
                    color: foreground,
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
  static const double _chipFurniture = 88;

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

class _Section extends StatelessWidget {
  const _Section({
    required this.documents,
    required this.onOpen,
    required this.onGetHelp,
    this.title,
    this.detail,
    this.tone,
  });

  /// Null under a status filter, where the chip is the heading.
  final String? title;

  /// The sentence under the heading, defining the pile.
  final String? detail;

  /// Colours the heading's disc. Null draws no disc.
  final QStatusTone? tone;

  final List<DocumentSummary> documents;
  final void Function(DocumentSummary) onOpen;
  final void Function(DocumentSummary) onGetHelp;

  /// The diameter of the disc beside a heading.
  static const double _discSize = AppSizing.iconLg + AppSpacing.sm;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final QSemanticColors semantic = context.semanticColors;

    final (Color ink, Color disc, IconData glyph) = switch (tone) {
      QStatusTone.success => (
        semantic.success,
        semantic.successContainer,
        Icons.check,
      ),
      _ => (semantic.warning, semantic.warningContainer, Icons.schedule),
    };

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        if (title != null) ...<Widget>[
          Semantics(
            header: true,
            // **The count is spoken as a sentence and drawn as a bracket.** The reference
            // sheet writes "In Progress (2)"; read aloud that is a heading followed by a
            // punctuation mark, so the ear gets the phrase the catalogue already has for
            // counting documents.
            label: '${title!}. ${l10n.docListFilterCount(documents.length)}',
            excludeSemantics: true,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                if (tone != null) ...<Widget>[
                  Container(
                    height: _discSize,
                    width: _discSize,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: disc,
                      shape: BoxShape.circle,
                    ),
                    child: Icon(glyph, size: AppSizing.iconSm, color: ink),
                  ),
                  const SizedBox(width: AppSpacing.sm),
                ],
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      // **Two spans, not one string.** The reference sheet sets the
                      // heading bold and its tally in a lighter weight beside it, and
                      // keeping them separate also keeps "In Progress" a findable string
                      // rather than one that only exists glued to a number.
                      Wrap(
                        crossAxisAlignment: WrapCrossAlignment.center,
                        spacing: AppSpacing.xxs,
                        children: <Widget>[
                          Text(
                            title!,
                            style: theme.textTheme.titleMedium?.copyWith(
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          Text(
                            l10n.docListSectionCount(documents.length),
                            style: theme.textTheme.titleMedium?.copyWith(
                              color: theme.colorScheme.onSurfaceVariant,
                            ),
                          ),
                        ],
                      ),
                      if (detail != null)
                        Text(
                          detail!,
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                        ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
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
    // The count is a property of this row, not of the status, so it is passed here and
    // nowhere else — the filter chips above use the same statuses over many documents.
    final String label = status.labelOf(l10n, offerCount: document.offerCount);
    final String? detail = status.detailOf(l10n);
    // **The date says what happened, not just when.** A bare "Apr 28, 2025" on a row
    // leaves the user deciding whether it is when they uploaded it, when it was last
    // touched, or when something falls due.
    final String? date = document.updatedAt == null
        ? null
        : status == PlainStatus.notarized
        ? l10n.docListNotarizedOn(PhFormats.date(document.updatedAt!))
        : l10n.docListUpdatedOn(PhFormats.date(document.updatedAt!));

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
              _FileTile(status: status),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: <Widget>[
                    Text(
                      document.title,
                      style: theme.textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.xxs),
                    // **A badge again, where this row used to set the status as a line.**
                    // The note that replaced it reasoned that a chip beside the *title*
                    // would fight it for one row's width once the words got longer — which
                    // was true of that layout and is not of this one: the badge now has the
                    // row to itself, under the title, and `QStatusBadge` pads rather than
                    // fixes its height, so a long Filipino status wraps instead of clipping.
                    QStatusBadge(
                      label: label,
                      tone: _toneFor(status),
                      // **The status's own glyph, not the tone's.** Eight of the eleven
                      // statuses share the amber "in progress" tone, so taking the icon
                      // from the tone would render them as one mark in greyscale — which
                      // is precisely the failure SF-07 and AC-A-03 exist to catch.
                      icon: _iconFor(status),
                    ),
                    if (document.reference != null) ...<Widget>[
                      const SizedBox(height: AppSpacing.xxs),
                      Text(
                        l10n.docListReference(document.reference!),
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ],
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
    // Several prices to compare, which is a list rather than a receipt.
    PlainStatus.offersReady => Icons.checklist_outlined,
    PlainStatus.sessionLive => Icons.videocam_outlined,
    PlainStatus.readyToSign => Icons.edit_outlined,
    PlainStatus.invitedToSign => Icons.mail_outline,
    PlainStatus.notarized => Icons.verified_outlined,
    PlainStatus.expired => Icons.history_toggle_off,
    PlainStatus.cancelled => Icons.cancel_outlined,
  };

  /// Which badge tone carries a status.
  ///
  /// Finished work is green; anything still moving is the amber [QStatusTone.pending];
  /// anything that has stopped without finishing is neutral, never red — a cancelled
  /// document is not an error, and colouring it as one would tell the user something
  /// went wrong when they are the one who cancelled it.
  static QStatusTone _toneFor(PlainStatus status) => switch (status) {
    PlainStatus.notarized => QStatusTone.success,
    PlainStatus.cancelled ||
    PlainStatus.expired ||
    PlainStatus.unknown => QStatusTone.neutral,
    PlainStatus.needsAnotherCopy => QStatusTone.warning,
    _ => QStatusTone.pending,
  };
}

/// The tile that leads a row — the reference sheet's coloured page glyph.
///
/// **Tinted by outcome rather than by file type.** The sheet shows a purple tile for work
/// in progress and a green one for a finished document, which is the distinction the user
/// is scanning for. Colouring by extension instead would make a PDF and a DOCX look
/// different while a finished document and an unstarted one looked the same.
///
/// Decorative: the row already announces its status in words, and the badge beside the
/// title carries it a second time (SF-07). A third announcement would be noise.
class _FileTile extends StatelessWidget {
  const _FileTile({required this.status});

  final PlainStatus status;

  static const double _size = AppSizing.illustrationSm - AppSpacing.md;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final QSemanticColors semantic = context.semanticColors;
    final bool done = status == PlainStatus.notarized;

    return ExcludeSemantics(
      child: Container(
        height: _size,
        width: _size,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: done
              ? semantic.successContainer
              : theme.colorScheme.primaryContainer,
          borderRadius: AppRadius.mdAll,
        ),
        child: QIcon(
          done ? QIcons.receiveDocument : QIcons.notarizeDocument,
          size: AppSizing.iconLg,
          color: done ? semantic.success : theme.colorScheme.primary,
        ),
      ),
    );
  }
}
