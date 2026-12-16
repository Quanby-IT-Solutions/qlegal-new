import 'dart:async';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:path_provider/path_provider.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_pdf_viewer_screen.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/daily/available_documents_data.dart';
import 'package:mobile/features/enp/presentation/daily/daily_strings.dart';
import 'package:mobile/features/enp/presentation/deck_turn_countdown.dart';
import 'package:mobile/features/home/presentation/widgets/client_filter_sheet.dart';
import 'package:mobile/features/home/presentation/widgets/client_search_filter_bar.dart';
import 'package:mobile/features/enp/presentation/enp_quote_sheet.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart'
    show qChatProvider;
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart'
    show currentProfileProvider;
import 'package:mobile/shared/widgets/widgets.dart';

/// The Documents tab: available uploads only (spec §2.8 / §4.3, mockups 04 / 15).
///
/// Reads `GET /document-review-requests`. Approve / Review / QChat call the same
/// endpoints as Reviews (`claim`, `/files/{id}`, `/tokens/review-request-estimate`).
/// Requests and notarized docs stay in More → My documents.
class EnpAvailableDocumentsScreen extends ConsumerWidget {
  const EnpAvailableDocumentsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AsyncValue<UserProfile?> profile = ref.watch(currentProfileProvider);
    final UserProfile? held = profile.value;
    if (held == null) {
      return Scaffold(
        body: SafeArea(
          child: Center(
            child: profile.isLoading
                ? const CircularProgressIndicator()
                : TextButton(
                    onPressed: () => ref.invalidate(currentProfileProvider),
                    child: Text(context.l10n.shellRetryAction),
                  ),
          ),
        ),
      );
    }
    return AvailableDocumentsPage(profile: held);
  }
}

/// The page itself, for a known [profile].
class AvailableDocumentsPage extends ConsumerStatefulWidget {
  const AvailableDocumentsPage({super.key, required this.profile});

  final UserProfile profile;

  @override
  ConsumerState<AvailableDocumentsPage> createState() => _PageState();
}

class _PageState extends ConsumerState<AvailableDocumentsPage> {
  AppL10n get l10n => context.l10n;

  static const int _chunk = 10;

  final TextEditingController _search = TextEditingController();
  String _query = '';
  UploadPeriod _period = UploadPeriod.all;
  String _type = '';
  int _shown = _chunk;
  final Set<String> _busy = {};
  Timer? _poll;

  EnpAppointmentsClient get _api => ref.read(enpAppointmentsClientProvider);

  static const ButtonStyle _cardActionStyle = ButtonStyle(
    minimumSize: WidgetStatePropertyAll<Size>(Size(0, 52)),
    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
  );

  @override
  void initState() {
    super.initState();
    // The web polls every 3 s while a quote window is live and every 20 s otherwise.
    _poll = Timer.periodic(const Duration(seconds: 20), (_) {
      if (mounted && (ModalRoute.of(context)?.isCurrent ?? true)) {
        ref.invalidate(enpAvailableDocumentsProvider);
      }
    });
  }

  @override
  void dispose() {
    _poll?.cancel();
    _search.dispose();
    super.dispose();
  }

  void _say(String Function(AppL10n l10n) message) {
    if (mounted) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(message(context.l10n))));
    }
  }

  Future<void> _act(String key, Future<void> Function() action) async {
    if (_busy.contains(key)) return;
    setState(() => _busy.add(key));
    try {
      await action();
    } catch (e) {
      _say((_) => enpError(e));
    } finally {
      if (mounted) setState(() => _busy.remove(key));
    }
  }

  Future<void> _reload() async {
    ref.invalidate(enpAvailableDocumentsProvider);
    ref.invalidate(enpQreditBalanceProvider);
    try {
      await ref.read(enpAvailableDocumentsProvider.future);
    } catch (_) {}
  }

  bool _blocked(EnpRecord r) => enpCommissionBlocks(widget.profile, r);

  Future<void> _quote(EnpRecord row) async {
    if (!mounted) return;
    await Navigator.of(context).push<bool>(
      QPage.imperative<bool>(
        builder: (_) => EnpQuoteSheet(
          record: row,
          loadDocumentTypes: () => _api.quoteDocumentTypes(row),
          loadSavedExternalPayment: _api.savedExternalPayment,
          loadBillingCompanies: _api.billingCompanies,
          onSend: (body) async {
            await _api.reviewAction(row.id, 'send-quote', body);
          },
        ),
      ),
    );
    if (mounted) await _reload();
  }

  /// Approve = claim, behind the same Qredit gate the Reviews rows use.
  Future<void> _claim(EnpRecord row) => _act(row.id, () async {
    final fresh = await _api.review(row.id);
    if (!fresh.canClaim || _blocked(fresh)) {
      await _reload();
      _say((l10n) => l10n.enpApptsThisUploadIsNo);
      return;
    }
    final estimate = await _api.estimate(row.id);
    if ((estimate['totalTokens'] as num) >
            (estimate['availableTokens'] as num) ||
        (estimate['tokenDebt'] as num) > 0) {
      _say((l10n) => l10n.enpApptsYouNeedMoreQredits);
      return;
    }
    try {
      final claimed = await _api.claim(row.id);
      if (!mounted) return;
      await _reload();
      if (mounted) {
        _say((l10n) => l10n.enpApptsUploadApprovedSendYour);
        await _quote(claimed);
      }
    } on DioException catch (e) {
      await _reload();
      if (e.response?.statusCode == 409) {
        _say((l10n) => l10n.enpIncomingTakenTitle);
        return;
      }
      rethrow;
    }
  });

  Future<void> _message(EnpRecord row) => _act(row.id, () async {
    final conversation = await ref
        .read(qChatProvider)
        .open(row.text('clientId'));
    if (mounted) {
      await context.push(
        '${AppRoutes.messages}?conversation=${Uri.encodeComponent(conversation.id)}',
      );
    }
  });

  /// Opens one file for review (an image or a PDF), as the Reviews rows do.
  Future<void> _review(Map<String, dynamic> file) =>
      _act('file:${file['fileObjectId']}', () async {
        final bytes = await _api.file(file['fileObjectId'] as String);
        if (!mounted) return;
        final name =
            (file['displayName'] ?? file['documentName']) as String? ??
            'document.pdf';
        if ((file['mimeType'] as String? ?? '').startsWith('image/')) {
          await Navigator.of(context).push<void>(
            QPage.imperative<void>(
              builder: (ctx) => Scaffold(
                appBar: AppBar(title: Text(name)),
                body: Center(
                  child: InteractiveViewer(
                    child: Image.memory(
                      bytes,
                      semanticLabel: ctx.l10n.enpApptsDocumentImageLabel(name),
                    ),
                  ),
                ),
              ),
            ),
          );
          return;
        }
        final directory = await (await getTemporaryDirectory()).createTemp(
          'enp-review-',
        );
        try {
          final local = File('${directory.path}/document.pdf');
          await local.writeAsBytes(bytes, flush: true);
          if (!mounted) return;
          await Navigator.of(context).push<void>(
            QPage.imperative<void>(
              builder: (ctx) => Scaffold(
                body: NotarizedPdfViewerScreen(
                  path: local.path,
                  title: name,
                  onBack: () => Navigator.pop(ctx),
                ),
              ),
            ),
          );
        } finally {
          await directory.delete(recursive: true);
        }
      });

  List<Map<String, dynamic>> _filesOf(EnpRecord r) => [
    for (final f in r.objects('files'))
      if ('${f['fileObjectId'] ?? ''}'.isNotEmpty) f,
  ];

  String _periodLabel(UploadPeriod p) => switch (p) {
    UploadPeriod.all => DailyStrings.allDates(l10n),
    UploadPeriod.today => DailyStrings.today(l10n),
    UploadPeriod.yesterday => DailyStrings.yesterday(l10n),
    UploadPeriod.week => DailyStrings.pastWeek(l10n),
  };

  int get _activeFilters =>
      (_period != UploadPeriod.all ? 1 : 0) + (_type.isNotEmpty ? 1 : 0);

  Future<void> _showFilters(List<String> types) async {
    final ClientFilterSelection initial = <String, Set<Object>>{
      if (_period != UploadPeriod.all) 'period': <Object>{_period},
      if (_type.isNotEmpty) 'type': <Object>{_type},
    };
    final ClientFilterSelection? applied = await showClientFilterSheet(
      context,
      key: const Key('enp-available-filter-sheet'),
      initial: initial,
      sections: <ClientFilterSection>[
        ClientFilterSection(
          id: 'period',
          title: DailyStrings.dateSection(l10n),
          exclusive: true,
          options: <ClientFilterOption>[
            for (final UploadPeriod p in UploadPeriod.values)
              if (p != UploadPeriod.all)
                ClientFilterOption(
                  key: Key('enp-available-filter-period-${p.name}'),
                  value: p,
                  label: _periodLabel(p),
                ),
          ],
        ),
        ClientFilterSection(
          id: 'type',
          title: DailyStrings.documentType(l10n),
          exclusive: true,
          options: <ClientFilterOption>[
            for (final String t in types)
              ClientFilterOption(
                key: Key('enp-available-filter-type-$t'),
                value: t,
                label: t,
              ),
          ],
        ),
      ],
    );
    if (!mounted || applied == null) return;
    final Set<Object>? periodPicked = applied['period'];
    final Set<Object>? typePicked = applied['type'];
    setState(() {
      _period = periodPicked == null || periodPicked.isEmpty
          ? UploadPeriod.all
          : periodPicked.first as UploadPeriod;
      _type = typePicked == null || typePicked.isEmpty
          ? ''
          : typePicked.first as String;
      _shown = _chunk;
    });
  }

  void _guide() => showModalBottomSheet<void>(
    context: context,
    useRootNavigator: true,
    useSafeArea: true,
    builder: (ctx) => Padding(
      padding: const EdgeInsets.all(AppSpacing.xl),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            ctx.l10n.enpApptsGuideTitle,
            style: Theme.of(ctx).textTheme.titleLarge,
          ),
          const SizedBox(height: AppSpacing.md),
          Text(ctx.l10n.enpApptsGuideBody),
          const SizedBox(height: AppSpacing.md),
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: Text(ctx.l10n.enpApptsClose),
          ),
        ],
      ),
    ),
  );

  bool _matches(EnpRecord r) {
    if (_period != UploadPeriod.all &&
        filterReviews([r], period: _period).isEmpty) {
      return false;
    }
    if (_type.isNotEmpty && availableDocumentType(r) != _type) return false;
    if (_query.isEmpty) return true;
    final hay = [
      r.id,
      r.clientName,
      r.title,
      for (final f in r.objects('files'))
        '${f['displayName'] ?? f['documentName'] ?? ''} ${f['documentType'] ?? ''}',
    ].join(' ').toLowerCase();
    return hay.contains(_query);
  }

  /// White Qredit callout (mockup 04) — warning tone when short.
  Widget _banner(List<EnpRecord> rows) {
    final balance = ref.watch(enpQreditBalanceProvider).value;
    final available = balance?['availableTokens'] as num?;
    final estimate = rows.isEmpty
        ? null
        : ref.watch(enpAvailableEstimateProvider(rows.first.id)).value;
    final total = estimate?['totalTokens'] as num?;
    final short = available != null && total != null && total > available;
    final theme = Theme.of(context);
    final String balanceLabel = available == null
        ? '—'
        : NumberFormat.decimalPattern().format(available);
    final String line = total == null
        ? l10n.enpDocsTabQreditBalanceOnly(balanceLabel)
        : l10n.enpDocsTabQreditLine(
            balanceLabel,
            NumberFormat.decimalPattern().format(total),
          );
    return Material(
      key: const Key('enp-available-qredit-banner'),
      color: short
          ? AppSemanticColors.warningContainer
          : theme.colorScheme.surface,
      shape: RoundedRectangleBorder(
        borderRadius: AppRadius.controlAll,
        side: BorderSide(
          color: short
              ? AppSemanticColors.warning.withValues(alpha: 0.35)
              : theme.colorScheme.outlineVariant,
        ),
      ),
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.sm),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(
                  short ? Icons.warning_amber_rounded : Icons.toll_outlined,
                  size: AppSizing.iconSm,
                  color: short ? AppSemanticColors.warning : AppPalette.royalBlue,
                ),
                const SizedBox(width: AppSpacing.xs),
                Expanded(
                  child: Text(
                    line,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: AppPalette.navy,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ],
            ),
            if (short) ...[
              const SizedBox(height: AppSpacing.xxs),
              Text(
                DailyStrings.balanceShort(l10n),
                style: theme.textTheme.bodySmall,
              ),
              TextButton(
                onPressed: () => context.push(AppRoutes.enpQredits),
                child: Text(DailyStrings.increaseQredits(l10n)),
              ),
            ],
          ],
        ),
      ),
    );
  }

  /// Why Approve is disabled, said under the card (spec §4.3).
  String? _disabledReason(EnpRecord r) {
    if (r.flag('alreadyApprovedByViewer')) {
      return DailyStrings.alreadyApproved(l10n);
    }
    if (r.flag('viewerBusyWithExclusiveUpload')) {
      return DailyStrings.finishActive(l10n);
    }
    if (_blocked(r)) return DailyStrings.commissionBlocked(l10n);
    return null;
  }

  String _when(DateTime d) {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final day = DateTime(d.year, d.month, d.day);
    return day == today
        ? DateFormat('h:mm a').format(d)
        : day == today.subtract(const Duration(days: 1))
        ? DailyStrings.yesterday(l10n)
        : DateFormat('MMM d').format(d);
  }

  String _modeLabel(EnpRecord r) => switch (r.text('sessionMode')) {
    'in_person' => l10n.enpDocsTabModeInPerson,
    _ => l10n.enpDocsTabModeVideo,
  };

  /// One grey card per upload (spec §1.5 / mockup 04) — not a grouped row.
  Widget _card(EnpRecord r) {
    final theme = Theme.of(context);
    final busy = _busy.contains(r.id);
    final files = _filesOf(r);
    final reason = _disabledReason(r);
    final DateTime? poolUntil = r.poolOpenUntil;
    final bool showPool = poolUntil != null && r.poolOpenVisible();
    final pages = availableDocumentPages(r);
    final type = availableDocumentType(r);
    final created = r.date('createdAt');
    final canApprove = !busy && r.canClaim && !_blocked(r);
    final String meta = [
      if (type.isNotEmpty) type,
      if (pages > 0) DailyStrings.pages(l10n, pages),
      'REN',
      _modeLabel(r),
    ].join(' · ');
    final String who = [
      if (r.clientShortName.isNotEmpty) r.clientShortName,
      if (created != null) l10n.enpDocsTabUploaded(_when(created)),
    ].join(' · ');
    return Padding(
      key: Key('enp-available-${r.id}'),
      padding: const EdgeInsets.only(bottom: AppSpacing.sm),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          QSoftCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(
                      width: 40,
                      height: 40,
                      decoration: BoxDecoration(
                        color: theme.colorScheme.surface,
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: const Icon(
                        Icons.description_outlined,
                        color: AppPalette.royalBlue,
                      ),
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            availableDocumentName(r),
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: theme.textTheme.titleSmall?.copyWith(
                              color: AppPalette.navy,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          if (meta.isNotEmpty)
                            Text(meta, style: theme.textTheme.bodySmall),
                          if (who.isNotEmpty)
                            Text(who, style: theme.textTheme.bodySmall),
                        ],
                      ),
                    ),
                    PopupMenuButton<String>(
                      key: Key('enp-available-more-${r.id}'),
                      tooltip: DailyStrings.moreActions(l10n),
                      onSelected: (v) {
                        if (v == 'qchat') {
                          unawaited(_message(r));
                        } else {
                          final f = files.firstWhere(
                            (f) => f['fileObjectId'] == v.substring(5),
                          );
                          unawaited(_review(f));
                        }
                      },
                      itemBuilder: (_) => [
                        if (r.text('clientId').isNotEmpty)
                          PopupMenuItem<String>(
                            value: 'qchat',
                            height: AppSizing.minTouchTarget,
                            child: Text(DailyStrings.messageClient(l10n)),
                          ),
                        if (files.length > 1)
                          for (final f in files)
                            PopupMenuItem<String>(
                              value: 'file:${f['fileObjectId']}',
                              height: AppSizing.minTouchTarget,
                              child: Text(
                                DailyStrings.reviewFile(
                                  l10n,
                                  '${f['displayName'] ?? f['documentName'] ?? ''}',
                                ),
                              ),
                            ),
                      ],
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.xs),
                Wrap(
                  spacing: 6,
                  runSpacing: 4,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    if (r.flag('alreadyApprovedByViewer'))
                      QStatusBadge(
                        label: DailyStrings.approvedOnce(l10n),
                        tone: QStatusTone.neutral,
                        wordSafe: true,
                      ),
                    QStatusBadge(
                      label: DailyStrings.openForQuotes(l10n),
                      tone: QStatusTone.inProgress,
                      wordSafe: true,
                    ),
                    if (showPool)
                      DeckTurnCountdown(
                        key: Key('enp-pool-open-${r.id}'),
                        expiresAt: poolUntil,
                        onExpired: _reload,
                      ),
                  ],
                ),
                const SizedBox(height: AppSpacing.sm),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton(
                        style: _cardActionStyle,
                        onPressed: busy || files.isEmpty
                            ? null
                            : () => _review(files.first),
                        child: Text(DailyStrings.review(l10n)),
                      ),
                    ),
                    const SizedBox(width: AppSpacing.xs),
                    Expanded(
                      child: FilledButton(
                        style: _cardActionStyle,
                        onPressed: canApprove ? () => _claim(r) : null,
                        child: Text(
                          busy
                              ? DailyStrings.approving(l10n)
                              : DailyStrings.approve(l10n),
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          if (reason != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.sm,
                AppSpacing.xs,
                AppSpacing.sm,
                0,
              ),
              child: Text(reason, style: theme.textTheme.bodySmall),
            ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final theme = Theme.of(context);
    final docs = ref.watch(enpAvailableDocumentsProvider);
    final rows = docs.value == null
        ? <EnpRecord>[]
        : availableDocumentRows(docs.value!, widget.profile);
    final visible = rows.where(_matches).toList();
    final types = <String>{
      for (final r in rows)
        if (availableDocumentType(r).isNotEmpty) availableDocumentType(r),
    }.toList()..sort();
    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: !widget.profile.isEnp
            ? Center(child: Text(context.l10n.enpApptsNotEnp))
            : RefreshIndicator(
                onRefresh: _reload,
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: AppLayout.behindBottomBar(
                    context,
                    EdgeInsets.fromLTRB(
                      AppLayout.compactPageGutter,
                      AppLayout.pagePadding.top,
                      AppLayout.compactPageGutter,
                      AppSpacing.xxl,
                    ),
                  ),
                  children: [
                    QPageHeader.tab(
                      title: l10n.enpDocsTabTitle,
                      actions: <Widget>[
                        QHeaderIconButton(
                          icon: Icons.help_outline,
                          tooltip: DailyStrings.guide(l10n),
                          onPressed: _guide,
                        ),
                      ],
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    Text(
                      l10n.enpDocsTabSubtitle,
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: AppSemanticColors.textSecondary,
                      ),
                    ),
                    if (widget.profile.commissionBlocked)
                      Padding(
                        padding: const EdgeInsets.only(top: AppSpacing.sm),
                        child: Text(
                          widget.profile.commissionBlockReason ??
                              context.l10n.enpApptsYourCommissionIsNot,
                          style: TextStyle(color: theme.colorScheme.error),
                        ),
                      ),
                    const SizedBox(height: AppSpacing.md),
                    ClientSearchFilterBar(
                      hint: DailyStrings.availableSearchHint(l10n),
                      controller: _search,
                      onChanged: (v) => setState(() {
                        _query = v.trim().toLowerCase();
                        _shown = _chunk;
                      }),
                      onFilter: () => _showFilters(types),
                      activeFilters: _activeFilters,
                      filterKey: const Key('enp-available-filter-button'),
                      searchKey: const Key('q-search-field'),
                      filterTrailing: true,
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    Wrap(
                      spacing: AppSpacing.xs,
                      runSpacing: AppSpacing.xs,
                      children: [
                        for (final p in const [
                          UploadPeriod.all,
                          UploadPeriod.today,
                          UploadPeriod.week,
                        ])
                          ChoiceChip(
                            key: Key('enp-available-chip-${p.name}'),
                            label: Text(_periodLabel(p)),
                            selected: _period == p,
                            onSelected: (_) => setState(() {
                              _period = p;
                              _shown = _chunk;
                            }),
                          ),
                      ],
                    ),
                    const SizedBox(height: AppSpacing.md),
                    if (docs.value != null || !docs.isLoading) _banner(rows),
                    if (docs.value != null || !docs.isLoading)
                      const SizedBox(height: AppSpacing.md),
                    if (docs.value == null && docs.isLoading)
                      const QPageListSkeleton(
                        showStatStrip: false,
                        groups: 2,
                        rowsPerGroup: 2,
                      )
                    else if (docs.hasError && docs.value == null)
                      QPageErrorState(
                        message: enpError(docs.error!),
                        onRetry: _reload,
                      )
                    else if (rows.isEmpty)
                      QPageEmptyState(
                        key: const Key('enp-available-empty'),
                        icon: Icons.folder_open_outlined,
                        title: DailyStrings.noAvailable(l10n),
                        hint: l10n.enpDocsTabEmptyHint,
                        actionLabel: DailyStrings.refresh(l10n),
                        actionIcon: Icons.refresh,
                        onAction: _reload,
                      )
                    else if (visible.isEmpty)
                      QPageEmptyState(
                        icon: Icons.search_off_outlined,
                        title: DailyStrings.noMatch(l10n),
                        hint: DailyStrings.clearFilters(l10n),
                        actionLabel: DailyStrings.clearFilters(l10n),
                        onAction: () {
                          _search.clear();
                          setState(() {
                            _query = '';
                            _period = UploadPeriod.all;
                            _type = '';
                          });
                        },
                      )
                    else ...[
                      // Cards (not QEntityRow): each upload has Review + Approve.
                      for (final r in visible.take(_shown)) _card(r),
                      if (visible.length > _shown)
                        Center(
                          child: TextButton(
                            key: const Key('enp-available-load-more'),
                            onPressed: () => setState(() => _shown += _chunk),
                            child: Text(DailyStrings.loadMore(l10n)),
                          ),
                        ),
                    ],
                  ],
                ),
              ),
      ),
    );
  }
}
