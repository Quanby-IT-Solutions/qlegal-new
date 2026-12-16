import 'dart:async';

import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/presentation/templates/template_controller.dart';
import 'package:mobile/features/enp/presentation/templates/template_draft_store.dart';
import 'package:mobile/features/enp/presentation/templates/template_fields.dart';
import 'package:mobile/features/enp/presentation/templates/template_model.dart';
import 'package:mobile/features/enp/presentation/templates/template_preview_screen.dart';
import 'package:mobile/features/enp/presentation/templates/template_save_use.dart';
import 'package:mobile/features/enp/presentation/templates/templates_client.dart';
import 'package:mobile/features/enp/presentation/templates/templates_dialogs.dart';
import 'package:mobile/features/enp/presentation/templates/templates_strings.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The native fill-in (spec §4.6 C, mockup 08): steps of 1-2 sections on the FORM RULE, a
/// local autosaved draft, a preview, and Save / export through the Save-and-use sheet.
class TemplateFillScreen extends ConsumerStatefulWidget {
  const TemplateFillScreen({
    super.key,
    required this.info,
    required this.spec,
    this.initial,
    this.step = 0,
    this.saved,
    this.restoredDraft = false,
    this.controller,
  });

  final TemplateInfo info;
  final TemplateSpec spec;
  final Values? initial;
  final int step;

  /// The Saved document this form was opened from.
  final SavedDocument? saved;
  final bool restoredDraft;

  /// Tests inject one with a short autosave delay.
  final TemplateFillController? controller;

  @override
  ConsumerState<TemplateFillScreen> createState() => _TemplateFillScreenState();
}

class _TemplateFillScreenState extends ConsumerState<TemplateFillScreen> {
  AppL10n get l10n => context.l10n;

  /// Built once in [didChangeDependencies] so [AppL10n.of] is not read in
  /// [initState] (ENP-001 / R-01).
  TemplateFillController? _c;
  bool _controllerReady = false;
  Object? _controllerError;
  final Map<String, FocusNode> _nodes = <String, FocusNode>{};
  final ScrollController _scroll = ScrollController();
  bool _leaving = false;

  TemplateFillController get _ctrl => _c!;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _ensureController();
  }

  void _ensureController() {
    if (_controllerReady) return;
    try {
      final TemplateFillController built =
          widget.controller ??
          TemplateFillController(
            spec: widget.spec,
            store: ref.read(templateDraftStoreProvider),
            l10n: AppL10n.of(context),
            initial: widget.initial,
            step: widget.step,
            savedDocumentId: widget.saved?.id,
            savedDocumentTitle: widget.saved?.title,
          );
      _c = built;
      _controllerError = null;
      _controllerReady = true;
      built.addListener(_rebuild);
      if (widget.restoredDraft) {
        WidgetsBinding.instance.addPostFrameCallback((_) => _showRestored());
      }
    } on Object catch (error) {
      _controllerError = error;
    }
  }

  void _rebuild() {
    if (mounted) setState(() {});
  }

  void _showRestored() {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          content: Text(TemplatesStrings.draftRestored(l10n)),
          action: SnackBarAction(
            label: TemplatesStrings.undo(l10n),
            onPressed: () => _ctrl.restore(widget.spec.defaults(), 0),
          ),
        ),
      );
  }

  FocusNode _node(String key) => _nodes.putIfAbsent(key, FocusNode.new);

  @override
  void dispose() {
    final TemplateFillController? c = _c;
    if (c != null) {
      c.removeListener(_rebuild);
      if (widget.controller == null) {
        unawaited(c.flush());
      }
      c.dispose();
    }
    for (final FocusNode n in _nodes.values) {
      n.dispose();
    }
    _scroll.dispose();
    super.dispose();
  }

  void _focusKey(String key) {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final FocusNode? n = _nodes[key];
      final BuildContext? ctx = n?.context;
      if (n == null || ctx == null || !ctx.mounted) return;
      unawaited(
        Scrollable.ensureVisible(
          ctx,
          alignment: 0.15,
          duration: AppMotion.fast,
        ),
      );
      n.requestFocus();
    });
  }

  Future<void> _next() async {
    if (_ctrl.isLastStep) {
      final List<String> bad = _ctrl.validateStep(_ctrl.step);
      if (bad.isNotEmpty) {
        _focusKey(bad.first);
        return;
      }
      await _openPreview();
      return;
    }
    final List<String> bad = _ctrl.next();
    if (bad.isNotEmpty) {
      _focusKey(bad.first);
    } else {
      unawaited(
        _scroll.animateTo(
          0,
          duration: AppMotion.fast,
          curve: AppMotion.standardCurve,
        ),
      );
    }
  }

  Future<void> _openPreview() async {
    await _ctrl.flush();
    if (!mounted) return;
    final String? jump = await Navigator.of(context).push<String>(
      QPage.imperative<String>(
        builder: (BuildContext c) => TemplatePreviewScreen(
          info: widget.info,
          controller: _ctrl,
          canSave: true,
        ),
      ),
    );
    if (jump != null && mounted) {
      final int? s = _ctrl.stepOfKey(jump);
      if (s != null) _ctrl.goTo(s);
      _focusKey(jump);
    }
  }

  Future<void> _saveAs() async {
    final String? title = await showTitleDialog(
      context,
      heading: TemplatesStrings.nameDialogTitle(l10n),
      body: TemplatesStrings.nameDialogBody(l10n),
      confirmLabel: TemplatesStrings.saveButton(l10n),
      initial: _ctrl.savedDocumentTitle ?? widget.info.title,
    );
    if (title == null || !mounted) return;
    await saveTemplateAs(context, ref, _ctrl, widget.info, title);
  }

  Future<bool> _saveChanges() async {
    final String? id = _ctrl.savedDocumentId;
    if (id == null) return false;
    try {
      await ref
          .read(templatesClientProvider)
          .updateSaved(id, data: Map<String, dynamic>.from(_ctrl.values));
      _ctrl.markServerSaved();
      ref.invalidate(savedDocumentsProvider);
      if (mounted) {
        ScaffoldMessenger.of(context)
          ..hideCurrentSnackBar()
          ..showSnackBar(
            SnackBar(content: Text(TemplatesStrings.changesSavedToast(l10n))),
          );
      }
      return true;
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context)
          ..hideCurrentSnackBar()
          ..showSnackBar(
            SnackBar(content: Text(TemplatesStrings.saveFailed(l10n))),
          );
      }
      return false;
    }
  }

  Future<void> _clear() async {
    final bool ok = await confirmDialog(
      context,
      title: TemplatesStrings.clearTitle(l10n),
      body: TemplatesStrings.clearBody(l10n),
      confirmLabel: TemplatesStrings.clearConfirm(l10n),
      destructive: true,
    );
    if (ok) _ctrl.clearAll();
  }

  /// Back: a Saved document with edits asks first; otherwise the draft is simply kept.
  Future<void> _leave() async {
    if (_leaving) return;
    _leaving = true;
    try {
      if (_ctrl.savedDocumentId != null && _ctrl.hasServerChanges) {
        final _LeaveChoice? choice = await showDialog<_LeaveChoice>(
          context: context,
          useRootNavigator: true,
          builder: (BuildContext c) => AlertDialog(
            title: Text(TemplatesStrings.saveBeforeLeavingTitle(l10n)),
            actions: <Widget>[
              TextButton(
                onPressed: () => Navigator.of(c).pop(_LeaveChoice.cancel),
                child: Text(TemplatesStrings.cancel(l10n)),
              ),
              TextButton(
                key: const Key('tpl-leave-discard'),
                onPressed: () => Navigator.of(c).pop(_LeaveChoice.discard),
                child: Text(TemplatesStrings.dontSave(l10n)),
              ),
              FilledButton(
                key: const Key('tpl-leave-save'),
                onPressed: () => Navigator.of(c).pop(_LeaveChoice.save),
                child: Text(TemplatesStrings.saveChanges(l10n)),
              ),
            ],
          ),
        );
        if (choice == null || choice == _LeaveChoice.cancel) return;
        if (choice == _LeaveChoice.save && !await _saveChanges()) return;
      } else {
        final bool ok = await confirmDialog(
          context,
          title: TemplatesStrings.leaveTitle(l10n),
          body: TemplatesStrings.leaveBody(l10n),
          confirmLabel: TemplatesStrings.leave(l10n),
          cancelLabel: TemplatesStrings.keepEditing(l10n),
        );
        if (!ok) return;
      }
      if (!mounted) return;
      await _ctrl.flush();
      if (mounted) Navigator.of(context).pop();
    } finally {
      _leaving = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    if (_controllerError != null || _c == null) {
      return Scaffold(
        backgroundColor: Colors.white,
        body: SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                QBackControl(
                  label: TemplatesStrings.back(l10n),
                  onPressed: () => Navigator.of(context).maybePop(),
                ),
                const Spacer(),
                Text(
                  l10n.enpTplCouldntOpen,
                  key: const Key('tpl-fill-open-error'),
                  textAlign: TextAlign.center,
                  style: theme.textTheme.titleMedium,
                ),
                const SizedBox(height: AppSpacing.md),
                Center(
                  child: FilledButton(
                    onPressed: () {
                      setState(() {
                        _controllerError = null;
                        _controllerReady = false;
                        _c = null;
                        _ensureController();
                      });
                    },
                    child: Text(TemplatesStrings.retry(l10n)),
                  ),
                ),
                const Spacer(),
              ],
            ),
          ),
        ),
      );
    }
    final TStep step = _ctrl.current;
    final int n = _ctrl.errors.length;
    return PopScope<void>(
      canPop: false,
      onPopInvokedWithResult: (bool didPop, void result) {
        if (!didPop) unawaited(_leave());
      },
      child: Scaffold(
        backgroundColor: Colors.white,
        body: SafeArea(
          child: Column(
            children: <Widget>[
              _header(context, theme),
              _progress(theme, step),
              Expanded(
                child: ListView(
                  key: const Key('tpl-fill-scroll'),
                  controller: _scroll,
                  keyboardDismissBehavior:
                      ScrollViewKeyboardDismissBehavior.onDrag,
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.md,
                    AppSpacing.md,
                    AppSpacing.md,
                    AppSpacing.xl,
                  ),
                  children: <Widget>[
                    if (n > 0)
                      Semantics(
                        liveRegion: true,
                        child: Padding(
                          padding: const EdgeInsets.only(bottom: AppSpacing.md),
                          child: Row(
                            children: <Widget>[
                              const Icon(
                                Icons.error_outline,
                                size: 18,
                                color: AppSurfaces.formError,
                              ),
                              const SizedBox(width: AppSpacing.xs),
                              Expanded(
                                child: Text(
                                  TemplatesStrings.needAttention(l10n, n),
                                  key: const Key('tpl-attention'),
                                  style: theme.textTheme.bodyMedium?.copyWith(
                                    color: AppSurfaces.formError,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    for (final (int i, TSection sec)
                        in step.sections.indexed) ...<Widget>[
                      if (i > 0) ...<Widget>[
                        const SizedBox(height: AppSpacing.lg),
                        const Divider(height: 1),
                        const SizedBox(height: AppSpacing.lg),
                      ],
                      _section(context, theme, sec),
                    ],
                  ],
                ),
              ),
              QStickyFooter(
                children: <Widget>[
                  OutlinedButton(
                    key: const Key('tpl-back'),
                    style: OutlinedButton.styleFrom(
                      minimumSize: const Size.fromHeight(
                        AppSizing.actionHeight,
                      ),
                    ),
                    onPressed: _ctrl.step == 0
                        ? () => unawaited(_leave())
                        : _ctrl.back,
                    child: Text(TemplatesStrings.back(l10n)),
                  ),
                  FilledButton(
                    key: const Key('tpl-next'),
                    style: FilledButton.styleFrom(
                      minimumSize: const Size.fromHeight(
                        AppSizing.actionHeight,
                      ),
                    ),
                    onPressed: () => unawaited(_next()),
                    child: Text(
                      _ctrl.isLastStep
                          ? TemplatesStrings.previewLabel(l10n)
                          : TemplatesStrings.next(l10n, 
                              widget.spec.steps[_ctrl.step + 1].title,
                            ),
                      textAlign: TextAlign.center,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _header(BuildContext context, ThemeData theme) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.xs,
        AppSpacing.xs,
        AppSpacing.sm,
        0,
      ),
      child: Row(
        children: <Widget>[
          IconButton(
            key: const Key('tpl-fill-back'),
            tooltip: MaterialLocalizations.of(context).backButtonTooltip,
            icon: const Icon(Icons.arrow_back),
            onPressed: () => unawaited(_leave()),
          ),
          Expanded(
            child: Semantics(
              header: true,
              child: Text(
                widget.saved?.title ?? widget.info.title,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: theme.textTheme.titleLarge?.copyWith(
                  color: AppPalette.navy,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ),
          TemplatesRoundButton(
            key: const Key('tpl-preview'),
            icon: Icons.visibility_outlined,
            tooltip: TemplatesStrings.previewTooltip(l10n),
            onPressed: () => unawaited(_openPreview()),
          ),
          const SizedBox(width: AppSpacing.xxs),
          PopupMenuButton<String>(
            key: const Key('tpl-menu'),
            tooltip: TemplatesStrings.moreTooltip(l10n),
            icon: const Icon(Icons.more_vert),
            onSelected: (String v) {
              switch (v) {
                case 'save':
                  unawaited(_saveAs());
                case 'changes':
                  unawaited(_saveChanges());
                case 'clear':
                  unawaited(_clear());
                case 'export':
                  unawaited(
                    showTemplateSaveUseSheet(context, ref, _ctrl, widget.info),
                  );
              }
            },
            itemBuilder: (BuildContext c) => <PopupMenuEntry<String>>[
              PopupMenuItem<String>(
                value: 'save',
                child: Text(TemplatesStrings.menuSaveAs(l10n)),
              ),
              if (_ctrl.savedDocumentId != null)
                PopupMenuItem<String>(
                  value: 'changes',
                  child: Text(TemplatesStrings.menuSaveChanges(l10n)),
                ),
              PopupMenuItem<String>(
                value: 'clear',
                child: Text(TemplatesStrings.menuClear(l10n)),
              ),
              PopupMenuItem<String>(
                value: 'export',
                child: Text(TemplatesStrings.menuExport(l10n)),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _progress(ThemeData theme, TStep step) {
    final String status = _ctrl.savedDocumentId != null
        ? (_ctrl.hasServerChanges
              ? TemplatesStrings.savedDocUnsaved(l10n)
              : TemplatesStrings.savedDocSaved(l10n))
        : switch (_ctrl.saveState) {
            DraftSaveState.saved => TemplatesStrings.savedOnPhone(l10n),
            DraftSaveState.saving => TemplatesStrings.saving(l10n),
            DraftSaveState.failed => TemplatesStrings.notSaved(l10n),
          };
    final bool failed =
        _ctrl.saveState == DraftSaveState.failed && _ctrl.savedDocumentId == null;
    return Padding(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.md,
        AppSpacing.xs,
        AppSpacing.md,
        0,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Expanded(
                child: Text(
                  TemplatesStrings.stepLine(l10n, 
                    _ctrl.step + 1,
                    widget.spec.steps.length,
                    step.title,
                  ),
                  key: const Key('tpl-step-line'),
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: AppPalette.navy,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              Icon(
                failed ? Icons.error_outline : Icons.cloud_done_outlined,
                size: 16,
                color: failed
                    ? AppSurfaces.formError
                    : AppSemanticColors.success,
              ),
              const SizedBox(width: AppSpacing.xxs),
              Text(
                status,
                key: const Key('tpl-save-status'),
                style: theme.textTheme.bodySmall?.copyWith(
                  color: failed
                      ? AppSurfaces.formError
                      : AppSemanticColors.textSecondary,
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.xs),
          Semantics(
            label: TemplatesStrings.stepLine(l10n, 
              _ctrl.step + 1,
              widget.spec.steps.length,
              step.title,
            ),
            excludeSemantics: true,
            child: Row(
              children: <Widget>[
                for (int i = 0; i < widget.spec.steps.length; i++) ...<Widget>[
                  if (i > 0) const SizedBox(width: AppSpacing.xs),
                  Expanded(
                    child: Container(
                      height: 4,
                      decoration: BoxDecoration(
                        color: i <= _ctrl.step
                            ? AppPalette.royalBlue
                            : theme.colorScheme.surfaceContainerHigh,
                        borderRadius: BorderRadius.circular(2),
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _section(BuildContext context, ThemeData theme, TSection sec) {
    final List<Widget> kids = <Widget>[
      Semantics(
        header: true,
        child: Text(
          sec.title,
          style: theme.textTheme.titleMedium?.copyWith(
            color: AppPalette.navy,
            fontWeight: FontWeight.w700,
          ),
        ),
      ),
    ];
    for (final TItem it in sec.items) {
      if (it is TField) {
        if (!_ctrl.fieldVisible(it, _ctrl.values)) continue;
        kids
          ..add(const SizedBox(height: AppSpacing.md))
          ..add(_fieldTile(it, it.key));
      } else if (it is TGroup) {
        kids
          ..add(const SizedBox(height: AppSpacing.md))
          ..add(_group(context, theme, it));
      }
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: kids,
    );
  }

  Widget _fieldTile(TField f, String key) {
    final String value = f.type == TFieldType.checkbox
        ? (_ctrl.values[key] == true ? 'true' : 'false')
        : _ctrl.text(key);
    return TemplateFieldTile(
      field: f,
      fieldKey: key,
      value: value,
      error: _ctrl.errors[key],
      focusNode: _node(key),
      onBlur: () {
        _ctrl.formatPeso(f);
        _ctrl.validateKey(key, f);
      },
      onChanged: (String v) {
        if (f.type == TFieldType.checkbox) {
          _ctrl.setBool(key, v == 'true');
        } else {
          _ctrl.setField(f, v);
          if (f.type == TFieldType.select || f.type == TFieldType.date) {
            _ctrl.validateKey(key, f);
          }
        }
      },
    );
  }

  Widget _group(BuildContext context, ThemeData theme, TGroup g) {
    final List<dynamic> list =
        (_ctrl.values[g.key] as List<dynamic>?) ?? <dynamic>[];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        for (final (int i, dynamic raw) in list.indexed) ...<Widget>[
          if (i > 0) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            const Divider(height: 1),
            const SizedBox(height: AppSpacing.md),
          ],
          Row(
            children: <Widget>[
              Expanded(
                child: Text(
                  TemplatesStrings.itemLabel(l10n, g.itemLabel, i + 1),
                  style: theme.textTheme.titleSmall?.copyWith(
                    color: AppPalette.navy,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              if (list.length > g.min)
                TextButton.icon(
                  key: Key('tpl-remove-${g.key}-$i'),
                  onPressed: () => unawaited(_removeItem(g, i)),
                  icon: const Icon(Icons.delete_outline),
                  label: Text(TemplatesStrings.removeItem(l10n, g.itemLabel, i + 1)),
                ),
            ],
          ),
          for (final TField f in g.fields) ...<Widget>[
            if (_itemVisible(g, f, raw)) ...<Widget>[
              const SizedBox(height: AppSpacing.md),
              _itemTile(g, i, f, raw),
            ],
          ],
        ],
        if (list.length < g.max) ...<Widget>[
          const SizedBox(height: AppSpacing.md),
          OutlinedButton.icon(
            key: Key('tpl-add-${g.key}'),
            style: OutlinedButton.styleFrom(
              minimumSize: const Size.fromHeight(AppSizing.minTouchTarget),
            ),
            onPressed: () => _ctrl.addItem(g),
            icon: const Icon(Icons.add),
            label: Text(TemplatesStrings.addItem(l10n, g.itemLabel)),
          ),
        ],
      ],
    );
  }

  bool _itemVisible(TGroup g, TField f, dynamic raw) {
    if (f.visible == null) return true;
    final Map<String, dynamic> scope = g.scalar
        ? <String, dynamic>{'value': raw}
        : Map<String, dynamic>.from(raw as Map);
    return f.visible!(scope);
  }

  Widget _itemTile(TGroup g, int i, TField f, dynamic raw) {
    final String key = g.scalar ? '${g.key}.$i' : '${g.key}.$i.${f.key}';
    final String value = g.scalar
        ? '${raw ?? ''}'
        : '${(raw as Map)[f.key] ?? ''}';
    return TemplateFieldTile(
      field: f,
      fieldKey: key,
      value: value,
      error: _ctrl.errors[key],
      focusNode: _node(key),
      labelOverride: g.scalar
          ? TemplatesStrings.itemLabel(l10n, g.itemLabel, i + 1)
          : null,
      onBlur: () => _ctrl.validateKey(key, f),
      onChanged: (String v) {
        _ctrl.setItemField(g, i, f, v);
        if (f.type == TFieldType.select || f.type == TFieldType.date) {
          _ctrl.validateKey(key, f);
        }
      },
    );
  }

  Future<void> _removeItem(TGroup g, int i) async {
    final bool ok = await confirmDialog(
      context,
      title: TemplatesStrings.removeTitle(l10n),
      body: TemplatesStrings.removeItem(l10n, g.itemLabel, i + 1),
      confirmLabel: TemplatesStrings.remove(l10n),
      destructive: true,
    );
    if (ok) _ctrl.removeItem(g, i);
  }
}

enum _LeaveChoice { cancel, discard, save }
