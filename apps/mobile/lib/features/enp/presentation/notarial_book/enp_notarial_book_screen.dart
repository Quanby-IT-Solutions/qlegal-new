import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/presentation/notarial_book/notarial_book_client.dart';
import 'package:mobile/features/enp/presentation/notarial_book/notarial_book_entry_screen.dart';
import 'package:mobile/features/enp/presentation/notarial_book/notarial_book_model.dart';
import 'package:mobile/features/enp/presentation/notarial_book/notarial_book_register_pdf.dart';
import 'package:mobile/features/enp/presentation/notarial_book/notarial_book_sheets.dart';
import 'package:mobile/features/enp/presentation/notarial_book/notarial_book_strings.dart';
import 'package:mobile/features/enp/presentation/notarial_book/notarial_book_tour.dart';
import 'package:mobile/features/home/presentation/widgets/client_filter_sheet.dart';
import 'package:mobile/features/home/presentation/widgets/client_search_filter_bar.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// How many rows one "Load more" adds (the web page's default page size).
const int kNotarialBookPageSize = 10;

/// The native Notarial Book (spec §4.4, mockup 05; web `features/registry`).
///
/// A compliance banner, the month navigator, the KPI card with Sync / Submit book,
/// search and filters, then the month's entries grouped by day. Rows open the entry
/// detail page. Everything reads and writes through the registry API
/// ([NotarialBookClient]); nothing is sample data.
class EnpNotarialBookScreen extends ConsumerStatefulWidget {
  const EnpNotarialBookScreen({super.key});

  @override
  ConsumerState<EnpNotarialBookScreen> createState() =>
      _EnpNotarialBookScreenState();
}

class _EnpNotarialBookScreenState extends ConsumerState<EnpNotarialBookScreen> {
  AppL10n get l10n => context.l10n;

  late final String _activeKey = currentBookKey();
  late String? _bookKey = _activeKey;
  String _query = '';
  EnbFilter _filter = const EnbFilter();
  int _shown = kNotarialBookPageSize;
  final TextEditingController _search = TextEditingController();
  bool _tourScheduled = false;

  final GlobalKey _kpiTotalKey = GlobalKey();
  final GlobalKey _kpiPendingKey = GlobalKey();
  final GlobalKey _monthNavKey = GlobalKey();
  final GlobalKey _submitKey = GlobalKey();
  final GlobalKey _searchKey = GlobalKey();
  final GlobalKey _filterKey = GlobalKey();
  final GlobalKey _entryRowKey = GlobalKey();
  final GlobalKey _syncKey = GlobalKey();

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  NotarialBookClient get _client => ref.read(notarialBookClientProvider);

  /// Secretaries are view-only on the book (web `registry-content.tsx`:
  /// `readOnly = role === "secretary" || Boolean(actingEnpUserId)`). Mobile has no
  /// acting-ENP picker, so only the profile role is checked.
  bool get _readOnly {
    final UserProfile? profile = ref.watch(currentProfileProvider).value;
    return profile?.role == 'secretary';
  }

  Future<void> _refresh() async {
    ref.invalidate(enbLedgerSignatureProvider);
    final Future<List<EnbAct>> fresh = ref.refresh(enbActsProvider.future);
    await fresh;
  }

  void _setBook(String? key) => setState(() {
    _bookKey = key;
    _shown = kNotarialBookPageSize;
  });

  void _snack(String message) => ScaffoldMessenger.maybeOf(
    context,
  )?.showSnackBar(SnackBar(content: Text(message)));

  Future<void> _openEntry(EnbAct act) async {
    await Navigator.of(context).push<void>(
      QPage.imperative<void>(
        builder: (BuildContext _) => NotarialBookEntryScreen(
          actId: act.id,
          readOnly: _readOnly,
        ),
      ),
    );
  }

  Future<void> _startTour({bool markComplete = true}) async {
    if (!mounted) return;
    await showNotarialBookTour(
      context,
      markComplete: markComplete,
      steps: notarialBookTourSteps(
        context.l10n,
        kpiTotal: _kpiTotalKey,
        kpiPending: _kpiPendingKey,
        monthNav: _monthNavKey,
        submit: _submitKey,
        search: _searchKey,
        filter: _filterKey,
        entryRow: _entryRowKey,
        sync: _syncKey,
      ),
    );
  }

  void _maybeAutoTour() {
    if (_tourScheduled || _readOnly) return;
    _tourScheduled = true;
    unawaited(() async {
      final bool done = await hasCompletedNotarialBookTour();
      if (done || !mounted) return;
      // Let the first frame paint KPI / month nav so anchors resolve.
      await Future<void>.delayed(const Duration(milliseconds: 400));
      if (!mounted) return;
      await _startTour();
    }());
  }

  Future<void> _submitBook(List<EnbAct> monthActs) async {
    if (_readOnly) return;
    final String? key = _bookKey;
    if (key == null) return;
    UserProfile? profile;
    try {
      profile = await ref.read(currentProfileProvider.future);
    } catch (_) {
      // The message still sends; it just names "the electronic notary public".
    }
    if (!mounted) return;
    final bool? sent = await showSubmitBookSheet(
      context,
      client: _client,
      bookKey: key,
      entryCount: monthActs.length,
      enpName: profile?.name ?? '',
      enpEmail: profile?.email,
    );
    if (sent == true) await _refresh();
  }

  Future<void> _bulkSync(List<EnbAct> pending) async {
    if (_readOnly) return;
    final bool? done = await showBulkSyncSheet(
      context,
      client: _client,
      pending: pending,
    );
    if (done == true) await _refresh();
  }

  Future<void> _incomplete() async {
    if (_readOnly) return;
    final bool? done = await showIncompleteActSheet(context, client: _client);
    if (done == true) await _refresh();
  }

  Future<void> _signature() async {
    if (_readOnly) return;
    EnbLedgerSignature current = const EnbLedgerSignature();
    try {
      current = await ref.read(enbLedgerSignatureProvider.future);
    } catch (_) {
      // A signature that will not load still lets the ENP draw a new one.
    }
    if (!mounted) return;
    final bool? saved = await showEnbSignatureSheet(
      context,
      client: _client,
      current: current,
    );
    if (saved == true) ref.invalidate(enbLedgerSignatureProvider);
  }

  Future<void> _exportCsv(List<EnbAct> visible) async {
    if (visible.isEmpty) {
      _snack(NbStrings.exportEmpty(l10n));
      return;
    }
    try {
      final DateTime now = DateTime.now();
      final String day =
          '${now.year}-${now.month.toString().padLeft(2, '0')}-${now.day.toString().padLeft(2, '0')}';
      final List<int> bytes = utf8.encode('﻿${buildCsv(visible)}');
      final RenderBox? box = context.findRenderObject() as RenderBox?;
      await SharePlus.instance.share(
        ShareParams(
          files: <XFile>[
            XFile.fromData(Uint8List.fromList(bytes), mimeType: 'text/csv'),
          ],
          fileNameOverrides: <String>['registry-export-$day.csv'],
          sharePositionOrigin: box == null
              ? null
              : box.localToGlobal(Offset.zero) & box.size,
        ),
      );
      if (mounted) _snack(NbStrings.exportDone(l10n));
    } catch (_) {
      if (mounted) _snack(NbStrings.exportFailed(l10n));
    }
  }

  /// Same register content as web Export PDF, written as a real PDF (pure Dart,
  /// no packages) and shared like CSV / other downloads.
  Future<void> _exportPdf(List<EnbAct> visible) async {
    try {
      UserProfile? profile;
      try {
        profile = await ref.read(currentProfileProvider.future);
      } catch (_) {}
      final EnbRegisterExportProfile exportProfile = await _client.exportProfile(
        fallbackName: profile?.name ?? '',
      );
      String? enf;
      try {
        enf = await _client.exportContext();
      } catch (_) {}
      String? signature;
      try {
        signature = (await ref.read(enbLedgerSignatureProvider.future)).resolved;
      } catch (_) {}
      if (!mounted) return;
      final Uint8List bytes = buildNotarialRegisterPdf(
        acts: visible,
        profile: exportProfile,
        enfAccreditationNo: enf,
        bookYearKey: _bookKey,
      );
      final DateTime now = DateTime.now();
      final String day =
          '${now.year}-${now.month.toString().padLeft(2, '0')}-${now.day.toString().padLeft(2, '0')}';
      final String name = _bookKey == null
          ? 'notarial-register-$day.pdf'
          : 'notarial-register-$_bookKey.pdf';
      final Directory dir = await getTemporaryDirectory();
      final File file = File('${dir.path}/$name');
      await file.writeAsBytes(bytes, flush: true);
      if (!mounted) return;
      final RenderBox? box = context.findRenderObject() as RenderBox?;
      await SharePlus.instance.share(
        ShareParams(
          files: <XFile>[
            XFile(file.path, mimeType: 'application/pdf', name: name),
          ],
          sharePositionOrigin: box == null
              ? null
              : box.localToGlobal(Offset.zero) & box.size,
        ),
      );
      if (!mounted) return;
      _snack(
        signature == null || signature.isEmpty
            ? NbStrings.noSignatureSnack(l10n)
            : NbStrings.exportPdfDone(l10n),
      );
    } catch (_) {
      if (mounted) _snack(NbStrings.exportFailed(l10n));
    }
  }

  Future<void> _openFilter(List<EnbAct> all) async {
    final List<String> keys = <String>{
      for (int i = 0; i < 24; i++) shiftBookKey(_activeKey, -i),
      for (final EnbAct a in all)
        if (a.bookKey != null) a.bookKey!,
    }.toList()..sort((String a, String b) => b.compareTo(a));
    final ClientFilterSelection? applied = await showClientFilterSheet(
      context,
      key: const Key('nb-filter-sheet'),
      initial: <String, Set<Object>>{
        if (_bookKey != null) 'book': <Object>{_bookKey!},
        if (_filter.actType != null) 'actType': <Object>{_filter.actType!},
        if (_filter.sort != EnbSort.book) 'sort': <Object>{_filter.sort},
      },
      sections: <ClientFilterSection>[
        ClientFilterSection(
          id: 'book',
          title: NbStrings.filterMonthlyBook(l10n),
          exclusive: true,
          options: <ClientFilterOption>[
            for (final String k in keys)
              ClientFilterOption(
                key: Key('nb-filter-book-$k'),
                value: k,
                label: bookMonthLabel(k, l10n),
              ),
          ],
        ),
        ClientFilterSection(
          id: 'actType',
          title: NbStrings.filterActType(l10n),
          exclusive: true,
          options: <ClientFilterOption>[
            for (final MapEntry<String, String> e
                in actTypeLabels(l10n).entries)
              ClientFilterOption(
                key: Key('nb-filter-type-${e.key}'),
                value: e.key,
                label: e.value,
              ),
          ],
        ),
        ClientFilterSection(
          id: 'sort',
          title: NbStrings.filterSort(l10n),
          exclusive: true,
          options: <ClientFilterOption>[
            ClientFilterOption(
              key: const Key('nb-filter-sort-book'),
              value: EnbSort.book,
              label: NbStrings.sortBook(l10n),
            ),
            ClientFilterOption(
              key: const Key('nb-filter-sort-newest'),
              value: EnbSort.newest,
              label: NbStrings.sortNewest(l10n),
            ),
          ],
        ),
      ],
    );
    if (applied == null || !mounted) return;
    final Set<Object>? bookPicked = applied['book'];
    final Set<Object>? typePicked = applied['actType'];
    final Set<Object>? sortPicked = applied['sort'];
    setState(() {
      // Clear = all books (null), matching the old "All books" dropdown.
      _bookKey = bookPicked == null || bookPicked.isEmpty
          ? null
          : bookPicked.first as String;
      _filter = EnbFilter(
        actType: typePicked == null || typePicked.isEmpty
            ? null
            : typePicked.first as String,
        sort: sortPicked == null || sortPicked.isEmpty
            ? EnbSort.book
            : sortPicked.first as EnbSort,
      );
      _shown = kNotarialBookPageSize;
    });
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AsyncValue<List<EnbAct>> acts = ref.watch(enbActsProvider);
    final List<EnbAct> all = acts.value ?? const <EnbAct>[];
    final List<EnbAct> month = _bookKey == null
        ? all
        : all.where((EnbAct a) => a.bookKey == _bookKey).toList();
    final List<EnbAct> visible = visibleActs(
      all,
      bookKey: _bookKey,
      query: _query,
      filter: _filter,
    );
    // ENP-005 / R-08: same sync source as Home.
    final EnbSyncCounts? syncCounts = ref
        .watch(enbSyncCountsProvider)
        .whenOrNull(data: (EnbSyncCounts c) => c);
    final ({int pending, int failed}) monthSync =
        syncCounts?.forBook(_bookKey) ?? (pending: 0, failed: 0);
    final List<EnbAct> pendingMonth = month
        .where((EnbAct a) => a.needsSync)
        .toList();
    final List<EnbAct> pendingAll = all
        .where((EnbAct a) => a.needsSync)
        .toList();
    // Keep month KPI aligned with shared counts when available.
    final int pendingSyncKpi = syncCounts == null
        ? pendingMonth.length
        : monthSync.pending;
    final int failedSyncKpi = monthSync.failed;

    if (acts.hasValue) _maybeAutoTour();

    return Scaffold(
      backgroundColor: theme.colorScheme.surface,
      body: SafeArea(
        bottom: false,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            _Header(
              readOnly: _readOnly,
              onSelected: (_Menu m) async {
                switch (m) {
                  case _Menu.csv:
                    await _exportCsv(visible);
                  case _Menu.pdf:
                    await _exportPdf(visible);
                  case _Menu.signature:
                    await _signature();
                  case _Menu.incomplete:
                    await _incomplete();
                  case _Menu.bulk:
                    await _bulkSync(pendingAll);
                  case _Menu.tour:
                    await _startTour(markComplete: true);
                }
              },
            ),
            Expanded(
              child: QRefreshable(
                onRefresh: _refresh,
                child: _body(
                  theme,
                  acts,
                  all,
                  month,
                  visible,
                  pendingMonth,
                  pendingAll,
                  pendingSyncKpi: pendingSyncKpi,
                  failedSyncKpi: failedSyncKpi,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _body(
    ThemeData theme,
    AsyncValue<List<EnbAct>> acts,
    List<EnbAct> all,
    List<EnbAct> month,
    List<EnbAct> visible,
    List<EnbAct> pendingMonth,
    List<EnbAct> pendingAll, {
    required int pendingSyncKpi,
    required int failedSyncKpi,
  }) {
    const EdgeInsets pad = EdgeInsets.fromLTRB(
      AppSpacing.md,
      AppSpacing.xs,
      AppSpacing.md,
      AppSpacing.xl,
    );
    if (acts.isLoading && !acts.hasValue) {
      return ListView(
        key: const Key('nb-loading'),
        padding: pad,
        children: <Widget>[
          QSkeletonKpi(),
          SizedBox(height: AppSpacing.md),
          QSkeletonRows(count: 4),
        ],
      );
    }
    if (acts.hasError && !acts.hasValue) {
      return ListView(
        key: const Key('nb-error'),
        padding: pad,
        children: <Widget>[
          _Notice(
            tone: _NoticeTone.error,
            icon: Icons.error_outline,
            text: NbStrings.loadFailed(l10n),
            action: QButton.secondary(
              label: NbStrings.retry(l10n),
              onPressed: _refresh,
            ),
          ),
        ],
      );
    }

    final EnbCounts baseCounts = EnbCounts.of(month);
    final EnbCounts counts = EnbCounts(
      total: baseCounts.total,
      pendingSync: pendingSyncKpi,
      incomplete: baseCounts.incomplete,
      voided: baseCounts.voided,
    );
    final int expired = all.where((EnbAct a) => a.storageExpired).length;
    final int expiring = all
        .where((EnbAct a) => a.storageStatus == 'expiring')
        .length;
    final List<EnbAct> page = visible.take(_shown).toList();
    final bool readOnly = _readOnly;

    return ListView(
      key: const Key('nb-scroll'),
      padding: pad,
      children: <Widget>[
        if (readOnly) ...<Widget>[
          _ViewOnlyBanner(key: const Key('nb-view-only')),
          const SizedBox(height: AppSpacing.sm),
        ],
        if (_bookKey != null &&
            _bookKey!.compareTo(_activeKey) <= 0) ...<Widget>[
          _complianceBanner(_bookKey!),
          const SizedBox(height: AppSpacing.sm),
        ],
        if (expired > 0 || expiring > 0) ...<Widget>[
          _Notice(
            tone: _NoticeTone.warning,
            icon: Icons.inventory_2_outlined,
            text: <String>[
              if (expired > 0) '$expired ${NbStrings.storageExpiredBanner(l10n)}.',
              if (expiring > 0) '$expiring ${NbStrings.storageExpiringBanner(l10n)}.',
              NbStrings.storageCost(l10n),
            ].join(' '),
          ),
          const SizedBox(height: AppSpacing.sm),
        ],
        KeyedSubtree(
          key: _monthNavKey,
          child: _MonthNavigator(
            bookKey: _bookKey,
            activeKey: _activeKey,
            entryCount: month.length,
            onSelect: _setBook,
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
        if (failedSyncKpi > 0) ...<Widget>[
          Text(
            context.l10n.enpDailyFailedScSync(failedSyncKpi),
            key: const Key('nb-failed-sync'),
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
              color: AppSurfaces.formError,
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
        ],
        _kpiCard(counts, pendingMonth, month, readOnly: readOnly),
        const SizedBox(height: AppSpacing.sm),
        KeyedSubtree(
          key: _searchKey,
          child: ClientSearchFilterBar(
            hint: NbStrings.searchHint(l10n),
            controller: _search,
            onChanged: (String v) => setState(() {
              _query = v;
              _shown = kNotarialBookPageSize;
            }),
            onFilter: () => _openFilter(all),
            activeFilters: _filter.activeCount + (_bookKey == null ? 1 : 0),
            filterKey: const Key('q-filter-button'),
            searchKey: const Key('q-search-field'),
          ),
        ),
        // Filter button lives inside ClientSearchFilterBar; keep a silent key for the tour.
        SizedBox(key: _filterKey, height: 0),
        const SizedBox(height: AppSpacing.md),
        if (page.isEmpty)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: AppSpacing.xl),
            child: Text(
              key: const Key('nb-empty'),
              all.isEmpty
                  ? NbStrings.emptyBook(l10n)
                  : (_query.trim().isNotEmpty || _filter.activeCount > 0)
                  ? NbStrings.emptyFiltered(l10n)
                  : NbStrings.emptyMonth(l10n),
              textAlign: TextAlign.center,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: AppSemanticColors.textSecondary,
              ),
            ),
          )
        else
          for (final (int gi, ({String day, List<EnbAct> acts}) g)
              in groupByDay(page).indexed) ...<Widget>[
            _DayHeading(day: g.day, count: g.acts.length),
            for (final (int ai, EnbAct a) in g.acts.indexed) ...<Widget>[
              KeyedSubtree(
                key: gi == 0 && ai == 0 ? _entryRowKey : ValueKey<String>(a.id),
                child: _EntryRow(act: a, onTap: () => _openEntry(a)),
              ),
              const SizedBox(height: AppSpacing.xs),
            ],
            const SizedBox(height: AppSpacing.sm),
          ],
        if (visible.length > _shown)
          Center(
            child: TextButton(
              key: const Key('nb-load-more'),
              onPressed: () => setState(() => _shown += kNotarialBookPageSize),
              child: Text(NbStrings.loadMore(l10n)),
            ),
          ),
      ],
    );
  }

  /// KPI card 2x2 with the Sync and Submit actions in its footer (mockup 05).
  Widget _kpiCard(
    EnbCounts c,
    List<EnbAct> pendingMonth,
    List<EnbAct> month, {
    required bool readOnly,
  }) {
    final ThemeData theme = Theme.of(context);
    final bool canSubmit = _bookKey != null && !readOnly;
    return QSoftCard(
      padding: EdgeInsets.zero,
      child: Column(
        children: <Widget>[
          KeyedSubtree(
            key: _kpiTotalKey,
            child: KeyedSubtree(
              key: _kpiPendingKey,
              child: QKpiCard(
                cells: <QKpiCell>[
                  QKpiCell(label: NbStrings.kpiTotal(l10n), value: '${c.total}'),
                  QKpiCell(
                    label: NbStrings.kpiPending(l10n),
                    value: '${c.pendingSync}',
                  ),
                  QKpiCell(
                    label: NbStrings.kpiIncomplete(l10n),
                    value: '${c.incomplete}',
                  ),
                  QKpiCell(label: NbStrings.kpiVoid(l10n), value: '${c.voided}'),
                ],
              ),
            ),
          ),
          if (!readOnly) ...<Widget>[
            Divider(height: 1, color: theme.colorScheme.outlineVariant),
            Padding(
              padding: const EdgeInsets.all(AppSpacing.sm),
              child: Row(
                children: <Widget>[
                  Expanded(
                    child: KeyedSubtree(
                      key: _syncKey,
                      child: QButton.primary(
                        key: const Key('nb-sync-pending'),
                        label: pendingMonth.isEmpty
                            ? NbStrings.syncAction(l10n)
                            : l10n.enpNbSyncPendingCount(pendingMonth.length),
                        icon: Icons.sync,
                        onPressed: pendingMonth.isEmpty
                            ? null
                            : () => _bulkSync(pendingMonth),
                        disabledReason: NbStrings.syncNoneToDo(l10n),
                        analyticsAction: 'enb_sync_pending',
                      ),
                    ),
                  ),
                  const SizedBox(width: AppSpacing.xs),
                  Expanded(
                    child: KeyedSubtree(
                      key: _submitKey,
                      child: QButton.secondary(
                        key: const Key('nb-submit-book'),
                        label: NbStrings.submitBook(l10n),
                        onPressed: canSubmit ? () => _submitBook(month) : null,
                        disabledReason: NbStrings.filterMonthlyBook(l10n),
                        analyticsAction: 'enb_submit_book',
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _complianceBanner(String key) {
    final int days = daysToDeadline(key);
    final String due = formatDeadline(submissionDeadline(key), l10n);
    final String month =
        monthNamesOf(l10n)[int.parse(key.split('-')[1]) - 1];
    final bool overdue = days < 0;
    return _Notice(
      key: const Key('nb-compliance'),
      tone: overdue ? _NoticeTone.error : _NoticeTone.warning,
      icon: Icons.schedule,
      richText: overdue
          ? <TextSpan>[
              TextSpan(
                text: '${NbStrings.overdueLead(l10n)} $month book was due $due. ',
                style: const TextStyle(fontWeight: FontWeight.w700),
              ),
              TextSpan(text: NbStrings.overdueRule(l10n)),
            ]
          : <TextSpan>[
              TextSpan(
                text: '${NbStrings.dueLead(l10n)} $month ${NbStrings.dueBook(l10n)} $due. ',
                style: const TextStyle(fontWeight: FontWeight.w700),
              ),
              TextSpan(text: NbStrings.dueRule(l10n)),
            ],
    );
  }
}

enum _Menu { csv, pdf, signature, incomplete, bulk, tour }

/// Back, the page title and the round grey overflow button (mockup 05).
class _Header extends StatelessWidget {
  const _Header({required this.onSelected, required this.readOnly});

  final Future<void> Function(_Menu) onSelected;
  final bool readOnly;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.xs,
        AppSpacing.xs,
        AppSpacing.md,
        AppSpacing.xs,
      ),
      child: Row(
        children: <Widget>[
          IconButton(
            key: const Key('nb-back'),
            tooltip: NbStrings.back(l10n),
            icon: const Icon(Icons.arrow_back),
            onPressed: () =>
                context.canPop() ? context.pop() : context.go(AppRoutes.others),
          ),
          Expanded(
            child: Semantics(
              header: true,
              child: Text(
                NbStrings.title(l10n),
                style: theme.textTheme.headlineSmall?.copyWith(
                  color: AppPalette.navy,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ),
          PopupMenuButton<_Menu>(
            key: const Key('nb-menu'),
            tooltip: NbStrings.menuTooltip(l10n),
            onSelected: (_Menu m) => unawaited(onSelected(m)),
            color: theme.colorScheme.surface,
            icon: Container(
              width: AppSizing.minTouchTarget,
              height: AppSizing.minTouchTarget,
              decoration: BoxDecoration(
                color: theme.colorScheme.surfaceContainer,
                shape: BoxShape.circle,
              ),
              child: const Icon(Icons.more_horiz, color: AppPalette.navy),
            ),
            itemBuilder: (BuildContext _) => <PopupMenuEntry<_Menu>>[
              PopupMenuItem<_Menu>(
                value: _Menu.csv,
                child: Text(NbStrings.menuExportCsv(l10n)),
              ),
              PopupMenuItem<_Menu>(
                value: _Menu.pdf,
                child: Text(NbStrings.menuExportPdf(l10n)),
              ),
              if (!readOnly) ...<PopupMenuEntry<_Menu>>[
                PopupMenuItem<_Menu>(
                  value: _Menu.signature,
                  child: Text(NbStrings.menuSignature(l10n)),
                ),
                PopupMenuItem<_Menu>(
                  value: _Menu.incomplete,
                  child: Text(NbStrings.menuIncomplete(l10n)),
                ),
                PopupMenuItem<_Menu>(
                  value: _Menu.bulk,
                  child: Text(NbStrings.menuBulkSync(l10n)),
                ),
              ],
              PopupMenuItem<_Menu>(
                value: _Menu.tour,
                child: Text(NbStrings.menuTour(l10n)),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

/// Secretary banner (web `registry-read-only-notice`).
class _ViewOnlyBanner extends StatelessWidget {
  const _ViewOnlyBanner({super.key});

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    return QSoftCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(
            NbStrings.viewOnlyTitle(l10n),
            style: theme.textTheme.titleSmall?.copyWith(
              color: AppPalette.navy,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: AppSpacing.xxs),
          Text(
            NbStrings.viewOnlyBody(l10n),
            style: theme.textTheme.bodyMedium?.copyWith(
              color: AppSemanticColors.textSecondary,
            ),
          ),
        ],
      ),
    );
  }
}

enum _NoticeTone { warning, error }

/// A tinted callout with an icon and text, never colour alone.
class _Notice extends StatelessWidget {
  const _Notice({
    super.key,
    required this.tone,
    required this.icon,
    this.text,
    this.richText,
    this.action,
  });

  final _NoticeTone tone;
  final IconData icon;
  final String? text;
  final List<TextSpan>? richText;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final bool warn = tone == _NoticeTone.warning;
    final Color bg = warn
        ? AppSemanticColors.warningContainer
        : AppSemanticColors.errorContainer;
    final Color fg = warn ? const Color(0xFF7A3A06) : AppSemanticColors.error;
    final TextStyle? style = theme.textTheme.bodyMedium?.copyWith(color: fg);
    return Container(
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(AppRadius.card),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Icon(
                icon,
                color: warn
                    ? AppSemanticColors.warning
                    : AppSemanticColors.error,
              ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: richText != null
                    ? Text.rich(TextSpan(style: style, children: richText))
                    : Text(text ?? '', style: style),
              ),
            ],
          ),
          if (action != null) ...<Widget>[
            const SizedBox(height: AppSpacing.sm),
            action!,
          ],
        ],
      ),
    );
  }
}

/// ‹ December 2026 › (web `monthly-book-navigator.tsx`).
class _MonthNavigator extends StatelessWidget {
  const _MonthNavigator({
    required this.bookKey,
    required this.activeKey,
    required this.entryCount,
    required this.onSelect,
  });

  final String? bookKey;
  final String activeKey;
  final int entryCount;
  final ValueChanged<String?> onSelect;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final String? key = bookKey;
    final String title = key == null
        ? NbStrings.allBooksLine(l10n)
        : bookMonthLabel(key, l10n);
    final String sub = key == null
        ? '$entryCount ${entryCount == 1 ? l10n.enpNbEntryWord : l10n.enpNbEntriesWord}'
        : (key == activeKey
              ? NbStrings.monthlyBookOpen(l10n)
              : NbStrings.monthlyBookClosed(l10n));
    final bool canNext = key != null && key.compareTo(activeKey) < 0;
    return QSoftCard(
      key: const Key('nb-month-nav'),
      padding: const EdgeInsets.symmetric(
        vertical: AppSpacing.xs,
        horizontal: AppSpacing.xs,
      ),
      child: Row(
        children: <Widget>[
          IconButton(
            key: const Key('nb-prev-month'),
            tooltip: NbStrings.prevMonth(l10n),
            constraints: const BoxConstraints(
              minWidth: AppSizing.minTouchTarget,
              minHeight: AppSizing.minTouchTarget,
            ),
            icon: const Icon(Icons.chevron_left, color: AppPalette.royalBlue),
            onPressed: () => onSelect(
              key == null ? shiftBookKey(activeKey, -1) : shiftBookKey(key, -1),
            ),
          ),
          Expanded(
            child: Semantics(
              liveRegion: true,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  Text(
                    title,
                    textAlign: TextAlign.center,
                    style: theme.textTheme.titleMedium?.copyWith(
                      color: AppPalette.navy,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  Text(
                    sub,
                    textAlign: TextAlign.center,
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: AppSemanticColors.textSecondary,
                    ),
                  ),
                ],
              ),
            ),
          ),
          IconButton(
            key: const Key('nb-next-month'),
            tooltip: NbStrings.nextMonth(l10n),
            constraints: const BoxConstraints(
              minWidth: AppSizing.minTouchTarget,
              minHeight: AppSizing.minTouchTarget,
            ),
            icon: Icon(
              Icons.chevron_right,
              color: canNext
                  ? AppPalette.royalBlue
                  : AppSemanticColors.disabledForeground,
            ),
            onPressed: key == null
                ? () => onSelect(activeKey)
                : (canNext ? () => onSelect(shiftBookKey(key, 1)) : null),
          ),
        ],
      ),
    );
  }
}

class _DayHeading extends StatelessWidget {
  const _DayHeading({required this.day, required this.count});

  final String day;
  final int count;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return Padding(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.xs,
        AppSpacing.xs,
        0,
        AppSpacing.xs,
      ),
      child: Semantics(
        header: true,
        child: Text(
          '${dayHeading(day, l10n)} · $count ${count == 1 ? l10n.enpNbActWord : l10n.enpNbActsWord}',
          style: Theme.of(context).textTheme.labelMedium?.copyWith(
            color: AppSemanticColors.textSecondary,
            fontWeight: FontWeight.w700,
            letterSpacing: 0.6,
          ),
        ),
      ),
    );
  }
}

class _EntryRow extends StatelessWidget {
  const _EntryRow({required this.act, required this.onTap});

  final EnbAct act;
  final QAction onTap;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final ({String label, QStatusTone tone, IconData? icon}) pill = syncPill(
      l10n,
      act,
    );
    final String principal = act.firstPrincipal?.name ?? '';
    final String detail = <String>[
      scActLabel(act.actType, l10n),
      if (principal.isNotEmpty) l10n.enpNbPrincipalPrefix(principal),
    ].join(' · ');
    final String where = act.bookLine(
      doc: NbStrings.doc(l10n),
      page: NbStrings.page(l10n),
      book: NbStrings.book(l10n),
    );
    return QEntityRow(
      key: Key('nb-row-${act.id}'),
      title: act.title,
      titleMaxLines: 2,
      detail: detail,
      statusLabel: pill.label,
      statusTone: pill.tone,
      statusIcon: pill.icon,
      stamp: where,
      semanticLabel:
          '${NbStrings.entry(l10n).toLowerCase()} ${act.docNo}, ${act.title}, '
          '$detail, ${pill.label}, $where',
      onTap: onTap,
      pills: <Widget>[
        if (act.isPreSigned)
          QStatusBadge(
            label: NbStrings.pillPreSigned(l10n),
            tone: QStatusTone.inProgress,
          ),
        if (act.isIncomplete && !act.isCancelled)
          QStatusBadge(
            label: NbStrings.pillIncomplete(l10n),
            tone: QStatusTone.neutral,
          ),
        if (act.isCancelled)
          QStatusBadge(
            label: NbStrings.pillCancelled(l10n),
            tone: QStatusTone.error,
          ),
        if (act.hasPendingVoidRequest)
          QStatusBadge(
            label: NbStrings.pillVoidRequest(l10n),
            tone: QStatusTone.error,
          ),
      ],
      leading: Container(
        width: 56,
        height: 56,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: theme.colorScheme.surfaceContainerLowest,
          borderRadius: BorderRadius.circular(AppRadius.control),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Text(
              act.docNo.padLeft(4, '0'),
              style: theme.textTheme.titleSmall?.copyWith(
                color: AppPalette.navy,
                fontWeight: FontWeight.w700,
                fontFeatures: const <FontFeature>[FontFeature.tabularFigures()],
              ),
            ),
            Text(
              NbStrings.entry(l10n),
              style: theme.textTheme.labelSmall?.copyWith(
                color: AppSemanticColors.textSecondary,
                fontSize: 9,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
