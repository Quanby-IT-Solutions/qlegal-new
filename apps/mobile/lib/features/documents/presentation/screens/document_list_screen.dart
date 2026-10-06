import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';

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

  /// Opens the notifications centre from the header bell. Null draws no bell.
  final VoidCallback? onOpenNotifications;

  /// How many notifications are unread, for the bell's count.
  final int unreadNotifications;

  /// Opens the user's profile from the header avatar. Null draws no avatar.
  final VoidCallback? onOpenProfile;

  /// The user's initials, drawn in the avatar. Null draws the generic glyph instead —
  /// a name we do not have is not a reason to show two letters we invented.
  final String? initials;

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

  /// Which product the list is narrowed to, or null for both (`WN-284`).
  ///
  /// **The screen holds two products and could only filter one of them.** A consultation
  /// is in this list because for the client it is the only handle on the booking there is,
  /// and only two of its states — booked, and complete — say so in the status. The other
  /// five (waiting for a quote, paid, in session, cancelled, expired) are the same words a
  /// notarisation uses, so "show me my consultations" had no answer at all.
  ///
  /// **One selection, not two.** The first build of this gave the kind a row of its own
  /// above the statuses, which composed — cancelled consultations only — and cost a
  /// second block of wrapped chips: with both rows drawn, the first document sat below
  /// the fold on a 390pt phone, which is the problem the filter was added to solve, moved
  /// up the screen. Kinds and statuses are both *piles*, the user does not hold a
  /// taxonomy, and one row of piles answers "show me my consultations" in one tap. The
  /// composition case is served by the two statuses that already name the product, and by
  /// search.
  AppointmentPurpose? _kind;

  /// Narrows the list to one pile, clearing whichever one was held before.
  void _selectPile({
    PlainStatus? status,
    AppointmentPurpose? purpose,
  }) => setState(() {
    _filter = status;
    _kind = purpose;
    // A narrower list is a new list: page one of it, not page three of the one
    // before it (`WN-283`).
    _shown = _pageSize;
  });

  /// How many rows are on screen (`WN-283`).
  ///
  /// **Every document the account has was built on every frame.** The list is one
  /// `Column` of rows inside a scroll view, so a user with 300 documents had 300 cards —
  /// each a card, four `Text`s, a badge and two actions — laid out before the first
  /// paint, rebuilt on every keystroke in the search field, and held in memory for as
  /// long as the tab was alive (`WN-161` keeps it alive). The screen does not get slow
  /// gradually; it gets slow in proportion to how much the user has used the product.
  ///
  /// A window rather than a lazy builder, and the reason is the a11y contract: these
  /// screens pass [QRefreshable.unboundedCacheExtent] precisely so nothing below the fold
  /// leaves the semantics tree (SF-03), which a lazily-built list would undo. Everything
  /// drawn is real and reachable; what is not drawn is honestly reported as not drawn,
  /// with the control that draws it.
  int _shown = _pageSize;

  /// How many more each extension adds. Small enough that the first paint is cheap,
  /// large enough that a scroll does not pause every half screen.
  static const int _pageSize = 20;

  /// How close to the end a scroll gets before the next page is added.
  ///
  /// Roughly three rows of slack, so the list reads as continuous rather than as a wall
  /// the user has to tap through — the button below stays for anyone who never scrolls
  /// (a screen reader moves by element, not by gesture) and for the moment the list is
  /// shorter than the viewport.
  static const double _extendWithin = 400;

  final ScrollController _scroll = ScrollController();

  @override
  void initState() {
    super.initState();
    // A search narrows the list, so the window starts again: typing three letters must
    // not leave the user looking at page five of the old result.
    _search.addListener(() => setState(() => _shown = _pageSize));
    _scroll.addListener(_extendNearTheEnd);
  }

  @override
  void dispose() {
    _search.dispose();
    _scroll.dispose();
    super.dispose();
  }

  /// Adds a page as the end comes into reach.
  void _extendNearTheEnd() {
    if (!_scroll.hasClients || !_hasMore) return;
    final ScrollPosition position = _scroll.position;
    if (!position.hasContentDimensions) return;
    if (position.extentAfter > _extendWithin) return;
    // During a scroll, so never synchronously: `setState` inside a scroll notification
    // relayouts the viewport mid-frame.
    WidgetsBinding.instance.addPostFrameCallback((Duration _) {
      if (mounted && _hasMore) setState(() => _shown += _pageSize);
    });
  }

  /// Whether the last build had rows it did not draw. Read by the scroll listener, which
  /// has no access to the lists `build` computed.
  bool _hasMore = false;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String query = _search.text.trim();
    final DocumentList searched = widget.list.search(query);

    // **Every pile counted on the same list, and counted before anything is narrowed.**
    // Counting what the selection left would leave every chip but the selected one
    // reading zero, which is the one number on the row that cannot be useful.
    //
    // The two products come first because they are the coarser question (`WN-284`), and
    // only when the account has both: one kind means one chip that does what "All"
    // already does.
    final Map<AppointmentPurpose, int> kinds = searched.countsByPurpose;
    final Map<PlainStatus, int> counts = searched.countsByStatus;

    // A pile that has emptied — the last cancelled document was refiled, or the search
    // excluded it — falls back to all rather than showing a screen with nothing on it and
    // a chip insisting something is selected.
    final PlainStatus? filter = counts.containsKey(_filter) ? _filter : null;
    final AppointmentPurpose? kind =
        kinds.length > 1 && kinds.containsKey(_kind) ? _kind : null;
    final DocumentList shown = searched.wherePurpose(kind).whereStatus(filter);

    // The window (`WN-283`). Counted across the whole result in the order it is drawn, so
    // "In progress" fills before "Completed" starts and a page never ends mid-section for
    // a reason the user cannot see.
    final int total = shown.documents.length;
    final int visible = _shown < total ? _shown : total;
    _hasMore = visible < total;
    final DateTime now = widget.now ?? DateTime.now();
    final List<DocumentSummary> upcoming = shown
        .upcomingSessions(now)
        .take(visible)
        .toList();
    final List<DocumentSummary> inProgress = shown
        .inProgressWithoutSession(now)
        .take(visible - upcoming.length)
        .toList();
    final List<DocumentSummary> completed = shown.completed
        .take(visible - upcoming.length - inProgress.length)
        .toList();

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
            // **A `ListView`, never a `SingleChildScrollView`** — the iOS refresh-jitter
            // fix `QRefreshable`'s doc comment describes, which named four screens and
            // missed this one (`WN-283`). The same three options as the notification
            // centre, for the same reasons, including the cache extent that keeps every
            // drawn row in the semantics tree (SF-03).
            child: ListView(
              controller: _scroll,
              // Always scrollable, or a list shorter than the viewport cannot be pulled and
              // the gesture silently does nothing.
              physics: const AlwaysScrollableScrollPhysics(),
              padding: AppLayout.pagePadding,
              scrollCacheExtent: QRefreshable.unboundedCacheExtent,
              addSemanticIndexes: false,
              children: <Widget>[
                // DES-22 on a tablet (`WN-242`): a list of documents 1366 points wide puts
                // the title at one edge and the status at the other.
                QReadableWidth(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      // **The mark comes from one place or the other, never both.**
                      // `QScreenHeader` draws the lockup itself alongside the bell and the
                      // avatar; adding it here as well put two NotarioPH marks one under
                      // the other. The header wins where the route gave its controls
                      // somewhere to go, and the bare lockup stands in where it did not.
                      if (widget.onOpenNotifications != null ||
                          widget.onOpenProfile != null) ...<Widget>[
                        QScreenHeader(
                          onOpenNotifications: widget.onOpenNotifications,
                          unread: widget.unreadNotifications,
                          onOpenProfile: widget.onOpenProfile,
                          initials: widget.initials,
                        ),
                        const SizedBox(height: AppSpacing.sm),
                      ] else
                        QBrandLockup(
                          height: AppSizing.brandLockupHeight,
                          semantics: QImageSemantics.informative(l10n.appTitle),
                        ),
                      // Sentence case: the letter-spaced eyebrow belongs to Welcome alone (`NPH-UI-5`).
                      Text(
                        l10n.authEyebrow,
                        style: theme.textTheme.labelLarge?.copyWith(
                          color: theme.colorScheme.primary,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.xxs),
                      Semantics(
                        header: true,
                        // NTF-22: "documents" broke mid-word at 310%.
                        child: QWordSafeText(
                          l10n.docListTitle,
                          style: theme.textTheme.displaySmall,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.xxs),
                      Text(
                        // **The reference's line says "notarization requests", and this
                        // list holds consultations too** (`WN-284`). Swapped rather than
                        // rewritten: a client who has never booked a consultation is not
                        // told this screen manages one.
                        widget.list.countsByPurpose.containsKey(
                              AppointmentPurpose.consultation,
                            )
                            ? l10n.docListSubtitleWithConsultations
                            : l10n.docListSubtitle,
                        style: theme.textTheme.bodyLarge?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.md),

                      // FR-DOC-09 / NFR-OFF-04 — the staleness indication, above the list so it
                      // is read before the rows it qualifies rather than after them.
                      if (widget.list.isStale) ...<Widget>[
                        _OfflineBanner(onRetry: widget.onRefresh),
                        const SizedBox(height: AppSpacing.md),
                      ],

                      if (!widget.list.isEmpty) ...<Widget>[
                        QTextField(
                          label: l10n.docListSearchHint,
                          controller: _search,
                          keyboardType: TextInputType.text,
                          autocorrect: false,
                          // The magnifier inside the box rather than on a tinted tile
                          // beside it: the reference's search is a single line with a
                          // placeholder, and the boxed field's label-above-input shape
                          // turns that one line into a tall card with an empty second row.
                          prefixIcon: const Icon(Icons.search),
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
                      // **One row of piles: the two products, then the statuses**
                      // (`WN-284`). Drawn when there is more than one pile to choose
                      // between, which is the same rule it always kept.
                      if (kinds.length + counts.length > 2) ...<Widget>[
                        _PileFilterRow(
                          kinds: kinds.length > 1
                              ? kinds
                              : const <AppointmentPurpose, int>{},
                          counts: counts,
                          selectedKind: kind,
                          selectedStatus: filter,
                          total: searched.documents.length,
                          onSelectStatus: (PlainStatus? status) =>
                              _selectPile(status: status),
                          onSelectKind: (AppointmentPurpose purpose) =>
                              _selectPile(purpose: purpose),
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
                          documents: shown.documents.take(visible).toList(),
                          onOpen: widget.onOpen,
                          onGetHelp: widget.onGetHelp,
                        )
                      else ...<Widget>[
                        // **What the user has to be at, before what they have to do**
                        // (`WN-285`). A booked session is the only row on this screen
                        // with a deadline attached to a person's calendar, and ordering
                        // the whole list by `updatedAt` buried it under whatever was
                        // touched most recently.
                        if (upcoming.isNotEmpty)
                          _Section(
                            title: l10n.docListSectionUpcoming,
                            documents: upcoming,
                            onOpen: widget.onOpen,
                            onGetHelp: widget.onGetHelp,
                          ),
                        if (inProgress.isNotEmpty)
                          _Section(
                            title: l10n.docListSectionInProgress,
                            documents: inProgress,
                            onOpen: widget.onOpen,
                            onGetHelp: widget.onGetHelp,
                          ),
                        if (completed.isNotEmpty)
                          _Section(
                            title: l10n.docListSectionCompleted,
                            documents: completed,
                            onOpen: widget.onOpen,
                            onGetHelp: widget.onGetHelp,
                          ),
                      ],

                      // **How much of the list is on screen, and the way to see the rest**
                      // (`WN-283`). A list that simply stops reads as a list that ended;
                      // this says it has not, in a number, with the control that continues
                      // it. The scroll adds pages on its own as the end comes near — the
                      // button is what makes that reachable without a gesture (SF-05), and
                      // what answers it for a list shorter than the viewport.
                      if (_hasMore) ...<Widget>[
                        const SizedBox(height: AppSpacing.xs),
                        Semantics(
                          liveRegion: true,
                          child: Text(
                            l10n.docListShowingCount(visible, total),
                            style: theme.textTheme.bodyMedium?.copyWith(
                              color: theme.colorScheme.onSurfaceVariant,
                            ),
                          ),
                        ),
                        const SizedBox(height: AppSpacing.xs),
                        QButton.secondary(
                          label: l10n.docListShowMore,
                          onPressed: () => setState(() => _shown += _pageSize),
                          analyticsAction: 'documents_show_more',
                        ),
                        const SizedBox(height: AppSpacing.md),
                      ],

                      // **After the rows, not before them.** The banner above says the list
                      // is old; this says how old and what to do about it, and the reference
                      // sets it where the user arrives having already read the documents it
                      // qualifies.
                      if (widget.list.isStale) ...<Widget>[
                        const SizedBox(height: AppSpacing.sm),
                        _LastUpdatedCard(
                          retrievedAt: widget.list.retrievedAt,
                          now: widget.now ?? DateTime.now(),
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
/// The piles the list can be narrowed to (`WN-227`, `WN-284`).
///
/// **One row, two kinds of pile.** The statuses answer "where has it got to"; the two
/// products answer "what kind of thing is it", and until `WN-284` only the first question
/// could be asked — a consultation says so in two of its seven states and is word for word
/// a notarisation in the other five.
///
/// They sit in one single-select row rather than in two composable ones. Two rows was the
/// first build: it allowed cancelled-consultations-only, and it cost a second block of
/// wrapped chips that pushed the first document off a 390pt screen — the one-long-scroll
/// problem this row exists to fix, moved to the top of the page. A pile is a pile; the
/// user does not hold a taxonomy, and the composition that is actually asked for is
/// already named by `Consultation booked` and `Consultation complete`.
///
/// **Wrapped, not a horizontal strip.** A scrolling row puts the later piles off the right
/// edge, which is the same "it is all hidden beside the fold" the row exists to fix, and
/// it hides them behind a swipe (SF-14). Wrapping costs a line and shows every pile at
/// once, which is what makes the row readable as a summary.
///
/// **Every chip capped at the line width** (DES-20, SF-03). `Wrap` hands its children
/// unbounded width, so a chip wider than the screen does not wrap — it overflows its line
/// and the label is cut off mid-word. At 200% "Waiting for notary 1" lost its last word
/// and its count, which on a filter row means losing the number that is half the point.
class _PileFilterRow extends StatelessWidget {
  const _PileFilterRow({
    required this.kinds,
    required this.counts,
    required this.selectedKind,
    required this.selectedStatus,
    required this.total,
    required this.onSelectStatus,
    required this.onSelectKind,
  });

  /// The two products, or empty where the account has only one of them.
  final Map<AppointmentPurpose, int> kinds;

  final Map<PlainStatus, int> counts;
  final AppointmentPurpose? selectedKind;
  final PlainStatus? selectedStatus;
  final int total;
  final void Function(PlainStatus?) onSelectStatus;
  final void Function(AppointmentPurpose) onSelectKind;

  static String _kindLabelOf(AppL10n l10n, AppointmentPurpose purpose) =>
      switch (purpose) {
        AppointmentPurpose.notarization => l10n.docListKindNotarizations,
        AppointmentPurpose.consultation => l10n.docListKindConsultations,
      };

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final String? selectedLabel = switch ((selectedKind, selectedStatus)) {
      (final AppointmentPurpose purpose?, _) => _kindLabelOf(l10n, purpose),
      (_, final PlainStatus status?) => status.labelOf(l10n),
      _ => null,
    };
    final int selectedCount =
        (selectedKind == null ? null : kinds[selectedKind]) ??
        (selectedStatus == null ? null : counts[selectedStatus]) ??
        0;

    return Semantics(
      // Says what changed, for a user who cannot see the list shorten under them.
      liveRegion: true,
      label: selectedLabel == null
          ? null
          : l10n.docListFilterSelected(
              selectedLabel,
              l10n.docListFilterCount(selectedCount),
            ),
      child: LayoutBuilder(
        builder: (BuildContext context, BoxConstraints constraints) => Wrap(
          spacing: AppSpacing.xs, // SF-11's minimum between adjacent controls.
          runSpacing: AppSpacing.xs,
          children: <Widget>[
            _FilterChip(
              label: l10n.docListFilterAll,
              count: total,
              isSelected: selectedKind == null && selectedStatus == null,
              maxWidth: constraints.maxWidth,
              onSelected: () => onSelectStatus(null),
            ),
            // The products first: the coarser question, and the one the status chips
            // cannot answer for five of a consultation's seven states.
            for (final MapEntry<AppointmentPurpose, int> entry in kinds.entries)
              _FilterChip(
                label: _kindLabelOf(l10n, entry.key),
                count: entry.value,
                isSelected: selectedKind == entry.key,
                maxWidth: constraints.maxWidth,
                onSelected: () => onSelectKind(entry.key),
              ),
            for (final MapEntry<PlainStatus, int> entry in counts.entries)
              _FilterChip(
                label: entry.key.chipLabelOf(l10n),
                spokenLabel: entry.key.labelOf(l10n),
                count: entry.value,
                isSelected: selectedStatus == entry.key,
                maxWidth: constraints.maxWidth,
                onSelected: () => onSelectStatus(entry.key),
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
    this.spokenLabel,
  });

  final String label;

  /// What a screen reader says in place of [label].
  ///
  /// **Short on the eye, full in the ear** (`WN-284`). The visible chip is two or three
  /// words because thirteen sentences do not fit on a phone; a listener has no such
  /// constraint and is better served by the status in full — "Your quote is ready" rather
  /// than "Quote".
  final String? spokenLabel;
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
            label: '${spokenLabel ?? label}, ${l10n.docListFilterCount(count)}',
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

/// The offline banner the reference sets above the list.
///
/// **Error-toned but not an error.** Nothing has gone wrong and nothing the user did
/// caused it; what the tone says is "stop and read this before you trust the rows below".
/// The icon carries the same thing as the words, so the notice survives a greyscale render
/// (SF-06, SF-07).
class _OfflineBanner extends StatelessWidget {
  const _OfflineBanner({required this.onRetry});

  /// Null where there is nothing to fetch — the button is not drawn rather than drawn
  /// dead.
  final Future<void> Function()? onRetry;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return Semantics(
      container: true,
      liveRegion: true,
      child: Container(
        padding: const EdgeInsets.all(AppSpacing.sm),
        decoration: BoxDecoration(
          color: theme.colorScheme.errorContainer,
          borderRadius: AppRadius.cardAll,
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            SizedBox.square(
              dimension: MediaQuery.textScalerOf(
                context,
              ).scale(AppSizing.minTouchTarget),
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: theme.colorScheme.error.withValues(alpha: _discTint),
                  shape: BoxShape.circle,
                ),
                child: Icon(
                  Icons.wifi_off,
                  size: AppSizing.iconMd,
                  color: theme.colorScheme.error,
                ),
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  Text(
                    l10n.docListOfflineTitle,
                    style: theme.textTheme.titleSmall?.copyWith(
                      color: theme.colorScheme.error,
                    ),
                  ),
                  Text(
                    l10n.docListOfflineBody,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: theme.colorScheme.onErrorContainer,
                    ),
                  ),
                  if (onRetry != null) ...<Widget>[
                    const SizedBox(height: AppSpacing.xs),
                    // Left-aligned under the copy rather than beside it: the reference
                    // sets it in a column of its own, and at this width that column is
                    // narrower than the word inside it.
                    Align(
                      alignment: AlignmentDirectional.centerStart,
                      child: QButton.primary(
                        key: const Key('document-list-retry'),
                        label: l10n.shellRetryAction,
                        onPressed: () => onRetry!(),
                        analyticsAction: 'retry_document_list',
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  /// How much of the error colour the icon's disc carries.
  static const double _discTint = 0.12;
}

/// How old the list is, and the one thing that will make it new again.
class _LastUpdatedCard extends StatelessWidget {
  const _LastUpdatedCard({required this.retrievedAt, required this.now});

  final DateTime? retrievedAt;
  final DateTime now;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final DateTime? at = retrievedAt;

    return Semantics(
      container: true,
      child: QCard(
        tone: QCardTone.tinted,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            // Icon and words together — the notice must not depend on the tint (SF-07).
            QIcon(QIcons.information, color: theme.colorScheme.primary),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  Text(
                    // Never invents a time. "Last updated" with a made-up value is worse
                    // than admitting we do not know.
                    at == null
                        ? l10n.docListLastUpdatedUnknown
                        : l10n.docListLastUpdated(
                            DocumentListScreen.staleness(l10n, at, now),
                          ),
                    style: theme.textTheme.titleSmall?.copyWith(
                      color: theme.colorScheme.secondary,
                    ),
                  ),
                  Text(
                    l10n.docListLastUpdatedBody,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ],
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
          // No "See all (n)" beside the heading (`NPH-UI-3`): the section already shows
          // every document in it, so the link could only narrow the list to one status
          // while its label promised the opposite. The filter chips do the narrowing.
          Semantics(
            header: true,
            child: Text(title!, style: theme.textTheme.titleLarge),
          ),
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
    final String label = status.labelOf(
      l10n,
      isConsultation: document.isConsultation,
    );
    final String? detail = status.detailOf(
      l10n,
      isConsultation: document.isConsultation,
    );
    // CON-15 — the consultation's own facts. For the client this row is the only place
    // the booking appears, so it says who, when and for how long.
    final String? facts = _sessionFacts(l10n, document);
    // **One date per row** (`WN-285`). The trailing stamp is *last changed*; the facts
    // line above it is *when this is happening*. A booking showed both — "Sep 9, 2:00 PM"
    // under the title and "Sep 4" under the status — and the one the user has to act on
    // was the one that looked like an afterthought. Where there is a time to be at, that
    // is the row's date.
    final String? date = document.updatedAt == null || facts != null
        ? null
        : PhFormats.date(document.updatedAt!);

    // One node per row: title, reference, status, and — when it cannot be opened — why.
    // Five fragments read separately is how a screen-reader user loses the row they are on.
    final String announcement = <String>[
      // The product first, where it is not the default one: a listener meets the row as a
      // sentence, and "Consultation" after the title is a correction rather than a label.
      if (document.isConsultation) l10n.reqPurposeConsultation,
      document.title,
      if (document.reference != null)
        l10n.docListReference(document.reference!),
      ?facts,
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
                    // **The row says which product it is** (`WN-284`). CON-15 gave a
                    // consultation its own words for two of its states and a facts line
                    // for the booked one; in the other five — waiting for a quote, paid,
                    // in session, cancelled, expired — the row is word for word a
                    // notarisation's. One line above the title, and only on the kind that
                    // is not the default, so the list is legible without the filter.
                    if (document.isConsultation) ...<Widget>[
                      Text(
                        l10n.reqPurposeConsultation,
                        style: theme.textTheme.labelMedium?.copyWith(
                          color: theme.colorScheme.primary,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.xxs),
                    ],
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
                    if (facts != null) ...<Widget>[
                      const SizedBox(height: AppSpacing.xxs),
                      Text(
                        facts,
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
          // **A badge on its own line, not beside the title.** The reference sets it in
          // a second column; at this width, with a Filipino status name, that column is
          // what overflows — and losing the last word of a status is losing the row's
          // point. Given the full width it is the reference's pill and it still wraps.
          QStatusBadge(label: label, tone: status.tone),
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
    // Several prices to compare, which is a list to review rather than a receipt to
    // read — the distinction the quote icon beside it would otherwise lose.
    PlainStatus.offersReady => QIcons.review,
    PlainStatus.sessionLive => QIcons.videoSession,
    PlainStatus.readyToSign => QIcons.signature,
    PlainStatus.invitedToSign => QIcons.inviteSigner,
    PlainStatus.notarized => QIcons.notarizedDocument,
    PlainStatus.consultationBooked => QIcons.appointment,
    PlainStatus.consultationComplete => QIcons.success,
    PlainStatus.expired => QIcons.warning,
    PlainStatus.cancelled => QIcons.close,
  };
}

/// A consultation row's lawyer, time and length, or null (CON-15).
///
/// Only for a consultation with a time and a length: a pool request has neither yet, and a
/// line of blanks says less than no line. The lawyer is optional, since the pool has none.
/// When the session is, and who it is with — for either product (CON-15, `WN-285`).
///
/// **It used to be a consultation's line alone**, because a consultation is booked for a
/// length the client chose and that length is part of what they bought. A notarial session
/// is booked for a time too, and the row said nothing about it: the user read a status and
/// a date that meant *last changed*. Under a heading that says "Upcoming", a row with no
/// time on it is the one row that cannot do its job.
///
/// The length is still only a consultation's — a notarisation is sold as an act rather
/// than an hour, and inventing a duration for it would be stating something nobody agreed.
String? _sessionFacts(AppL10n l10n, DocumentSummary document) {
  final DateTime? at = document.scheduledAt;
  if (at == null) return null;
  final String when = PhFormats.dateTime(at);
  final String? who = document.enpName?.trim();
  final int? minutes = document.durationMinutes;

  if (document.isConsultation && minutes != null && minutes > 0) {
    final String length = ConsultationDuration.labelOf(l10n, minutes);
    return who == null || who.isEmpty
        ? l10n.docConsultationFactsNoLawyer(when, length)
        : l10n.docConsultationFacts(who, when, length);
  }
  return who == null || who.isEmpty
      ? l10n.docSessionFactsNoName(when)
      : l10n.docSessionFacts(who, when);
}
