import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/session/domain/pending_ien_signing.dart';
import 'package:mobile/features/session/presentation/widgets/ready_to_sign_section.dart';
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
    this.viewerUserId,
    this.pendingSignings = const <PendingIenSigning>[],
    this.onSignPending,
    this.onScanNotaryCode,
    this.onStartRequest,
    this.uploadForYourself = false,
    this.connectionNoticeShown = false,
    this.onBack,
    this.pageTitle,
  });

  final DocumentList list;

  /// Whether the app-wide connection banner is already showing (MQA-3).
  ///
  /// Offline, that banner and this list's own card said the same thing twice, each with a
  /// Try again. While it is up the list keeps only its sentence about cached information.
  final bool connectionNoticeShown;

  /// Web's "Upload a document" under the page title. Not drawn without a handler.
  final VoidCallback? onStartRequest;

  /// A lawyer account: web labels the same action "Upload for yourself".
  final bool uploadForYourself;

  /// ENP Transactions (R-20): Back + title instead of client branding.
  final VoidCallback? onBack;

  /// Overrides [l10n.docListTitle] when set (e.g. "Transactions").
  final String? pageTitle;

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

  /// Who is looking, so a hybrid row reads in person only for the client who chose it
  /// (IEN-1). Null reads every hybrid row as video.
  final String? viewerUserId;

  /// The in-person signings waiting for this user (IEN-5). A matching row says whether to
  /// sign now, when it opens, or what it is waiting for.
  final List<PendingIenSigning> pendingSignings;

  /// Opens the sign page for one pending signing, with its document and role.
  final void Function(PendingIenSigning item)? onSignPending;

  /// Opens the scanner for the code on the notary's screen. Null draws no scan control.
  final VoidCallback? onScanNotaryCode;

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

/// What an in-person row needs beyond the document itself (IEN-5).
class _InPersonOptions {
  const _InPersonOptions({
    required this.viewerUserId,
    required this.pending,
    required this.onSignPending,
    required this.onScan,
    required this.now,
  });

  final String? viewerUserId;
  final List<PendingIenSigning> pending;
  final void Function(PendingIenSigning item)? onSignPending;
  final VoidCallback? onScan;
  final DateTime? now;

  PendingIenSigning? pendingFor(DocumentSummary document) {
    for (final PendingIenSigning item in pending) {
      if (item.appointmentId == document.id) return item;
    }
    return null;
  }
}

class _DocumentListScreenState extends State<DocumentListScreen> {
  _InPersonOptions get _inPerson => _InPersonOptions(
    viewerUserId: widget.viewerUserId,
    pending: widget.pendingSignings,
    onSignPending: widget.onSignPending,
    onScan: widget.onScanNotaryCode,
    now: widget.now,
  );

  final TextEditingController _search = TextEditingController();

  /// The list with every session that has outlived its join window shown as past.
  DocumentList get _list => widget.list.settledAt(widget.now ?? DateTime.now());

  /// The status the list is narrowed to, or null for all of them.
  ///
  /// Held here rather than pushed up: it is a way of looking at the list, not a fact about
  /// it, and a refresh that reset the user's filter would be a refresh that moved their
  /// documents while they were reading.
  PlainStatus? _filter;

  /// Which product's list is open (`WN-286`).
  ///
  /// **Two products, two tabs.** They were one list: a consultation says so in two of its
  /// seven states — booked, and complete — and in the other five it is word for word a
  /// notarisation, so one screen asked the user to hold both vocabularies at once and
  /// then find their own way between them. A chip answered "show me consultations" in a
  /// tap and still left them mixed by default, which is the part that reads as confusing.
  /// A tab is a destination: you are in one product or the other, and the list, its
  /// statuses and its counts all mean one thing at a time.
  ///
  /// Null until the user picks, so the screen can open on the tab that has something in
  /// it — see [_openTab].
  AppointmentPurpose? _tab;

  /// The tab to draw: the user's choice, or notarisations unless the account has only
  /// consultations. Read from the whole list rather than the search, so typing cannot
  /// move the user between products.
  AppointmentPurpose get _openTab {
    final AppointmentPurpose? chosen = _tab;
    if (chosen != null) return chosen;
    final Map<AppointmentPurpose, int> kinds = _list.countsByPurpose;
    return kinds.containsKey(AppointmentPurpose.notarization) ||
            !kinds.containsKey(AppointmentPurpose.consultation)
        ? AppointmentPurpose.notarization
        : AppointmentPurpose.consultation;
  }

  /// Opens a product's list. The status filter and the window belong to the list that was
  /// on screen, not to this one.
  void _openProduct(AppointmentPurpose purpose) => setState(() {
    _tab = purpose;
    _filter = null;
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
    // **The tab first, because it is a destination rather than a filter** (`WN-286`).
    // Everything below it — the search, the status chips and their counts, the sections,
    // the window — describes one product's list and nothing else.
    final AppointmentPurpose tab = _openTab;
    final Map<AppointmentPurpose, int> kinds = _list.countsByPurpose;
    final DocumentList ofTab = _list.wherePurpose(tab);
    final DocumentList searched = ofTab.search(query);

    // **Counted before the status filter, never after.** Counting the filtered list would
    // leave every chip but the selected one reading zero, which is the one number on the
    // row that cannot be useful.
    final Map<PlainStatus, int> counts = searched.countsByStatus;

    // A pile that has emptied — the last cancelled document was refiled, or the search
    // excluded it — falls back to all rather than showing a screen with nothing on it and
    // a chip insisting something is selected.
    final PlainStatus? filter = counts.containsKey(_filter) ? _filter : null;
    final DocumentList shown = searched.whereStatus(filter);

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
    // `upcomingSessions` puts running sessions first, so these two keep its order.
    final List<DocumentSummary> happeningNow = upcoming
        .where((DocumentSummary d) => d.status == PlainStatus.sessionLive)
        .toList();
    final List<DocumentSummary> booked = upcoming
        .where((DocumentSummary d) => d.status != PlainStatus.sessionLive)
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
              padding: AppLayout.behindBottomBar(
                context,
                EdgeInsets.symmetric(
                  // R-14 / R-20: ENP Transactions use 16 dp; client Documents unchanged.
                  horizontal: widget.onBack != null
                      ? AppLayout.compactPageGutter
                      : AppLayout.pageGutter,
                  vertical: AppSpacing.xl,
                ),
              ),
              scrollCacheExtent: QRefreshable.unboundedCacheExtent,
              addSemanticIndexes: false,
              children: <Widget>[
                // DES-22 on a tablet (`WN-242`): a list of documents 1366 points wide puts
                // the title at one edge and the status at the other.
                QReadableWidth(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      if (widget.onBack != null) ...<Widget>[
                        QBackControl(
                          label: l10n.commonBack,
                          onPressed: widget.onBack!,
                        ),
                        const SizedBox(height: AppSpacing.xs),
                        Semantics(
                          header: true,
                          child: QWordSafeText(
                            widget.pageTitle ?? l10n.docListTitle,
                            style: theme.textTheme.headlineMedium,
                          ),
                        ),
                      ] else ...<Widget>[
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
                            semantics: QImageSemantics.informative(
                              l10n.appTitle,
                            ),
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
                            widget.pageTitle ?? l10n.docListTitle,
                            style: theme.textTheme.displaySmall,
                          ),
                        ),
                      ],
                      const SizedBox(height: AppSpacing.xxs),
                      Text(
                        // **The reference's line says "notarization requests", and this
                        // list holds consultations too** (`WN-284`). Swapped rather than
                        // rewritten: a client who has never booked a consultation is not
                        // told this screen manages one.
                        _list.countsByPurpose.containsKey(
                              AppointmentPurpose.consultation,
                            )
                            ? l10n.docListSubtitleWithConsultations
                            : l10n.docListSubtitle,
                        style: theme.textTheme.bodyLarge?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.md),

                      if (widget.onStartRequest != null) ...<Widget>[
                        QButton.primary(
                          key: const Key('document-list-upload'),
                          label: widget.uploadForYourself
                              ? l10n.docListUploadForYourselfAction
                              : l10n.docListUploadAction,
                          icon: Icons.upload_file_outlined,
                          onPressed: widget.onStartRequest,
                          fullWidth: true,
                          analyticsAction: 'document_list_upload',
                        ),
                        const SizedBox(height: AppSpacing.md),
                      ],

                      // FR-DOC-09 / NFR-OFF-04 — the staleness indication, above the list so it
                      // is read before the rows it qualifies rather than after them.
                      if (_list.isStale) ...<Widget>[
                        if (widget.connectionNoticeShown)
                          Text(
                            l10n.docListOfflineBody,
                            style: theme.textTheme.bodyMedium?.copyWith(
                              color: theme.colorScheme.onSurfaceVariant,
                            ),
                          )
                        else
                          _OfflineBanner(onRetry: widget.onRefresh),
                        const SizedBox(height: AppSpacing.md),
                      ],

                      // **Two destinations, always both drawn** (`WN-286`). A filter
                      // chip that disappears when its pile is empty is housekeeping; a
                      // tab that comes and goes is a product appearing and vanishing. A
                      // user who has never booked a consultation learns here that it
                      // exists, and the empty tab says what one is.
                      _ProductTabs(
                        selected: tab,
                        counts: kinds,
                        onSelect: _openProduct,
                      ),
                      const SizedBox(height: AppSpacing.md),

                      if (!ofTab.isEmpty) ...<Widget>[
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
                      if (counts.length > 1) ...<Widget>[
                        _StatusFilterRow(
                          isConsultation:
                              tab == AppointmentPurpose.consultation,
                          // A notary's piles are not "waiting for notary" aloud.
                          asNotary: searched.documents.any(
                            (DocumentSummary d) => d.notaryStatus != null,
                          ),
                          counts: counts,
                          selected: filter,
                          total: searched.documents.length,
                          onSelect: (PlainStatus? status) => setState(() {
                            _filter = status;
                            _shown = _pageSize;
                          }),
                        ),
                        const SizedBox(height: AppSpacing.md),
                      ],

                      if (ofTab.isEmpty && query.isEmpty)
                        // The tab's own emptiness, in its own words. The illustrated slot
                        // is kept for an account with nothing at all; a product that is
                        // simply unused gets a sentence rather than a celebration of
                        // having nothing.
                        (_list.isEmpty
                            ? QGuidanceSlot(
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
                            : QCard(
                                tone: QCardTone.tinted,
                                child: Text(
                                  tab == AppointmentPurpose.consultation
                                      ? l10n.docListEmptyConsultations
                                      : l10n.docListEmptyNotarizations,
                                  style: theme.textTheme.bodyMedium,
                                ),
                              ))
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
                          inPerson: _inPerson,
                        )
                      else ...<Widget>[
                        // **What the user has to be at, before what they have to do**
                        // (`WN-285`). A booked session is the only row on this screen
                        // with a deadline attached to a person's calendar, and ordering
                        // the whole list by `updatedAt` buried it under whatever was
                        // touched most recently.
                        if (happeningNow.isNotEmpty)
                          _Section(
                            title: l10n.docListSectionHappeningNow,
                            documents: happeningNow,
                            onOpen: widget.onOpen,
                            onGetHelp: widget.onGetHelp,
                            inPerson: _inPerson,
                          ),
                        if (booked.isNotEmpty)
                          _Section(
                            title: l10n.docListSectionUpcoming,
                            documents: booked,
                            onOpen: widget.onOpen,
                            onGetHelp: widget.onGetHelp,
                            inPerson: _inPerson,
                          ),
                        if (inProgress.isNotEmpty)
                          _Section(
                            title: l10n.docListSectionInProgress,
                            documents: inProgress,
                            onOpen: widget.onOpen,
                            onGetHelp: widget.onGetHelp,
                            inPerson: _inPerson,
                          ),
                        if (completed.isNotEmpty)
                          _Section(
                            title: l10n.docListSectionCompleted,
                            documents: completed,
                            onOpen: widget.onOpen,
                            onGetHelp: widget.onGetHelp,
                            inPerson: _inPerson,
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
                      if (_list.isStale) ...<Widget>[
                        const SizedBox(height: AppSpacing.sm),
                        _LastUpdatedCard(
                          retrievedAt: _list.retrievedAt,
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
/// The two products, as destinations (`WN-286`).
///
/// **A tab, not a chip.** The chips below narrow one product's list; this chooses which
/// product you are looking at, and that is a different kind of act — everything under it,
/// the search, the statuses, their counts and the sections, means one thing at a time
/// because of it.
///
/// **Not a `TabBar`.** Its labels do not wrap and its height is fixed, so at the 310%
/// guard rail "Consultations" either overflows its tab or is scrolled off the right edge,
/// and content hidden beside the fold is what SF-14 refuses. Two tabs laid out by hand
/// cost nothing and can stack: side by side at ordinary sizes, one above the other once
/// the text is large enough that they cannot share a line.
///
/// **Selection is carried by weight and a rule, never by colour alone** (SF-07): the open
/// tab is bold over a three-pixel underline, the other is regular over a hairline.
class _ProductTabs extends StatelessWidget {
  const _ProductTabs({
    required this.selected,
    required this.counts,
    required this.onSelect,
  });

  final AppointmentPurpose selected;

  /// How many rows each product has. A missing entry is zero — the tab is still drawn.
  final Map<AppointmentPurpose, int> counts;

  final void Function(AppointmentPurpose) onSelect;

  /// Above this text scale the two tabs stack. The same threshold the notification
  /// centre uses to decide its heading can no longer share a line.
  static const double _stackAbove = 1.75;

  static String labelOf(AppL10n l10n, AppointmentPurpose purpose) =>
      switch (purpose) {
        AppointmentPurpose.notarization => l10n.docListKindNotarizations,
        AppointmentPurpose.consultation => l10n.docListKindConsultations,
      };

  @override
  Widget build(BuildContext context) {
    final bool stacked =
        MediaQuery.textScalerOf(context).scale(1) >= _stackAbove;
    final List<Widget> tabs = <Widget>[
      for (final AppointmentPurpose purpose in AppointmentPurpose.values)
        _ProductTab(
          label: labelOf(context.l10n, purpose),
          count: counts[purpose] ?? 0,
          isSelected: purpose == selected,
          onSelected: () => onSelect(purpose),
        ),
    ];

    return Semantics(
      // One announcement for the pair, so a listener hears what changed rather than
      // inferring it from two separate selection states.
      liveRegion: true,
      child: stacked
          ? Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: tabs,
            )
          : Row(
              children: <Widget>[
                for (final Widget tab in tabs) Expanded(child: tab),
              ],
            ),
    );
  }
}

class _ProductTab extends StatelessWidget {
  const _ProductTab({
    required this.label,
    required this.count,
    required this.isSelected,
    required this.onSelected,
  });

  final String label;
  final int count;
  final bool isSelected;
  final VoidCallback onSelected;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final Color ink = isSelected
        ? theme.colorScheme.primary
        : theme.colorScheme.onSurfaceVariant;

    return Semantics(
      selected: isSelected,
      button: true,
      // "Consultations, 2 documents" — the count read as a sentence rather than as a
      // digit with no noun.
      label: '$label, ${l10n.docListFilterCount(count)}',
      excludeSemantics: true,
      child: QTapTarget(
        child: InkWell(
          onTap: onSelected,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: AppSpacing.xs,
                  vertical: AppSpacing.sm,
                ),
                child: Text(
                  '$label  $count',
                  textAlign: TextAlign.center,
                  style: theme.textTheme.titleSmall?.copyWith(
                    color: ink,
                    fontWeight: isSelected ? FontWeight.w700 : FontWeight.w500,
                  ),
                ),
              ),
              Container(
                height: isSelected ? AppSizing.tabIndicator : AppSizing.tabRule,
                color: isSelected ? ink : theme.colorScheme.outlineVariant,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// The statuses one product's list can be narrowed to (`WN-227`).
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
class _StatusFilterRow extends StatelessWidget {
  const _StatusFilterRow({
    required this.isConsultation,
    required this.asNotary,
    required this.counts,
    required this.selected,
    required this.total,
    required this.onSelect,
  });

  /// The Consultations tab (CON-DEV-16): the chips' spoken names and the filter
  /// announcement said "Waiting for notary" there. The visible chip was already neutral.
  final bool isConsultation;

  /// The viewer notarizes rows here, so a pile is named by its chip, which takes no side.
  final bool asNotary;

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
              asNotary
                  ? selected!.chipLabelOf(l10n)
                  : selected!.labelOf(l10n, isConsultation: isConsultation),
              l10n.docListFilterCount(counts[selected] ?? 0),
            ),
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
                label: entry.key.chipLabelOf(l10n),
                spokenLabel: asNotary
                    ? null
                    : entry.key.labelOf(l10n, isConsultation: isConsultation),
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

  /// What the screen reader hears: the full status, **containing the words on the chip**.
  ///
  /// Voice Control and similar tools match what the user sees (WCAG 2.5.3, label in
  /// name), so "Time passed" announced as "Session time has passed" could not be tapped
  /// by saying it (MQA-13 N). Where the full status already contains the chip's words
  /// ("Waiting" in "Waiting for notary") it is spoken as it is; otherwise the chip's own
  /// words go first and the full status follows.
  String _spoken() {
    final String? full = spokenLabel;
    if (full == null || full.toLowerCase().contains(label.toLowerCase())) {
      return full ?? label;
    }
    return '$label, $full';
  }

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
            label: '${_spoken()}, ${l10n.docListFilterCount(count)}',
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
    required this.inPerson,
    this.title,
  });

  final _InPersonOptions inPerson;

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
              inPerson: inPerson,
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
    required this.inPerson,
  });

  final DocumentSummary document;
  final VoidCallback onOpen;
  final VoidCallback onGetHelp;
  final _InPersonOptions inPerson;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final PlainStatus status = document.status;
    // **In person is said as "In person"** (IEN-5, PAL-137), for a booked or live row whose
    // path is the sign page. "Join now" and the video icon promised a room that does not
    // exist; the decision is the one the tap makes (`sessionEntryFor`).
    // A notary's row is worded for the notary and carries none of the client's advice.
    final NotaryRowStatus? notary = document.notaryStatus;
    final bool isInPerson =
        notary == null && document.isInPersonFor(inPerson.viewerUserId);
    final PendingIenSigning? pending = isInPerson
        ? inPerson.pendingFor(document)
        : null;
    final String label = isInPerson
        ? l10n.docStatusInPerson
        : (status == PlainStatus.sessionEnded
                  ? null
                  : notary?.labelOf(
                      l10n,
                      isConsultation: document.isConsultation,
                    )) ??
              status.labelOf(l10n, isConsultation: document.isConsultation);
    final String? detail = notary != null
        ? null
        : isInPerson
        ? _inPersonDetail(l10n, document, pending, inPerson.now)
        : document.proofAwaitingNotary
        ? l10n.docStatusProofSentDetail
        : status.detailOf(l10n, isConsultation: document.isConsultation);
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
    final String announcement = QSemantics.spoken(<String?>[
      // The product first, where it is not the default one: a listener meets the row as a
      // sentence, and "Consultation" after the title is a correction rather than a label.
      // Not when the title is that word already (PAL-87): a consultation booked without a
      // document is titled with the wire constant, and the row read "Consultation.
      // Consultation." Compared against the constant, which is never translated.
      if (document.isConsultation &&
          document.title.trim() != consultationRequestTitle)
        l10n.reqPurposeConsultation,
      document.title,
      if (document.reference != null)
        l10n.docListReference(document.reference!),
      ?facts,
      label,
      ?detail,
      ?date,
      if (!status.isActionable) l10n.docListNotActionable,
      // `spoken`, not `join('. ')` (CON-DEV-16): a detail that ends in a full stop was
      // read "...until you agree.. Oct 9".
    ]);

    // **The notary's Transactions row is the shared ENP entity row** (ENP spec §4.8): the
    // same title, detail, status and date the list below draws for a client, in the
    // surface every other ENP list uses. Only a row the notary can open and that offers
    // no extra control; the rest keep the card below, which carries those controls.
    if (notary != null && status.isActionable && !status.offersSupport) {
      final String entityDetail = <String>[
        if (document.reference != null)
          l10n.docListReference(document.reference!),
        ?facts,
      ].join(' · ');
      return QEntityRow(
        key: Key('document-row-${document.id}'),
        title: document.title,
        detail: entityDetail.isEmpty ? null : entityDetail,
        statusLabel: label,
        statusTone: status.tone,
        stamp: date,
        semanticLabel: announcement,
        onTap: onOpen,
      );
    }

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
                    isInPerson ? QIcons.notary : _iconFor(status),
                    color: theme.colorScheme.primary,
                  ),
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    // **The product is named in the ear, not on the row** (`WN-284`,
                    // `WN-286`). The row carried a "Consultation" line above its title
                    // while the list mixed both products; a tab says which product you
                    // are in, so on screen the line became the same word three times
                    // under a heading that already said it. A listener moving row by row
                    // has no tab in earshot, so the announcement keeps it — the same
                    // short-on-the-eye, full-in-the-ear rule the filter chips follow.
                    // A real word may give up at most a fifth of its size to stay whole;
                    // an unbroken token needing more is never shrunk, it wraps and
                    // ellipsizes at the size the user chose.
                    QWordSafeText(
                      document.title,
                      style: theme.textTheme.titleMedium,
                      minScale: 0.8,
                      maxLines: 3,
                    ),
                    if (document.reference != null) ...<Widget>[
                      const SizedBox(height: AppSpacing.xxs),
                      QWordSafeText(
                        l10n.docListReference(document.reference!),
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                    if (facts != null) ...<Widget>[
                      const SizedBox(height: AppSpacing.xxs),
                      QWordSafeText(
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
          QStatusBadge(
            label: label,
            tone: status.tone,
            icon: isInPerson ? inPersonBadgeIcon : status.badgeIcon,
            wordSafe: true,
          ),
          if (detail != null || date != null) ...<Widget>[
            const SizedBox(height: AppSpacing.xxs),
            QWordSafeText(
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
          if (isInPerson) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            if (pending != null &&
                pending.stateAt(inPerson.now ?? DateTime.now()) ==
                    PendingSigningState.signNow &&
                inPerson.onSignPending != null)
              QButton.primary(
                label: l10n.ienPendingSignNow,
                onPressed: () => inPerson.onSignPending!(pending),
                fullWidth: true,
                analyticsAction: 'ien_row_sign_now',
              ),
            if (inPerson.onScan != null)
              Align(
                alignment: Alignment.centerLeft,
                child: QTapTarget(
                  // A bare `TextButton` is outside the library's guard, and this one
                  // pushes the scanner: three taps were three scanners.
                  child: QSingleTap(
                    action: inPerson.onScan,
                    builder: (BuildContext context, VoidCallback? activate) =>
                        TextButton.icon(
                          onPressed: activate,
                          icon: const Icon(
                            Icons.qr_code_scanner_outlined,
                            size: AppSizing.iconSm,
                          ),
                          label: Text(l10n.docInPersonScanAction),
                        ),
                  ),
                ),
              ),
          ],
          if (status.offersSupport) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            Align(
              alignment: Alignment.centerLeft,
              child: QTapTarget(
                // Opens the support surface; a second tap would open a second one.
                child: QSingleTap(
                  action: onGetHelp,
                  builder: (BuildContext context, VoidCallback? activate) =>
                      TextButton.icon(
                        onPressed: activate,
                        icon: const QIcon(
                          QIcons.support,
                          size: AppSizing.iconSm,
                        ),
                        label: Text(l10n.docListGetHelp),
                      ),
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
    PlainStatus.sessionEnded => QIcons.calendar,
    // MQA-6: the document as it went in, with no act recorded. Not `endCall`: that
    // glyph is the room's red hang-up button and reads as an error here.
    PlainStatus.sessionEndedUnnotarized => QIcons.file,
    PlainStatus.readyToSign => QIcons.signature,
    PlainStatus.invitedToSign => QIcons.inviteSigner,
    PlainStatus.notarized => QIcons.notarizedDocument,
    PlainStatus.consultationBooked => QIcons.appointment,
    PlainStatus.consultationComplete => QIcons.success,
    PlainStatus.expired => QIcons.warning,
    PlainStatus.cancelled => QIcons.close,
  };
}

/// The line under an in-person row's badge (IEN-5, PAL-137).
///
/// A live row says the notary is ready; a booked row says to meet them (the time is on its
/// facts line); a pending signing
/// adds what it is waiting for ("Opens at 2:00 PM", the notary's link, another signer).
String _inPersonDetail(
  AppL10n l10n,
  DocumentSummary document,
  PendingIenSigning? pending,
  DateTime? now,
) {
  if (pending != null) {
    final DateTime at = now ?? DateTime.now();
    if (pending.stateAt(at) != PendingSigningState.signNow) {
      return pendingSigningDetail(l10n, pending, at);
    }
  }
  if (document.status == PlainStatus.sessionLive) {
    return l10n.docStatusInPersonLiveDetail;
  }
  // The time is already on the row's facts line, under the title; saying it twice would
  // read as two different times.
  return l10n.docStatusInPersonBookedDetailNoTime;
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
