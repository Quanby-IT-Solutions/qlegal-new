import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/record_requests/enp_record_requests_api.dart';
import 'package:mobile/features/enp/presentation/record_requests/record_page_header.dart';
import 'package:mobile/features/enp/presentation/record_requests/record_request_models.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Record requests (spec §4.7, web `/notarial-record-requests`): inspection and
/// reproduction requests about the notary's ENB entries. A grey browse list with a search,
/// a kind + status filter and a KPI strip; a row opens the request and its stage actions.
class EnpRecordRequestsScreen extends ConsumerStatefulWidget {
  const EnpRecordRequestsScreen({super.key});

  @override
  ConsumerState<EnpRecordRequestsScreen> createState() =>
      _EnpRecordRequestsScreenState();
}

class _EnpRecordRequestsScreenState
    extends ConsumerState<EnpRecordRequestsScreen> {
  String _query = '';
  String _kind = 'all';
  String _status = 'all';
  late final QSearchDebouncer _debounce = QSearchDebouncer(
    (String v) => setState(() => _query = v.trim().toLowerCase()),
  );

  @override
  void dispose() {
    _debounce.dispose();
    super.dispose();
  }

  int get _active => (_kind != 'all' ? 1 : 0) + (_status != 'all' ? 1 : 0);

  List<RecordRequestSummary> _filtered(
    List<RecordRequestSummary> rows,
    AppL10n l10n,
  ) => <RecordRequestSummary>[
    for (final RecordRequestSummary r in rows)
      if ((_kind == 'all' || r.kind == _kind) &&
          (_status == 'all' || r.status == _status) &&
          (_query.isEmpty || r.searchText(l10n).contains(_query)))
        r,
  ];

  Future<void> _openFilters() async {
    final AppL10n l10n = context.l10n;
    String kind = _kind;
    String status = _status;
    int gen = 0;
    StateSetter? setSheet;
    final bool? applied = await showQFilterSheet(
      context: context,
      title: l10n.enpRrFilterTitle,
      onReset: () {
        kind = 'all';
        status = 'all';
        gen++;
        setSheet?.call(() {});
      },
      builder: (BuildContext _) => StatefulBuilder(
        builder: (BuildContext context, StateSetter set) {
          setSheet = set;
          return Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              QFormField(
                label: l10n.enpRrFilterType,
                child: DropdownButtonFormField<String>(
                  key: ValueKey<String>('record-filter-kind-$gen'),
                  initialValue: kind,
                  decoration: QFormField.decoration(context),
                  items: <DropdownMenuItem<String>>[
                    DropdownMenuItem<String>(
                      value: 'all',
                      child: Text(l10n.enpRrAllTypes),
                    ),
                    for (final MapEntry<String, String> k
                        in recordKindLabels(l10n).entries)
                      DropdownMenuItem<String>(
                        value: k.key,
                        child: Text(k.value),
                      ),
                  ],
                  onChanged: (String? v) => set(() => kind = v ?? 'all'),
                ),
              ),
              const SizedBox(height: AppSpacing.md),
              QFormField(
                label: l10n.enpRrFilterStatus,
                child: DropdownButtonFormField<String>(
                  key: ValueKey<String>('record-filter-status-$gen'),
                  initialValue: status,
                  decoration: QFormField.decoration(context),
                  items: <DropdownMenuItem<String>>[
                    DropdownMenuItem<String>(
                      value: 'all',
                      child: Text(l10n.enpRrAllStatuses),
                    ),
                    for (final MapEntry<String, String> s
                        in recordStatusLabels(l10n).entries)
                      DropdownMenuItem<String>(
                        value: s.key,
                        child: Text(s.value),
                      ),
                  ],
                  onChanged: (String? v) => set(() => status = v ?? 'all'),
                ),
              ),
            ],
          );
        },
      ),
      onApply: () {},
    );
    if (applied != true || !mounted) return;
    setState(() {
      _kind = kind;
      _status = status;
    });
  }

  Future<void> _refresh() async {
    ref.invalidate(enpRecordRequestsProvider);
    try {
      await ref.read(enpRecordRequestsProvider.future);
    } on Object {
      // The error state below carries it.
    }
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AsyncValue<List<RecordRequestSummary>> async = ref.watch(
      enpRecordRequestsProvider,
    );
    return Scaffold(
      key: const Key('enp-record-requests'),
      backgroundColor: theme.colorScheme.surface,
      body: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            EnpPageHeader(title: context.l10n.enpMoreRecordRequests),
            Expanded(
              child: QRefreshable(
                onRefresh: _refresh,
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  scrollCacheExtent: QRefreshable.unboundedCacheExtent,
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.md,
                    AppSpacing.xs,
                    AppSpacing.md,
                    AppSpacing.xl,
                  ),
                  children: _body(context, async),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  List<Widget> _body(
    BuildContext context,
    AsyncValue<List<RecordRequestSummary>> async,
  ) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    if (async.isLoading && !async.hasValue) {
      return const <Widget>[
        QSkeletonKpi(),
        SizedBox(height: AppSpacing.md),
        QSkeletonRows(count: 5),
      ];
    }
    if (async.hasError && !async.hasValue) {
      return <Widget>[
        const SizedBox(height: AppSpacing.xl),
        Center(
          child: Text(
            enpError(async.error!),
            key: const Key('record-requests-error'),
            textAlign: TextAlign.center,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: AppSurfaces.formError,
            ),
          ),
        ),
        Center(
          child: TextButton(
            onPressed: () => unawaited(_refresh()),
            child: Text(l10n.enpRrRetry),
          ),
        ),
      ];
    }
    final List<RecordRequestSummary> all =
        async.value ?? const <RecordRequestSummary>[];
    final List<RecordRequestSummary> rows = _filtered(all, l10n);
    final int open = all.where((RecordRequestSummary r) => r.isOpen).length;
    final DateFormat fmt = DateFormat.yMMMd();
    return <Widget>[
      QKpiCard(
        cells: <QKpiCell>[
          QKpiCell(label: l10n.enpRrKpiTotal, value: '${all.length}'),
          QKpiCell(label: l10n.enpRrKpiOpen, value: '$open'),
          QKpiCell(
            label: l10n.enpRrKpiClosed,
            value: '${all.length - open}',
          ),
        ],
        columns: 3,
      ),
      const SizedBox(height: AppSpacing.md),
      QSearchFilterBar(
        hint: l10n.enpRrSearchHint,
        onChanged: _debounce.call,
        onFilter: _openFilters,
        activeFilters: _active,
      ),
      if (_active > 0) ...<Widget>[
        const SizedBox(height: AppSpacing.xs),
        QFilterChips(
          labels: <String>[
            if (_kind != 'all') recordKindLabels(l10n)[_kind] ?? _kind,
            if (_status != 'all') recordStatusLabel(_status, l10n),
          ],
          onRemove: (int i) => setState(() {
            final List<String> active = <String>[
              if (_kind != 'all') 'kind',
              if (_status != 'all') 'status',
            ];
            if (active[i] == 'kind') {
              _kind = 'all';
            } else {
              _status = 'all';
            }
          }),
          onClearAll: () => setState(() {
            _kind = 'all';
            _status = 'all';
          }),
        ),
      ],
      const SizedBox(height: AppSpacing.md),
      if (rows.isEmpty)
        Padding(
          padding: const EdgeInsets.symmetric(vertical: AppSpacing.xl),
          child: Center(
            child: Text(
              all.isEmpty ? l10n.enpRrEmpty : l10n.enpRrNoMatch,
              key: const Key('record-requests-empty'),
              textAlign: TextAlign.center,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: AppSemanticColors.textSecondary,
              ),
            ),
          ),
        )
      else
        for (final RecordRequestSummary r in rows) ...<Widget>[
          QEntityRow(
            key: Key('record-request-${r.id}'),
            title: r.title(l10n),
            detail: <String>[
              r.kindLabel(l10n),
              if (r.requesterName.isNotEmpty) r.requesterName,
              if (r.referenceNo.isNotEmpty) r.referenceNo,
            ].join(' · '),
            statusLabel: r.statusLabel(l10n),
            statusTone: QStatusBadge.enpTone(r.status),
            stamp: r.updatedAt == null ? null : fmt.format(r.updatedAt!),
            leadingIcon: r.kind == 'inspection'
                ? Icons.search_outlined
                : Icons.content_copy_outlined,
            semanticLabel:
                '${r.title(l10n)}, ${r.kindLabel(l10n)}, ${r.statusLabel(l10n)}',
            onTap: () =>
                context.push<void>(AppRoutes.enpRecordRequestDetailFor(r.id)),
          ),
          const SizedBox(height: AppSpacing.xs),
        ],
    ];
  }
}
