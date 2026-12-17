import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/home/presentation/widgets/client_filter_sheet.dart';
import 'package:mobile/features/home/presentation/widgets/client_search_filter_bar.dart';
import 'package:mobile/features/home/presentation/widgets/client_top_bar.dart';
import 'package:mobile/features/home/presentation/widgets/directory_cards.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/open_slots.dart';
import 'package:mobile/features/session/domain/session_path.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The Date section of the Requests filter.
/// The Date section of the Requests filter.
enum RequestDateFilter { today, thisWeek }

/// The Session mode section of the Requests filter, from the appointment's
/// session mode (a hybrid reads as the client's own appearance).
enum RequestModeFilter { online, inPerson }

/// A grouped chip in the Status section of the Requests filter. The cards themselves
/// keep their own per-status labels.
enum RequestStatusGroup {
  waiting,
  quote,
  booked,
  ready,
  completed,
  ended,
  cancelled;

  /// The statuses this chip matches ([PlainStatus.filterGroup], so "unknown" is
  /// "being checked"). Open-pool bidding no longer exists, so a leftover
  /// [PlainStatus.offersReady] reads as a quote.
  Set<PlainStatus> get statuses => switch (this) {
    waiting => const <PlainStatus>{
      PlainStatus.waitingForNotary,
      PlainStatus.beingChecked,
      PlainStatus.needsAnotherCopy,
    },
    quote => const <PlainStatus>{
      PlainStatus.quoteReady,
      PlainStatus.offersReady,
    },
    booked => const <PlainStatus>{
      PlainStatus.consultationBooked,
      PlainStatus.invitedToSign,
    },
    ready => const <PlainStatus>{
      PlainStatus.sessionLive,
      PlainStatus.readyToSign,
    },
    completed => const <PlainStatus>{
      PlainStatus.notarized,
      PlainStatus.consultationComplete,
    },
    ended => const <PlainStatus>{
      PlainStatus.sessionEndedUnnotarized,
      PlainStatus.sessionEnded,
      PlainStatus.expired,
    },
    cancelled => const <PlainStatus>{PlainStatus.cancelled},
  };

  String labelOf(AppL10n l10n) => switch (this) {
    waiting => l10n.requestsStatusGroupWaiting,
    quote => l10n.requestsStatusGroupQuote,
    booked => l10n.requestsStatusGroupBooked,
    ready => l10n.requestsStatusGroupReady,
    completed => l10n.requestsStatusGroupCompleted,
    ended => l10n.requestsStatusGroupEnded,
    cancelled => l10n.requestsStatusGroupCancelled,
  };
}

/// The groups that belong to History rather than the active Requests tabs.
const Set<RequestStatusGroup> requestHistoryGroups = <RequestStatusGroup>{
  RequestStatusGroup.completed,
  RequestStatusGroup.ended,
  RequestStatusGroup.cancelled,
};

/// The History group a request falls in, or null while it is still active.
RequestStatusGroup? requestHistoryGroupOf(DocumentSummary d) {
  final PlainStatus s = d.status.filterGroup;
  for (final RequestStatusGroup g in requestHistoryGroups) {
    if (g.statuses.contains(s)) return g;
  }
  return null;
}

/// Whether a request is finished (Completed, Ended or Cancelled) and so listed in
/// History instead of the Requests tabs.
bool requestIsHistory(DocumentSummary d) => requestHistoryGroupOf(d) != null;

/// The Status chips each tab shows, in order: the active groups only. Completed,
/// Ended and Cancelled live on the History page.
///
/// Booked is consultation-only: consultationBooked comes only from a consultation's
/// pending or confirmed stage, and invitedToSign is not produced for the client list.
/// Every other group can occur for both: a consultation can be waiting for a quote,
/// in session, ended or cancelled like a notarisation.
List<RequestStatusGroup> requestStatusGroupsFor(AppointmentPurpose tab) =>
    <RequestStatusGroup>[
      for (final RequestStatusGroup g in RequestStatusGroup.values)
        if (!requestHistoryGroups.contains(g) &&
            (g != RequestStatusGroup.booked ||
                tab == AppointmentPurpose.consultation))
          g,
    ];

/// The request's session mode for the filter, or null when it has none (an upload with
/// no appointment yet).
RequestModeFilter? requestModeOf(DocumentSummary d) => switch (d.sessionMode) {
  SessionMode.remote => RequestModeFilter.online,
  SessionMode.inPerson => RequestModeFilter.inPerson,
  SessionMode.hybrid =>
    d.clientAppearance == SignerAppearance.inPerson
        ? RequestModeFilter.inPerson
        : RequestModeFilter.online,
  null => null,
};

/// The date a request card shows and the Date filter reads: its session, else its last
/// update.
DateTime? requestDateOf(DocumentSummary d) => d.scheduledAt ?? d.updatedAt;

bool _dateMatches(RequestDateFilter filter, DateTime at, DateTime now) {
  final DateTime day = manilaDay(at);
  final DateTime today = manilaDay(now);
  return switch (filter) {
    RequestDateFilter.today => day == today,
    // Monday to Sunday, in Philippine time.
    RequestDateFilter.thisWeek => () {
      final DateTime monday = today.subtract(Duration(days: today.weekday - 1));
      return !day.isBefore(monday) &&
          day.isBefore(monday.add(const Duration(days: 7)));
    }(),
  };
}

/// Whether [d] passes the filter sheet's [selection]: any chip within a section, every
/// section with a chip picked.
bool requestMatchesFilter(
  DocumentSummary d,
  ClientFilterSelection selection, {
  required DateTime now,
}) {
  final Set<Object> statuses = selection['status'] ?? const <Object>{};
  if (statuses.isNotEmpty &&
      !statuses.whereType<RequestStatusGroup>().any(
        (RequestStatusGroup g) => g.statuses.contains(d.status.filterGroup),
      )) {
    return false;
  }
  final Set<Object> dates = selection['date'] ?? const <Object>{};
  if (dates.isNotEmpty) {
    final DateTime? at = requestDateOf(d);
    if (at == null ||
        !dates.whereType<RequestDateFilter>().any(
          (RequestDateFilter f) => _dateMatches(f, at, now),
        )) {
      return false;
    }
  }
  final Set<Object> modes = selection['mode'] ?? const <Object>{};
  if (modes.isNotEmpty && !modes.contains(requestModeOf(d))) return false;
  return true;
}

/// The colours of a request's status pill, after the Requests mockup.
///
/// Amber (with an icon) while it waits; light blue when there is something to look at
/// or join; grey once its time passed; light green once the session ended or it is
/// done; light red when cancelled.
({Color fill, Color ink, IconData? icon}) requestStatusColours(
  PlainStatus status,
) => switch (status) {
  PlainStatus.waitingForNotary ||
  PlainStatus.beingChecked ||
  PlainStatus.unknown => (
    fill: AppSemanticColors.warningContainer,
    ink: AppSemanticColors.warning,
    icon: Icons.hourglass_top_rounded,
  ),
  PlainStatus.needsAnotherCopy => (
    fill: AppSemanticColors.warningContainer,
    ink: AppSemanticColors.warning,
    icon: Icons.error_outline,
  ),
  PlainStatus.quoteReady ||
  PlainStatus.offersReady ||
  PlainStatus.consultationBooked ||
  PlainStatus.sessionLive ||
  PlainStatus.readyToSign ||
  PlainStatus.invitedToSign => (
    fill: AppPalette.lightBlue,
    ink: kClientHomeBrandBlue,
    icon: null,
  ),
  PlainStatus.sessionEnded || PlainStatus.expired => (
    fill: AppPalette.warmGray,
    ink: AppSemanticColors.disabledForeground,
    icon: null,
  ),
  PlainStatus.sessionEndedUnnotarized ||
  PlainStatus.notarized ||
  PlainStatus.consultationComplete => (
    fill: AppSemanticColors.successContainer,
    ink: AppSemanticColors.success,
    icon: null,
  ),
  PlainStatus.cancelled => (
    fill: AppSemanticColors.errorContainer,
    ink: AppSemanticColors.error,
    icon: null,
  ),
};

/// The client's Requests tab (client redesign): the shared top bar titled "Requests",
/// the filter button and search, the Notarization | Consultation tab, and compact
/// request cards.
class ClientRequestsScreen extends StatefulWidget {
  const ClientRequestsScreen({
    super.key,
    required this.list,
    required this.onOpen,
    required this.onGetHelp,
    this.loading = false,
    this.onRefresh,
    this.now,
    this.onScanQr,
    this.onOpenNotifications,
    this.unreadNotifications = 0,
    this.notaries = const <String, NotaryOption>{},
    this.connectionNoticeShown = false,
    this.onOpenHistory,
  });

  /// Opens the History page (finished requests). Null hides the History button.
  final VoidCallback? onOpenHistory;

  final DocumentList list;

  /// The list is still loading: the page shows with a spinner where the cards go.
  final bool loading;

  /// Opens a request (an actionable row), as the old list's row did.
  final Future<void> Function(DocumentSummary document) onOpen;

  /// One-tap support for a refused or unrecognised row.
  final void Function(DocumentSummary document) onGetHelp;

  final Future<void> Function()? onRefresh;
  final DateTime? now;
  final QAction? onScanQr;
  final QAction? onOpenNotifications;
  final int unreadNotifications;

  /// The directory by id, for the notary's photo. A notary not in it gets initials.
  final Map<String, NotaryOption> notaries;

  /// Whether the app-wide connection banner is already showing (MQA-3).
  final bool connectionNoticeShown;

  @override
  State<ClientRequestsScreen> createState() => _ClientRequestsScreenState();
}

class _ClientRequestsScreenState extends State<ClientRequestsScreen> {
  final TextEditingController _search = TextEditingController();
  AppointmentPurpose? _tab;
  ClientFilterSelection _filters = <String, Set<Object>>{};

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

  DateTime get _now => widget.now ?? DateTime.now();

  DocumentList get _list => widget.list.settledAt(_now);

  /// The user's tab, or notarizations unless the account has only consultations.
  AppointmentPurpose get _openTab {
    final AppointmentPurpose? chosen = _tab;
    if (chosen != null) return chosen;
    final Map<AppointmentPurpose, int> kinds = _list.countsByPurpose;
    return kinds.containsKey(AppointmentPurpose.notarization) ||
            !kinds.containsKey(AppointmentPurpose.consultation)
        ? AppointmentPurpose.notarization
        : AppointmentPurpose.consultation;
  }

  /// The open tab's rows for the search, in the old list's order: live and booked
  /// sessions first, then in progress, then finished.
  List<DocumentSummary> _rows(ClientFilterSelection filters) {
    final DateTime now = _now;
    final DocumentList searched = _list
        .wherePurpose(_openTab)
        .search(_search.text.trim());
    final DocumentList matching = DocumentList(
      documents: <DocumentSummary>[
        for (final DocumentSummary d in searched.documents)
          if (!requestIsHistory(d) &&
              requestMatchesFilter(d, filters, now: now))
            d,
      ],
    );
    final List<DocumentSummary> upcoming = matching.upcomingSessions(now);
    final List<DocumentSummary> ordered = <DocumentSummary>[
      ...upcoming,
      ...matching.inProgressWithoutSession(now),
      ...matching.completed,
    ];
    final Set<String> seen = <String>{
      for (final DocumentSummary d in ordered) d.id,
    };
    return <DocumentSummary>[
      ...ordered,
      // Anything the sections do not hold still shows, last.
      for (final DocumentSummary d in matching.documents)
        if (!seen.contains(d.id)) d,
    ];
  }

  Future<void> _openFilter() async {
    final AppL10n l10n = context.l10n;
    final ClientFilterSelection? applied = await showClientFilterSheet(
      context,
      key: const Key('requests-filter-sheet'),
      initial: _filters,
      sections: <ClientFilterSection>[
        ClientFilterSection(
          id: 'status',
          title: l10n.requestsFilterStatus,
          options: <ClientFilterOption>[
            for (final RequestStatusGroup group in requestStatusGroupsFor(
              _openTab,
            ))
              ClientFilterOption(
                key: Key('requests-filter-status-${group.name}'),
                value: group,
                label: group.labelOf(l10n),
              ),
          ],
        ),
        ClientFilterSection(
          id: 'date',
          title: l10n.requestsFilterDate,
          options: <ClientFilterOption>[
            for (final RequestDateFilter date in RequestDateFilter.values)
              ClientFilterOption(
                key: Key('requests-filter-date-${date.name}'),
                value: date,
                label: switch (date) {
                  RequestDateFilter.today => l10n.requestsDateToday,
                  RequestDateFilter.thisWeek => l10n.requestsDateThisWeek,
                },
              ),
          ],
        ),
        ClientFilterSection(
          id: 'mode',
          title: l10n.requestsFilterSessionMode,
          options: <ClientFilterOption>[
            ClientFilterOption(
              key: const Key('requests-filter-mode-online'),
              value: RequestModeFilter.online,
              label: l10n.requestsModeOnline,
            ),
            ClientFilterOption(
              key: const Key('requests-filter-mode-inPerson'),
              value: RequestModeFilter.inPerson,
              label: l10n.requestsModeInPerson,
            ),
          ],
        ),
      ],
    );
    if (applied == null || !mounted) return;
    setState(() => _filters = applied);
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final AppointmentPurpose tab = _openTab;
    final String query = _search.text.trim();
    final DocumentList ofTab = DocumentList(
      documents: <DocumentSummary>[
        for (final DocumentSummary d in _list.wherePurpose(tab).documents)
          if (!requestIsHistory(d)) d,
      ],
    );
    final List<DocumentSummary> rows = widget.loading
        ? const <DocumentSummary>[]
        : _rows(_filters);
    final int filterCount = filterSelectionCount(_filters);

    final List<Widget> header = <Widget>[
      ClientTopBar(
        title: l10n.requestsTitle,
        onScanQr: widget.onScanQr,
        onOpenNotifications: widget.onOpenNotifications,
        unread: widget.unreadNotifications,
      ),
      const SizedBox(height: 12),
      ClientSearchFilterBar(
        hint: l10n.docListSearchHint,
        controller: _search,
        onChanged: (_) => setState(() {}),
        onFilter: _openFilter,
        filterEnabled: !widget.loading,
        activeFilters: filterCount,
        filterTooltip: l10n.requestsFilter,
        filterKey: const Key('requests-filter-button'),
        searchKey: const Key('requests-search'),
        badgeKey: const Key('requests-filter-badge'),
        filterTrailing: true,
        trailing: widget.onOpenHistory == null
            ? null
            : ClientRoundButton(
                key: const Key('requests-history-button'),
                tooltip: l10n.requestsHistory,
                icon: Icons.history,
                onPressed: widget.onOpenHistory,
              ),
      ),
      const SizedBox(height: 12),
      RequestPurposeTabs(
        selected: tab,
        onSelected: (AppointmentPurpose p) => setState(() {
          _tab = p;
          // Drop status chips the new tab does not offer.
          final Set<Object>? picked = _filters['status'];
          if (picked != null) {
            final Set<RequestStatusGroup> offered = requestStatusGroupsFor(
              p,
            ).toSet();
            picked.removeWhere((Object v) => !offered.contains(v));
            if (picked.isEmpty) _filters.remove('status');
          }
        }),
      ),
      const SizedBox(height: 14),
      if (_list.isStale && !widget.loading) ...<Widget>[
        Text(
          l10n.docListOfflineBody,
          key: const Key('requests-offline'),
          style: theme.textTheme.bodySmall?.copyWith(
            color: AppSemanticColors.textSecondary,
          ),
        ),
        const SizedBox(height: 10),
      ],
      if (widget.loading)
        const Padding(
          key: Key('requests-loading'),
          padding: EdgeInsets.symmetric(vertical: 48),
          child: Center(
            child: CircularProgressIndicator(color: kClientHomeBrandBlue),
          ),
        )
      else if (ofTab.isEmpty && query.isEmpty && filterCount == 0)
        _Note(
          key: const Key('requests-empty'),
          text: _list.isEmpty
              ? '${l10n.docListEmptyTitle}\n${l10n.docListEmptyBody}'
              : tab == AppointmentPurpose.consultation
              ? l10n.docListEmptyConsultations
              : l10n.docListEmptyNotarizations,
        )
      else if (rows.isEmpty)
        _Note(
          key: const Key('requests-no-matches'),
          text: query.isNotEmpty
              ? l10n.docListNoMatches(query)
              : l10n.requestsNoFilterMatches,
        ),
    ];

    return QAnalyticsStep(
      flow: 'documents',
      step: 'document_list',
      index: 1,
      count: 1,
      child: Material(
        key: const Key('client-requests'),
        color: AppPalette.white,
        child: SafeArea(
          bottom: false,
          child: QRefreshable(
            onRefresh: widget.onRefresh ?? () async {},
            child: ListView.builder(
              key: const Key('requests-list'),
              physics: const AlwaysScrollableScrollPhysics(),
              padding: AppLayout.behindBottomBar(
                context,
                const EdgeInsets.fromLTRB(20, 12, 20, 24),
              ),
              itemCount: header.length + rows.length,
              itemBuilder: (BuildContext context, int i) {
                if (i < header.length) return header[i];
                final DocumentSummary d = rows[i - header.length];
                return Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: RequestCard(
                    key: Key('requests-card-${d.id}'),
                    document: d,
                    notary: d.enpId == null ? null : widget.notaries[d.enpId],
                    onTap: d.status.isActionable
                        ? () => widget.onOpen(d)
                        : d.status.offersSupport
                        ? () async => widget.onGetHelp(d)
                        : null,
                  ),
                );
              },
            ),
          ),
        ),
      ),
    );
  }
}

/// Notarization | Consultation, a full-width pill: the selected side is solid brand blue
/// with white text, the other white with dark text.
class RequestPurposeTabs extends StatelessWidget {
  const RequestPurposeTabs({
    super.key,
    required this.selected,
    required this.onSelected,
  });

  final AppointmentPurpose selected;
  final ValueChanged<AppointmentPurpose> onSelected;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return Container(
      key: const Key('requests-tabs'),
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: AppPalette.white,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: AppSemanticColors.borderSubtle),
      ),
      child: Row(
        children: <Widget>[
          for (final AppointmentPurpose tab in AppointmentPurpose.values)
            Expanded(
              child: Semantics(
                selected: tab == selected,
                button: true,
                child: GestureDetector(
                  key: Key('requests-tab-${tab.wireName}'),
                  behavior: HitTestBehavior.opaque,
                  onTap: () => onSelected(tab),
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 180),
                    height: 40,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: tab == selected
                          ? kClientHomeBrandBlue
                          : AppPalette.white,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      tab == AppointmentPurpose.notarization
                          ? l10n.directoryTabNotarization
                          : l10n.directoryTabConsultation,
                      style: theme.textTheme.labelLarge?.copyWith(
                        color: tab == selected
                            ? AppPalette.white
                            : AppPalette.navy,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// One request: its title; the notary's photo, name and the date; and the status pill on
/// the right.
class RequestCard extends StatelessWidget {
  const RequestCard({
    super.key,
    required this.document,
    required this.onTap,
    this.notary,
  });

  final DocumentSummary document;
  final NotaryOption? notary;
  final QAction? onTap;

  static const double avatarSize = 48;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String status = document.status.chipLabelOf(l10n);
    final String spokenStatus = document.status.labelOf(
      l10n,
      offerCount: document.offerCount,
      isConsultation: document.isConsultation,
    );
    final String? name = notary?.fullName ?? document.enpName;
    final DateTime? when = requestDateOf(document);
    final String? stamp = when == null ? null : PhFormats.dateTime(when);
    final NotaryOption? person = notary;
    return QCard(
      padding: const EdgeInsets.fromLTRB(14, 12, 12, 12),
      onTap: onTap,
      semanticLabel: QSemantics.spoken(<String?>[
        document.title,
        name ?? l10n.requestsNotAssigned,
        stamp,
        spokenStatus,
      ]),
      child: Row(
        children: <Widget>[
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                Text(
                  document.title,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.titleSmall?.copyWith(
                    color: AppPalette.navy,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 8),
                Row(
                  children: <Widget>[
                    if (person != null)
                      DirectoryAvatar(person: person, size: avatarSize)
                    else
                      _InitialsAvatar(name: name),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisSize: MainAxisSize.min,
                        children: <Widget>[
                          Text(
                            name ?? l10n.requestsNotAssigned,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: theme.textTheme.bodyMedium?.copyWith(
                              color: name == null
                                  ? AppSemanticColors.textSecondary
                                  : AppPalette.navy,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          if (stamp != null)
                            Text(
                              stamp,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: theme.textTheme.bodySmall?.copyWith(
                                color: AppSemanticColors.textSecondary,
                              ),
                            ),
                        ],
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(width: 10),
          RequestStatusPill(status: document.status, label: status),
        ],
      ),
    );
  }
}

/// The status pill on a request card.
class RequestStatusPill extends StatelessWidget {
  const RequestStatusPill({
    super.key,
    required this.status,
    required this.label,
  });

  final PlainStatus status;
  final String label;

  @override
  Widget build(BuildContext context) {
    final ({Color fill, Color ink, IconData? icon}) c = requestStatusColours(
      status,
    );
    return Container(
      key: const Key('requests-status-pill'),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: c.fill,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          if (c.icon != null) ...<Widget>[
            Icon(c.icon, size: 14, color: c.ink),
            const SizedBox(width: 4),
          ],
          Text(
            label,
            style: Theme.of(context).textTheme.labelMedium?.copyWith(
              color: c.ink,
              fontWeight: FontWeight.w700,
            ),
          ),
        ],
      ),
    );
  }
}

class _InitialsAvatar extends StatelessWidget {
  const _InitialsAvatar({required this.name});

  final String? name;

  @override
  Widget build(BuildContext context) {
    final String? initials = QScreenHeader.initialsFrom(name);
    return Container(
      width: RequestCard.avatarSize,
      height: RequestCard.avatarSize,
      alignment: Alignment.center,
      decoration: const BoxDecoration(
        color: AppPalette.lightBlue,
        shape: BoxShape.circle,
      ),
      child: initials == null
          ? const Icon(Icons.person_outline, color: AppPalette.royalBlue)
          : Text(
              initials,
              style: Theme.of(context).textTheme.titleSmall?.copyWith(
                color: AppPalette.royalBlue,
                fontWeight: FontWeight.w700,
              ),
            ),
    );
  }
}

class _Note extends StatelessWidget {
  const _Note({super.key, required this.text});

  final String text;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(16),
    decoration: BoxDecoration(
      color: kClientHomeRoundButton,
      borderRadius: BorderRadius.circular(16),
    ),
    child: Text(
      text,
      style: Theme.of(
        context,
      ).textTheme.bodyMedium?.copyWith(color: AppSemanticColors.textBody),
    ),
  );
}
