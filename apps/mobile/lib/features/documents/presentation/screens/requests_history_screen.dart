import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/client_requests_screen.dart';
import 'package:mobile/features/home/presentation/widgets/client_search_filter_bar.dart';
import 'package:mobile/features/home/presentation/widgets/directory_cards.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The client's History page (Requests History): every finished request, across
/// Notarization and Consultation, with All / Completed / Ended / Cancelled chips.
///
/// Finished means the Completed group (notarized, consultation complete), the Ended
/// group (session ended unnotarized, session time passed, expired) or Cancelled.
class RequestsHistoryScreen extends StatefulWidget {
  const RequestsHistoryScreen({
    super.key,
    required this.list,
    required this.onOpen,
    required this.onGetHelp,
    required this.onBack,
    this.loading = false,
    this.onRefresh,
    this.now,
  });

  final DocumentList list;
  final bool loading;

  /// Opens a request exactly as the Requests list does.
  final Future<void> Function(DocumentSummary document) onOpen;
  final void Function(DocumentSummary document) onGetHelp;
  final VoidCallback onBack;
  final Future<void> Function()? onRefresh;
  final DateTime? now;

  @override
  State<RequestsHistoryScreen> createState() => _RequestsHistoryScreenState();
}

class _RequestsHistoryScreenState extends State<RequestsHistoryScreen> {
  final TextEditingController _search = TextEditingController();
  RequestStatusGroup? _chip;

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

  List<DocumentSummary> get _history => <DocumentSummary>[
    for (final DocumentSummary d in widget.list.settledAt(_now).documents)
      if (requestIsHistory(d)) d,
  ];

  List<DocumentSummary> _rows(List<DocumentSummary> history) {
    final RequestStatusGroup? chip = _chip;
    final DocumentList searched = DocumentList(
      documents: <DocumentSummary>[
        for (final DocumentSummary d in history)
          if (chip == null || requestHistoryGroupOf(d) == chip) d,
      ],
    ).search(_search.text.trim());
    final List<DocumentSummary> rows = <DocumentSummary>[...searched.documents];
    // Newest first, by the date the card shows; undated rows last.
    rows.sort((DocumentSummary a, DocumentSummary b) {
      final DateTime? x = requestDateOf(a);
      final DateTime? y = requestDateOf(b);
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return y.compareTo(x);
    });
    return rows;
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String query = _search.text.trim();
    final List<DocumentSummary> history = _history;
    final List<DocumentSummary> rows = widget.loading
        ? const <DocumentSummary>[]
        : _rows(history);

    return Material(
      key: const Key('requests-history'),
      color: AppPalette.white,
      child: SafeArea(
        bottom: false,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
              child: Row(
                children: <Widget>[
                  Material(
                    color: kClientHomeRoundButton,
                    shape: const CircleBorder(),
                    child: InkWell(
                      key: const Key('requests-history-back'),
                      customBorder: const CircleBorder(),
                      onTap: widget.onBack,
                      child: SizedBox.square(
                        dimension: AppSizing.minTouchTarget,
                        child: Icon(
                          Icons.arrow_back,
                          color: AppPalette.navy,
                          semanticLabel: l10n.commonBack,
                        ),
                      ),
                    ),
                  ),
                  Expanded(
                    child: Semantics(
                      header: true,
                      child: Text(
                        l10n.requestsHistory,
                        key: const Key('requests-history-title'),
                        textAlign: TextAlign.center,
                        style: theme.textTheme.titleLarge?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: AppSizing.minTouchTarget),
                ],
              ),
            ),
            Expanded(
              child: QRefreshable(
                onRefresh: widget.onRefresh ?? () async {},
                child: ListView(
                  key: const Key('requests-history-list'),
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: AppLayout.behindBottomBar(
                    context,
                    const EdgeInsets.fromLTRB(20, 12, 20, 24),
                  ),
                  children: <Widget>[
                    ClientSearchFilterBar(
                      hint: l10n.requestsHistorySearchHint,
                      controller: _search,
                      onChanged: (_) => setState(() {}),
                      searchKey: const Key('requests-history-search'),
                    ),
                    const SizedBox(height: 12),
                    SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      child: Row(
                        children: <Widget>[
                          for (final RequestStatusGroup? chip
                              in <RequestStatusGroup?>[
                                null,
                                RequestStatusGroup.completed,
                                RequestStatusGroup.ended,
                                RequestStatusGroup.cancelled,
                              ]) ...<Widget>[
                            _HistoryChip(
                              key: Key(
                                'requests-history-chip-${chip?.name ?? 'all'}',
                              ),
                              label: chip == null
                                  ? l10n.requestsHistoryAll
                                  : chip.labelOf(l10n),
                              selected: chip == _chip,
                              onTap: () => setState(() => _chip = chip),
                            ),
                            const SizedBox(width: 8),
                          ],
                        ],
                      ),
                    ),
                    const SizedBox(height: 14),
                    if (widget.loading)
                      const Padding(
                        key: Key('requests-history-loading'),
                        padding: EdgeInsets.symmetric(vertical: 48),
                        child: Center(
                          child: CircularProgressIndicator(
                            color: kClientHomeBrandBlue,
                          ),
                        ),
                      )
                    else if (rows.isEmpty)
                      _HistoryNote(
                        key: const Key('requests-history-empty'),
                        text: history.isEmpty && query.isEmpty
                            ? l10n.requestsHistoryEmpty
                            : query.isNotEmpty
                            ? l10n.docListNoMatches(query)
                            : l10n.requestsNoFilterMatches,
                      )
                    else
                      for (final DocumentSummary d in rows)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 8),
                          child: HistoryRequestCard(
                            key: Key('requests-history-card-${d.id}'),
                            document: d,
                            onTap: d.status.isActionable
                                ? () => widget.onOpen(d)
                                : d.status.offersSupport
                                ? () async => widget.onGetHelp(d)
                                : null,
                          ),
                        ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _HistoryChip extends StatelessWidget {
  const _HistoryChip({
    super.key,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    selected: selected,
    child: GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 9),
        decoration: BoxDecoration(
          color: selected ? kClientHomeBrandBlue : kClientHomeRoundButton,
          borderRadius: BorderRadius.circular(999),
        ),
        child: Text(
          label,
          style: Theme.of(context).textTheme.labelLarge?.copyWith(
            color: selected ? AppPalette.white : AppPalette.navy,
            fontWeight: FontWeight.w700,
          ),
        ),
      ),
    ),
  );
}

/// A finished request: an icon tile, the title, its type, the date and time, and the
/// History status pill. Same card and pill styling as the Requests [RequestCard].
class HistoryRequestCard extends StatelessWidget {
  const HistoryRequestCard({
    super.key,
    required this.document,
    required this.onTap,
  });

  final DocumentSummary document;
  final QAction? onTap;

  static const double tileSize = 48;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final RequestStatusGroup group =
        requestHistoryGroupOf(document) ?? RequestStatusGroup.ended;
    final String type = document.isConsultation
        ? l10n.directoryTabConsultation
        : l10n.directoryTabNotarization;
    final DateTime? when = requestDateOf(document);
    final String? stamp = when == null ? null : PhFormats.dateTime(when);
    final (
      Color tile,
      Color ink,
      IconData icon,
    ) = group == RequestStatusGroup.cancelled
        ? (
            AppSemanticColors.errorContainer,
            AppSemanticColors.error,
            Icons.description_outlined,
          )
        : document.isConsultation
        ? (
            kClientHomeRoundButton,
            AppSemanticColors.textSecondary,
            Icons.headset_mic_outlined,
          )
        : (
            AppPalette.lightBlue,
            kClientHomeBrandBlue,
            Icons.description_outlined,
          );
    return QCard(
      padding: const EdgeInsets.fromLTRB(14, 12, 12, 12),
      onTap: onTap,
      semanticLabel: QSemantics.spoken(<String?>[
        document.title,
        type,
        stamp,
        group.labelOf(l10n),
      ]),
      child: Row(
        children: <Widget>[
          Container(
            key: const Key('requests-history-icon'),
            width: tileSize,
            height: tileSize,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: tile,
              borderRadius: BorderRadius.circular(12),
            ),
            child: Icon(icon, color: ink),
          ),
          const SizedBox(width: 12),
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
                Text(
                  type,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: AppSemanticColors.textSecondary,
                  ),
                ),
                if (stamp != null) ...<Widget>[
                  const SizedBox(height: 4),
                  Text(
                    stamp,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: AppSemanticColors.textSecondary,
                    ),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(width: 10),
          HistoryStatusPill(group: group),
        ],
      ),
    );
  }
}

/// Completed (green, check), Cancelled (red, x) or Ended (grey, grey dot).
class HistoryStatusPill extends StatelessWidget {
  const HistoryStatusPill({super.key, required this.group});

  final RequestStatusGroup group;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final (Color fill, Color ink) = switch (group) {
      RequestStatusGroup.completed => (
        AppSemanticColors.successContainer,
        AppSemanticColors.success,
      ),
      RequestStatusGroup.cancelled => (
        AppSemanticColors.errorContainer,
        AppSemanticColors.error,
      ),
      _ => (AppPalette.warmGray, AppSemanticColors.disabledForeground),
    };
    final Widget glyph = switch (group) {
      RequestStatusGroup.completed => Icon(
        Icons.check_circle_outline,
        size: 14,
        color: ink,
      ),
      RequestStatusGroup.cancelled => Icon(
        Icons.cancel_outlined,
        size: 14,
        color: ink,
      ),
      _ => Container(
        width: 8,
        height: 8,
        decoration: BoxDecoration(color: ink, shape: BoxShape.circle),
      ),
    };
    return Container(
      key: const Key('requests-history-status-pill'),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: fill,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          glyph,
          const SizedBox(width: 4),
          Text(
            group.labelOf(l10n),
            style: Theme.of(context).textTheme.labelMedium?.copyWith(
              color: ink,
              fontWeight: FontWeight.w700,
            ),
          ),
        ],
      ),
    );
  }
}

class _HistoryNote extends StatelessWidget {
  const _HistoryNote({super.key, required this.text});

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
