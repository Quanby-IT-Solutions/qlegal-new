import 'dart:async';

import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/core/shell/shell_provider.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/presentation/templates/template_detail_screen.dart';
import 'package:mobile/features/enp/presentation/templates/template_draft_store.dart';
import 'package:mobile/features/enp/presentation/templates/template_model.dart';
import 'package:mobile/features/enp/presentation/templates/template_specs.dart';
import 'package:mobile/features/enp/presentation/templates/templates_catalog.dart';
import 'package:mobile/features/enp/presentation/templates/templates_dialogs.dart';
import 'package:mobile/features/enp/presentation/templates/templates_library.dart';
import 'package:mobile/features/enp/presentation/templates/templates_strings.dart';
import 'package:mobile/shared/widgets/widgets.dart';

enum TemplatesTab { templates, mine, saved }

enum TemplatesSort { defaultOrder, name }

/// Legal document templates (spec §4.6 A, mockup 07): segmented Templates / My templates /
/// Saved, search + filter, grouped by notarial act, a Continue card for a local draft.
class EnpTemplatesScreen extends ConsumerStatefulWidget {
  const EnpTemplatesScreen({super.key});

  @override
  ConsumerState<EnpTemplatesScreen> createState() => _EnpTemplatesScreenState();
}

class _EnpTemplatesScreenState extends ConsumerState<EnpTemplatesScreen> {
  AppL10n get l10n => context.l10n;

  TemplatesTab _tab = TemplatesTab.templates;
  String _query = '';
  NotarialAct? _act;
  TemplatesSort _sort = TemplatesSort.defaultOrder;
  final Set<NotarialAct> _expanded = <NotarialAct>{};
  final TextEditingController _search = TextEditingController();

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  bool get _hasFilters => _act != null || _sort != TemplatesSort.defaultOrder;
  bool get _searching => _query.trim().isNotEmpty;

  List<TemplateInfo> get _filtered {
    final AppL10n l10n = this.l10n;
    final List<TemplateInfo> catalog = legalTemplates(l10n);
    final String q = _query.trim().toLowerCase();
    final List<TemplateInfo> out = <TemplateInfo>[
      for (final TemplateInfo t in catalog)
        if ((_act == null || t.act == _act) &&
            (q.isEmpty ||
                t.title.toLowerCase().contains(q) ||
                t.description.toLowerCase().contains(q)))
          t,
    ];
    if (_sort == TemplatesSort.name) {
      out.sort(
        (TemplateInfo a, TemplateInfo b) =>
            a.title.toLowerCase().compareTo(b.title.toLowerCase()),
      );
    }
    return out;
  }

  Future<void> _openDetail(TemplateInfo info) =>
      Navigator.of(context).push<void>(
        QPage.imperative<void>(
          builder: (BuildContext c) => TemplateDetailScreen(info: info),
        ),
      );

  Future<void> _openFilter() async {
    final ValueNotifier<(NotarialAct?, TemplatesSort)> draft =
        ValueNotifier<(NotarialAct?, TemplatesSort)>((_act, _sort));
    try {
      await showQFilterSheet(
        context: context,
        title: TemplatesStrings.filterTitle(l10n),
        onReset: () => draft.value = (null, TemplatesSort.defaultOrder),
        onApply: () => setState(() {
          _act = draft.value.$1;
          _sort = draft.value.$2;
        }),
        builder: (BuildContext c) =>
            ValueListenableBuilder<(NotarialAct?, TemplatesSort)>(
              valueListenable: draft,
              builder:
                  (
                    BuildContext c,
                    (NotarialAct?, TemplatesSort) v,
                    Widget? _,
                  ) => Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(
                        TemplatesStrings.filterAct(l10n),
                        style: Theme.of(c).textTheme.titleSmall?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.xs),
                      Wrap(
                        spacing: AppSpacing.xs,
                        runSpacing: AppSpacing.xs,
                        children: <Widget>[
                          ChoiceChip(
                            key: const Key('tpl-act-all'),
                            label: Text(TemplatesStrings.actAll(l10n)),
                            selected: v.$1 == null,
                            onSelected: (_) =>
                                draft.value = (null, draft.value.$2),
                          ),
                          for (final NotarialAct a in NotarialAct.values)
                            ChoiceChip(
                              key: Key('tpl-act-${a.name}'),
                              label: Text(notarialActLabel(l10n, a)),
                              selected: v.$1 == a,
                              onSelected: (_) =>
                                  draft.value = (a, draft.value.$2),
                            ),
                        ],
                      ),
                      const SizedBox(height: AppSpacing.md),
                      Text(
                        TemplatesStrings.filterSort(l10n),
                        style: Theme.of(c).textTheme.titleSmall?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.xs),
                      Wrap(
                        spacing: AppSpacing.xs,
                        children: <Widget>[
                          ChoiceChip(
                            key: const Key('tpl-sort-default'),
                            label: Text(TemplatesStrings.sortDefault(l10n)),
                            selected: v.$2 == TemplatesSort.defaultOrder,
                            onSelected: (_) => draft.value = (
                              v.$1,
                              TemplatesSort.defaultOrder,
                            ),
                          ),
                          ChoiceChip(
                            key: const Key('tpl-sort-name'),
                            label: Text(TemplatesStrings.sortName(l10n)),
                            selected: v.$2 == TemplatesSort.name,
                            onSelected: (_) => draft.value = (
                              draft.value.$1,
                              TemplatesSort.name,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
            ),
      );
    } finally {
      draft.dispose();
    }
  }

  void _clearFilters() => setState(() {
    _act = null;
    _sort = TemplatesSort.defaultOrder;
    _query = '';
    _search.clear();
  });

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final bool offline = ref.watch(requiresConnectionProvider);
    return Scaffold(
      backgroundColor: theme.colorScheme.surface,
      body: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.xs,
                AppSpacing.xs,
                AppSpacing.md,
                0,
              ),
              child: Row(
                children: <Widget>[
                  IconButton(
                    key: const Key('tpl-back'),
                    tooltip: MaterialLocalizations.of(
                      context,
                    ).backButtonTooltip,
                    icon: const Icon(Icons.arrow_back),
                    onPressed: () => context.canPop()
                        ? context.pop()
                        : context.go(AppRoutes.others),
                  ),
                  Expanded(
                    child: Semantics(
                      header: true,
                      child: Text(
                        TemplatesStrings.title(l10n),
                        style: theme.textTheme.headlineSmall?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),
                  TemplatesRoundButton(
                    key: const Key('tpl-upload'),
                    icon: Icons.upload_file_outlined,
                    tooltip: offline
                        ? '${TemplatesStrings.uploadAction(l10n)}: offline'
                        : TemplatesStrings.uploadAction(l10n),
                    onPressed: offline
                        ? null
                        : () =>
                              unawaited(showUploadTemplateSheet(context, ref)),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.md,
                AppSpacing.sm,
                AppSpacing.md,
                AppSpacing.sm,
              ),
              child: _Segments(
                tab: _tab,
                onChanged: (TemplatesTab t) => setState(() => _tab = t),
              ),
            ),
            if (offline)
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.md,
                  0,
                  AppSpacing.md,
                  AppSpacing.xs,
                ),
                child: Text(
                  l10n.enpTplOfflineBanner,
                  key: const Key('tpl-offline'),
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: AppSemanticColors.warning,
                  ),
                ),
              ),
            Expanded(
              child: switch (_tab) {
                TemplatesTab.templates => _catalog(context, theme),
                TemplatesTab.mine => MyTemplatesTab(offline: offline),
                TemplatesTab.saved => const SavedDocumentsTab(),
              },
            ),
          ],
        ),
      ),
    );
  }

  Widget _catalog(BuildContext context, ThemeData theme) {
    final List<TemplateInfo> shown = _filtered;
    final Map<String, TemplateDraft> drafts =
        ref.watch(templateDraftsProvider).value ?? <String, TemplateDraft>{};
    final MapEntry<String, TemplateDraft>? latest = drafts.entries.isEmpty
        ? null
        : (drafts.entries.toList()..sort(
                (
                  MapEntry<String, TemplateDraft> a,
                  MapEntry<String, TemplateDraft> b,
                ) => b.value.updatedAt.compareTo(a.value.updatedAt),
              ))
              .first;
    final List<TemplateInfo> catalog = legalTemplates(l10n);
    final List<String> chips = <String>[
      if (_act != null) notarialActLabel(l10n, _act!),
      if (_sort == TemplatesSort.name) TemplatesStrings.sortName(l10n),
    ];
    return ListView(
      key: const Key('tpl-catalog'),
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.md,
        0,
        AppSpacing.md,
        AppSpacing.xl,
      ),
      children: <Widget>[
        QSearchFilterBar(
          hint: TemplatesStrings.searchHint(l10n),
          controller: _search,
          onChanged: (String v) => setState(() => _query = v),
          onFilter: _openFilter,
          activeFilters: <bool>[
            _act != null,
            _sort != TemplatesSort.defaultOrder,
          ].where((bool b) => b).length,
          filterLabel: TemplatesStrings.filterTitle(l10n),
        ),
        const SizedBox(height: AppSpacing.sm),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            children: <Widget>[
              _CountChip(
                key: const Key('tpl-chip-all'),
                label: '${TemplatesStrings.actAll(l10n)} ${catalog.length}',
                selected: _act == null,
                onTap: () => setState(() => _act = null),
              ),
              for (final NotarialAct a in NotarialAct.values.where(_hasAct))
                _CountChip(
                  key: Key('tpl-chip-${a.name}'),
                  label:
                      '${notarialActLabel(l10n, a)} ${catalog.where((TemplateInfo t) => t.act == a).length}',
                  selected: _act == a,
                  onTap: () => setState(() => _act = a),
                ),
            ],
          ),
        ),
        if (chips.isNotEmpty) ...<Widget>[
          const SizedBox(height: AppSpacing.xs),
          QFilterChips(
            labels: chips,
            onRemove: (int i) => setState(() {
              if (_act != null && i == 0) {
                _act = null;
              } else {
                _sort = TemplatesSort.defaultOrder;
              }
            }),
            onClearAll: _clearFilters,
          ),
        ],
        if (latest != null && !_searching && !_hasFilters) ...<Widget>[
          const SizedBox(height: AppSpacing.md),
          _ContinueCard(
            info: templateInfo(latest.key, l10n)!,
            draft: latest.value,
            steps: templateSpecFor(latest.key)?.steps.length ?? 1,
            onTap: () => unawaited(
              openTemplateFill(
                context,
                ref,
                templateInfo(latest.key, l10n)!,
                resume: true,
              ),
            ),
          ),
        ],
        if (shown.isEmpty) ...<Widget>[
          const SizedBox(height: AppSpacing.xl),
          Column(
            key: const Key('tpl-no-match'),
            children: <Widget>[
              Container(
                width: 56,
                height: 56,
                decoration: BoxDecoration(
                  color: theme.colorScheme.surfaceContainer,
                  borderRadius: BorderRadius.circular(16),
                ),
                child: const Icon(
                  Icons.search_off,
                  color: AppPalette.royalBlue,
                  size: 28,
                ),
              ),
              const SizedBox(height: AppSpacing.sm),
              Text(
                TemplatesStrings.noMatch(l10n),
                style: theme.textTheme.titleMedium?.copyWith(
                  color: AppPalette.navy,
                ),
              ),
              Text(TemplatesStrings.noMatchBody(l10n)),
              const SizedBox(height: AppSpacing.sm),
              OutlinedButton(
                key: const Key('tpl-clear-filters'),
                onPressed: _clearFilters,
                child: Text(TemplatesStrings.clearFilters(l10n)),
              ),
            ],
          ),
        ] else
          ..._groups(context, theme, shown, drafts),
      ],
    );
  }

  bool _hasAct(NotarialAct a) =>
      legalTemplatesEn.any((TemplateInfo t) => t.act == a);

  List<Widget> _groups(
    BuildContext context,
    ThemeData theme,
    List<TemplateInfo> shown,
    Map<String, TemplateDraft> drafts,
  ) {
    final List<Widget> out = <Widget>[];
    // Oath and Affirmation + Copy Certification sit under one combined heading in the mockup
    // only when both have rows; each is its own group here so the counts stay exact.
    for (final NotarialAct act in NotarialAct.values) {
      final List<TemplateInfo> rows = <TemplateInfo>[
        for (final TemplateInfo t in shown)
          if (t.act == act) t,
      ];
      if (rows.isEmpty) continue;
      final bool collapsed =
          rows.length > 3 &&
          !_expanded.contains(act) &&
          !_searching &&
          _act == null;
      final List<TemplateInfo> visible = collapsed ? rows.sublist(0, 3) : rows;
      out
        ..add(const SizedBox(height: AppSpacing.lg))
        ..add(
          Semantics(
            header: true,
            child: Text(
              '${notarialActLabel(l10n, act).toUpperCase()} · ${rows.length}',
              key: Key('tpl-group-${act.name}'),
              style: theme.textTheme.labelLarge?.copyWith(
                color: AppSemanticColors.textSecondary,
                fontWeight: FontWeight.w700,
                letterSpacing: 1.2,
              ),
            ),
          ),
        )
        ..add(const SizedBox(height: AppSpacing.xs))
        ..add(
          QSoftGroup(
            children: <Widget>[
              for (final TemplateInfo t in visible)
                _TemplateRow(
                  key: Key('tpl-row-${t.id}'),
                  info: t,
                  hasDraft: drafts.containsKey(t.id),
                  onTap: () => unawaited(_openDetail(t)),
                ),
              if (rows.length > 3 && _act == null && !_searching)
                InkWell(
                  key: Key('tpl-toggle-${act.name}'),
                  onTap: () => setState(
                    () =>
                        collapsed ? _expanded.add(act) : _expanded.remove(act),
                  ),
                  child: SizedBox(
                    height: AppSizing.minTouchTarget,
                    child: Center(
                      child: Text(
                        collapsed
                            ? '${TemplatesStrings.showAll(l10n)} ${rows.length}'
                            : TemplatesStrings.showLess(l10n),
                        style: theme.textTheme.titleSmall?.copyWith(
                          color: AppPalette.royalBlue,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),
                ),
            ],
          ),
        );
    }
    return out;
  }
}

class _Segments extends StatelessWidget {
  const _Segments({required this.tab, required this.onChanged});
  final TemplatesTab tab;
  final ValueChanged<TemplatesTab> onChanged;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final Map<TemplatesTab, String> labels = <TemplatesTab, String>{
      TemplatesTab.templates: TemplatesStrings.tabTemplates(l10n),
      TemplatesTab.mine: TemplatesStrings.tabMine(l10n),
      TemplatesTab.saved: TemplatesStrings.tabSaved(l10n),
    };
    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: theme.colorScheme.surfaceContainer,
        borderRadius: BorderRadius.circular(AppRadius.search),
      ),
      child: Row(
        children: <Widget>[
          for (final MapEntry<TemplatesTab, String> e in labels.entries)
            Expanded(
              child: Semantics(
                button: true,
                selected: tab == e.key,
                label: e.value,
                excludeSemantics: true,
                child: InkWell(
                  key: Key('tpl-seg-${e.key.name}'),
                  borderRadius: BorderRadius.circular(AppRadius.search - 4),
                  onTap: () => onChanged(e.key),
                  child: Container(
                    height: 44,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: tab == e.key ? Colors.white : Colors.transparent,
                      borderRadius: BorderRadius.circular(AppRadius.search - 4),
                    ),
                    child: Text(
                      e.value,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.titleSmall?.copyWith(
                        color: AppPalette.navy,
                        fontWeight: tab == e.key
                            ? FontWeight.w700
                            : FontWeight.w500,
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

class _CountChip extends StatelessWidget {
  const _CountChip({
    super.key,
    required this.label,
    required this.selected,
    required this.onTap,
  });
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final ColorScheme scheme = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.only(right: AppSpacing.xs),
      child: Semantics(
        button: true,
        selected: selected,
        label: label,
        excludeSemantics: true,
        child: InkWell(
          borderRadius: BorderRadius.circular(999),
          onTap: onTap,
          child: Container(
            constraints: const BoxConstraints(
              minHeight: AppSizing.minTouchTarget,
            ),
            alignment: Alignment.center,
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
            decoration: BoxDecoration(
              color: selected
                  ? scheme.primaryContainer
                  : scheme.surfaceContainer,
              borderRadius: BorderRadius.circular(999),
            ),
            child: Text(
              label,
              style: Theme.of(context).textTheme.titleSmall?.copyWith(
                color: selected ? scheme.primary : AppPalette.navy,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _ContinueCard extends StatelessWidget {
  const _ContinueCard({
    required this.info,
    required this.draft,
    required this.steps,
    required this.onTap,
  });
  final TemplateInfo info;
  final TemplateDraft draft;
  final int steps;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final String line = TemplatesStrings.draftSavedLine(l10n, 
      DateFormat.jm().format(draft.updatedAt),
      draft.step + 1,
      steps,
    );
    return Semantics(
      button: true,
      label: '${TemplatesStrings.continuePrefix(l10n)} ${info.title}. $line',
      excludeSemantics: true,
      child: Material(
        key: const Key('tpl-continue'),
        color: theme.colorScheme.primaryContainer,
        borderRadius: BorderRadius.circular(AppRadius.card),
        child: InkWell(
          borderRadius: BorderRadius.circular(AppRadius.card),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Row(
              children: <Widget>[
                Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: const Icon(
                    Icons.edit_note,
                    color: AppPalette.royalBlue,
                  ),
                ),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(
                        '${TemplatesStrings.continuePrefix(l10n)} ${info.title}',
                        style: theme.textTheme.titleSmall?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      Text(
                        line,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: AppSemanticColors.textSecondary,
                        ),
                      ),
                    ],
                  ),
                ),
                const Icon(Icons.chevron_right, color: AppPalette.royalBlue),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _TemplateRow extends StatelessWidget {
  const _TemplateRow({
    super.key,
    required this.info,
    required this.hasDraft,
    required this.onTap,
  });
  final TemplateInfo info;
  final bool hasDraft;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    return Semantics(
      button: true,
      label:
          '${info.title}. ${info.description}${hasDraft ? '. ${TemplatesStrings.draftPill(l10n)}' : ''}',
      excludeSemantics: true,
      child: InkWell(
        onTap: onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 72),
          child: Padding(
            padding: const EdgeInsets.symmetric(
              horizontal: AppSpacing.md,
              vertical: AppSpacing.sm,
            ),
            child: Row(
              children: <Widget>[
                Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: const Icon(
                    Icons.article_outlined,
                    color: AppPalette.royalBlue,
                  ),
                ),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(
                        info.title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: theme.textTheme.titleSmall?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      Text(
                        info.description,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: AppSemanticColors.textSecondary,
                        ),
                      ),
                      if (hasDraft) ...<Widget>[
                        const SizedBox(height: AppSpacing.xxs),
                        QStatusBadge(
                          label: TemplatesStrings.draftPill(l10n),
                          tone: QStatusTone.warning,
                        ),
                      ],
                    ],
                  ),
                ),
                const Icon(Icons.chevron_right, color: AppPalette.royalBlue),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
