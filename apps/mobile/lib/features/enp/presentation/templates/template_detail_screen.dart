import 'dart:async';

import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/presentation/templates/template_draft_store.dart';
import 'package:mobile/features/enp/presentation/templates/template_fill_screen.dart';
import 'package:mobile/features/enp/presentation/templates/template_controller.dart';
import 'package:mobile/features/enp/presentation/templates/template_model.dart';
import 'package:mobile/features/enp/presentation/templates/template_preview_screen.dart';
import 'package:mobile/features/enp/presentation/templates/template_specs.dart';
import 'package:mobile/features/enp/presentation/templates/templates_catalog.dart';
import 'package:mobile/features/enp/presentation/templates/templates_client.dart';
import 'package:mobile/features/enp/presentation/templates/templates_dialogs.dart';
import 'package:mobile/features/enp/presentation/templates/templates_strings.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Merges a saved or restored data map into the template defaults, keeping only values of
/// the type each default has, so an old document never breaks the form.
Values mergeIntoDefaults(Values defaults, Map<String, dynamic> saved) {
  final Values out = defaults;
  for (final MapEntry<String, dynamic> e in saved.entries) {
    final Object? d = out[e.key];
    if (d == null) continue;
    final Object? v = e.value;
    if (d is String && v is String) out[e.key] = v;
    if (d is bool && v is bool) out[e.key] = v;
    if (d is List && v is List && v.isNotEmpty) {
      out[e.key] = <dynamic>[
        for (final Object? x in v)
          if (x is Map)
            <String, String>{
              for (final MapEntry<dynamic, dynamic> en in x.entries)
                '${en.key}': '${en.value ?? ''}',
            }
          else
            '${x ?? ''}',
      ];
    }
  }
  return out;
}

/// Opens the fill-in of [info]: from the local draft when [resume], blank otherwise.
Future<void> openTemplateFill(
  BuildContext context,
  WidgetRef ref,
  TemplateInfo info, {
  bool resume = false,
}) async {
  final TemplateSpec? spec = templateSpecFor(info.id);
  if (spec == null) return;
  Values? initial;
  int step = 0;
  if (resume) {
    final TemplateDraft? d = await ref
        .read(templateDraftStoreProvider)
        .load(info.id);
    if (d != null) {
      initial = mergeIntoDefaults(spec.defaults(), d.values);
      step = d.step;
    }
  } else {
    await ref.read(templateDraftStoreProvider).clear(info.id);
  }
  if (!context.mounted) return;
  await Navigator.of(context).push<void>(
    QPage.imperative<void>(
      builder: (BuildContext c) => TemplateFillScreen(
        info: info,
        spec: spec,
        initial: initial,
        step: step,
        restoredDraft: initial != null,
      ),
    ),
  );
  ref.invalidate(templateDraftsProvider);
}

/// Opens a Saved document in the fill-in with its server copy.
Future<void> openSavedDocument(
  BuildContext context,
  WidgetRef ref,
  SavedDocument doc,
) async {
  final TemplateInfo? info = templateInfo(doc.templateId, context.l10n);
  final TemplateSpec? spec = templateSpecFor(doc.templateId);
  if (info == null || spec == null) return;
  await Navigator.of(context).push<void>(
    QPage.imperative<void>(
      builder: (BuildContext c) => TemplateFillScreen(
        info: info,
        spec: spec,
        initial: mergeIntoDefaults(spec.defaults(), doc.data),
        saved: doc,
      ),
    ),
  );
}

/// A built-in template's detail page (spec §4.6 B): act pill, description, what you'll
/// need, page count, then Start filling / Resume draft / Preview sample.
class TemplateDetailScreen extends ConsumerWidget {
  const TemplateDetailScreen({super.key, required this.info});
  final TemplateInfo info;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final TemplateSpec? spec = templateSpecFor(info.id);
    final TemplateDraft? draft = ref
        .watch(templateDraftsProvider)
        .value?[info.id];
    return Scaffold(
      backgroundColor: theme.colorScheme.surface,
      body: SafeArea(
        child: Column(
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.xs,
                AppSpacing.xs,
                AppSpacing.sm,
                0,
              ),
              child: Row(
                children: <Widget>[
                  IconButton(
                    key: const Key('tpl-detail-back'),
                    tooltip: MaterialLocalizations.of(
                      context,
                    ).backButtonTooltip,
                    icon: const Icon(Icons.arrow_back),
                    onPressed: () => Navigator.of(context).pop(),
                  ),
                  Expanded(
                    child: Semantics(
                      header: true,
                      child: Text(
                        info.title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: theme.textTheme.titleLarge?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),
                  if (spec != null && draft != null)
                    PopupMenuButton<String>(
                      key: const Key('tpl-detail-menu'),
                      tooltip: TemplatesStrings.moreTooltip(l10n),
                      icon: const Icon(Icons.more_vert),
                      onSelected: (String v) =>
                          unawaited(_startOver(context, ref)),
                      itemBuilder: (BuildContext c) =>
                          <PopupMenuEntry<String>>[
                            PopupMenuItem<String>(
                              value: 'over',
                              child: Text(TemplatesStrings.startOver(c.l10n)),
                            ),
                          ],
                    ),
                ],
              ),
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.all(AppSpacing.md),
                children: <Widget>[
                  Wrap(
                    spacing: AppSpacing.xs,
                    runSpacing: AppSpacing.xs,
                    children: <Widget>[
                      QStatusBadge(
                        label: notarialActLabel(l10n, info.act),
                        tone: QStatusTone.inProgress,
                      ),
                      if (spec != null)
                        QStatusBadge(
                          label: TemplatesStrings.pagesLine(l10n, spec.pages),
                          tone: QStatusTone.neutral,
                        ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.md),
                  Text(
                    info.description,
                    style: theme.textTheme.bodyLarge?.copyWith(
                      color: AppSemanticColors.textBody,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.lg),
                  if (spec != null) ...<Widget>[
                    Semantics(
                      header: true,
                      child: Text(
                        TemplatesStrings.needTitle(l10n),
                        style: theme.textTheme.titleMedium?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    QSoftCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          for (final String need
                              in spec.whatYouNeed.isEmpty
                                  ? <String>[
                                      for (final TStep s in spec.steps) s.title,
                                    ]
                                  : spec.whatYouNeed)
                            Padding(
                              padding: const EdgeInsets.symmetric(
                                vertical: AppSpacing.xxs,
                              ),
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: <Widget>[
                                  const Icon(
                                    Icons.check_circle_outline,
                                    size: 18,
                                    color: AppPalette.royalBlue,
                                  ),
                                  const SizedBox(width: AppSpacing.xs),
                                  Expanded(child: Text(need)),
                                ],
                              ),
                            ),
                        ],
                      ),
                    ),
                    if (draft != null) ...<Widget>[
                      const SizedBox(height: AppSpacing.md),
                      Text(
                        TemplatesStrings.draftSavedLine(l10n, 
                          DateFormat.jm().format(draft.updatedAt),
                          draft.step + 1,
                          spec.steps.length,
                        ),
                        key: const Key('tpl-detail-draft-line'),
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: AppSemanticColors.textSecondary,
                        ),
                      ),
                    ],
                  ] else
                    QSoftCard(
                      key: const Key('tpl-web-only'),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          Text(
                            TemplatesStrings.webOnlyTitle(l10n),
                            style: theme.textTheme.titleSmall?.copyWith(
                              color: AppPalette.navy,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          const SizedBox(height: AppSpacing.xxs),
                          Text(TemplatesStrings.webOnlyBody(l10n)),
                        ],
                      ),
                    ),
                ],
              ),
            ),
            if (spec != null)
              QStickyFooter(
                axis: Axis.vertical,
                children: <Widget>[
                  FilledButton(
                    key: Key(draft != null ? 'tpl-resume' : 'tpl-start'),
                    style: FilledButton.styleFrom(
                      minimumSize: const Size.fromHeight(
                        AppSizing.actionHeight,
                      ),
                    ),
                    onPressed: () => openTemplateFill(
                      context,
                      ref,
                      info,
                      resume: draft != null,
                    ),
                    child: Text(
                      draft != null
                          ? TemplatesStrings.resumeDraft(l10n)
                          : TemplatesStrings.startFilling(l10n),
                    ),
                  ),
                  OutlinedButton(
                    key: const Key('tpl-sample'),
                    style: OutlinedButton.styleFrom(
                      minimumSize: const Size.fromHeight(
                        AppSizing.actionHeight,
                      ),
                    ),
                    onPressed: () => _sample(context, ref, spec),
                    child: Text(TemplatesStrings.previewSample(l10n)),
                  ),
                ],
              ),
          ],
        ),
      ),
    );
  }

  Future<void> _sample(
    BuildContext context,
    WidgetRef ref,
    TemplateSpec spec,
  ) async {
    final AppL10n l10n = context.l10n;
    final TemplateFillController c = TemplateFillController(
      spec: spec,
      store: ref.read(templateDraftStoreProvider),
      l10n: l10n,
    );
    try {
      await Navigator.of(context).push<void>(
        QPage.imperative<void>(
          builder: (BuildContext _) => TemplatePreviewScreen(
            info: info,
            controller: c,
            blocks: spec.document(spec.defaults()),
            title: TemplatesStrings.previewSample(l10n),
          ),
        ),
      );
    } finally {
      c.dispose();
    }
  }

  Future<void> _startOver(BuildContext context, WidgetRef ref) async {
    final AppL10n l10n = context.l10n;
    final bool ok = await confirmDialog(
      context,
      title: TemplatesStrings.startOverTitle(l10n),
      body: TemplatesStrings.startOverBody(l10n),
      confirmLabel: TemplatesStrings.startOver(l10n),
      destructive: true,
    );
    if (!ok || !context.mounted) return;
    await openTemplateFill(context, ref, info);
  }
}
