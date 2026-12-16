import 'dart:async';

import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// What kind of input a [ActionField] draws.
enum ActionFieldKind { text, multiline, choice, checks, toggle, pesos }

/// One field of a stage-action form. The values it collects become the POST body.
class ActionField {
  const ActionField.text(
    this.key,
    this.label, {
    this.required = false,
    this.maxLength = 200,
    this.hint,
    this.helper,
    this.initial,
  }) : kind = ActionFieldKind.text,
       options = const <String, String>{},
       requiredWhen = null,
       visibleWhen = null;

  const ActionField.multiline(
    this.key,
    this.label, {
    this.required = false,
    this.maxLength = 2000,
    this.hint,
    this.helper,
    this.initial,
    this.visibleWhen,
    this.requiredWhen,
  }) : kind = ActionFieldKind.multiline,
       options = const <String, String>{};

  const ActionField.choice(
    this.key,
    this.label,
    this.options, {
    this.required = false,
    this.initial,
    this.helper,
  }) : kind = ActionFieldKind.choice,
       maxLength = 0,
       hint = null,
       requiredWhen = null,
       visibleWhen = null;

  const ActionField.checks(
    this.key,
    this.label,
    this.options, {
    this.required = false,
    this.helper,
  }) : kind = ActionFieldKind.checks,
       maxLength = 0,
       hint = null,
       initial = null,
       requiredWhen = null,
       visibleWhen = null;

  const ActionField.toggle(this.key, this.label, {this.helper})
    : kind = ActionFieldKind.toggle,
      options = const <String, String>{},
      required = false,
      maxLength = 0,
      hint = null,
      initial = null,
      requiredWhen = null,
      visibleWhen = null;

  const ActionField.pesos(
    this.key,
    this.label, {
    this.required = true,
    this.helper,
  }) : kind = ActionFieldKind.pesos,
       options = const <String, String>{},
       maxLength = 7,
       hint = null,
       initial = null,
       requiredWhen = null,
       visibleWhen = null;

  final String key;
  final String label;
  final ActionFieldKind kind;

  /// value -> label, for [ActionFieldKind.choice] and [ActionFieldKind.checks].
  final Map<String, String> options;
  final bool required;
  final int maxLength;
  final String? hint;
  final String? helper;
  final String? initial;

  /// Shown only when this returns true for the current values.
  final bool Function(Map<String, Object?> values)? visibleWhen;

  /// Required only when this returns true for the current values.
  final bool Function(Map<String, Object?> values)? requiredWhen;
}

/// Opens a stage-action form as a full-height white sheet. [submit] receives the typed
/// body; returning normally closes the sheet with `true`, throwing shows the server's
/// message under the footer and keeps the form.
///
/// [confirmOnly] fields-less actions (accept, confirm payment, start verification) show
/// [description] and a single confirm button.
Future<bool?> showRecordActionSheet(
  BuildContext context, {
  required String title,
  String? description,
  required String submitLabel,
  List<ActionField> fields = const <ActionField>[],
  required Future<void> Function(Map<String, dynamic> body) submit,
}) => showModalBottomSheet<bool>(
  context: context,
  isScrollControlled: true,
  useSafeArea: true,
  showDragHandle: true,
  backgroundColor: Theme.of(context).colorScheme.surface,
  builder: (BuildContext _) => _ActionSheet(
    title: title,
    description: description,
    submitLabel: submitLabel,
    fields: fields,
    submit: submit,
  ),
);

class _ActionSheet extends StatefulWidget {
  const _ActionSheet({
    required this.title,
    required this.description,
    required this.submitLabel,
    required this.fields,
    required this.submit,
  });

  final String title;
  final String? description;
  final String submitLabel;
  final List<ActionField> fields;
  final Future<void> Function(Map<String, dynamic> body) submit;

  @override
  State<_ActionSheet> createState() => _ActionSheetState();
}

class _ActionSheetState extends State<_ActionSheet> {
  final Map<String, TextEditingController> _controllers =
      <String, TextEditingController>{};
  final Map<String, Object?> _values = <String, Object?>{};
  final Map<String, String> _errors = <String, String>{};
  String? _failure;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    for (final ActionField f in widget.fields) {
      switch (f.kind) {
        case ActionFieldKind.text:
        case ActionFieldKind.multiline:
        case ActionFieldKind.pesos:
          _controllers[f.key] = TextEditingController(text: f.initial ?? '');
        case ActionFieldKind.choice:
          _values[f.key] = f.initial;
        case ActionFieldKind.checks:
          _values[f.key] = <String>{};
        case ActionFieldKind.toggle:
          _values[f.key] = false;
      }
    }
  }

  @override
  void dispose() {
    for (final TextEditingController c in _controllers.values) {
      c.dispose();
    }
    super.dispose();
  }

  Map<String, Object?> get _snapshot => <String, Object?>{
    ..._values,
    for (final MapEntry<String, TextEditingController> e
        in _controllers.entries)
      e.key: e.value.text,
  };

  bool _visible(ActionField f) => f.visibleWhen?.call(_snapshot) ?? true;

  Future<void> _send() async {
    final AppL10n l10n = context.l10n;
    final Map<String, Object?> now = _snapshot;
    final Map<String, String> errors = <String, String>{};
    final Map<String, dynamic> body = <String, dynamic>{};
    for (final ActionField f in widget.fields) {
      if (!_visible(f)) continue;
      final bool needed = f.required || (f.requiredWhen?.call(now) ?? false);
      switch (f.kind) {
        case ActionFieldKind.text:
        case ActionFieldKind.multiline:
          final String v = _controllers[f.key]!.text.trim();
          if (v.isEmpty && needed) errors[f.key] = l10n.enpRrFieldRequired;
          body[f.key] = v;
        case ActionFieldKind.pesos:
          final String raw = _controllers[f.key]!.text.trim();
          final int? n = int.tryParse(raw);
          if (n == null || n < 1 || n > 1000000) {
            errors[f.key] = l10n.enpRrPesoRange;
          } else {
            body[f.key] = n;
          }
        case ActionFieldKind.choice:
          final String? v = _values[f.key] as String?;
          if (v == null && needed) errors[f.key] = l10n.enpRrChooseOne;
          if (v != null) body[f.key] = v;
        case ActionFieldKind.checks:
          final Set<String> v = _values[f.key]! as Set<String>;
          if (v.isEmpty && needed) errors[f.key] = l10n.enpRrTickOne;
          body[f.key] = <String>[
            for (final String k in f.options.keys)
              if (v.contains(k)) k,
          ];
        case ActionFieldKind.toggle:
          body[f.key] = _values[f.key] == true;
      }
    }
    if (errors.isNotEmpty) {
      setState(() {
        _errors
          ..clear()
          ..addAll(errors);
        _failure = null;
      });
      return;
    }
    setState(() {
      _busy = true;
      _errors.clear();
      _failure = null;
    });
    try {
      await widget.submit(body);
      if (mounted) Navigator.of(context).pop(true);
    } on Object catch (error) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _failure = enpError(error);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Flexible(
            child: ListView(
              shrinkWrap: true,
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.md,
                0,
                AppSpacing.md,
                AppSpacing.md,
              ),
              children: <Widget>[
                Semantics(
                  header: true,
                  child: Text(
                    widget.title,
                    style: theme.textTheme.titleLarge?.copyWith(
                      color: AppPalette.navy,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                if (widget.description != null) ...<Widget>[
                  const SizedBox(height: AppSpacing.xs),
                  Text(
                    widget.description!,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: AppSemanticColors.textSecondary,
                    ),
                  ),
                ],
                for (final ActionField f in widget.fields)
                  if (_visible(f)) ...<Widget>[
                    const SizedBox(height: AppSpacing.md),
                    _buildField(f),
                  ],
                if (_failure != null) ...<Widget>[
                  const SizedBox(height: AppSpacing.md),
                  Semantics(
                    liveRegion: true,
                    child: Text(
                      _failure!,
                      key: const Key('record-action-failure'),
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: AppSurfaces.formError,
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
          QStickyFooter(
            children: <Widget>[
              OutlinedButton(
                key: const Key('record-action-cancel'),
                onPressed: _busy ? null : () => Navigator.of(context).pop(),
                child: Text(context.l10n.enpRrCancel),
              ),
              FilledButton(
                key: const Key('record-action-submit'),
                onPressed: _busy ? null : _send,
                child: _busy
                    ? const SizedBox.square(
                        dimension: 20,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : Text(widget.submitLabel),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildField(ActionField f) {
    final String? error = _errors[f.key];
    switch (f.kind) {
      case ActionFieldKind.text:
      case ActionFieldKind.multiline:
      case ActionFieldKind.pesos:
        return QFormField(
          label: f.label,
          required: f.required || f.requiredWhen != null,
          helper: f.helper,
          error: error,
          child: TextField(
            key: Key('record-field-${f.key}'),
            controller: _controllers[f.key],
            maxLength: f.kind == ActionFieldKind.pesos ? 7 : f.maxLength,
            minLines: f.kind == ActionFieldKind.multiline ? 3 : 1,
            maxLines: f.kind == ActionFieldKind.multiline ? 6 : 1,
            keyboardType: f.kind == ActionFieldKind.pesos
                ? TextInputType.number
                : null,
            onChanged: (_) {
              if (f.key == 'reasonOther' || f.key == 'releaseMode') {
                setState(() {});
              }
            },
            decoration: QFormField.decoration(
              context,
              hint: f.hint,
              hasError: error != null,
            ).copyWith(counterText: ''),
          ),
        );
      case ActionFieldKind.choice:
        return QFormField(
          label: f.label,
          required: f.required,
          helper: f.helper,
          error: error,
          child: DropdownButtonFormField<String>(
            key: Key('record-field-${f.key}'),
            initialValue: _values[f.key] as String?,
            isExpanded: true,
            decoration: QFormField.decoration(
              context,
              hint: f.label,
              hasError: error != null,
            ),
            items: <DropdownMenuItem<String>>[
              for (final MapEntry<String, String> o in f.options.entries)
                DropdownMenuItem<String>(
                  value: o.key,
                  child: Text(o.value, overflow: TextOverflow.ellipsis),
                ),
            ],
            onChanged: (String? v) => setState(() => _values[f.key] = v),
          ),
        );
      case ActionFieldKind.checks:
        final Set<String> picked = _values[f.key]! as Set<String>;
        return QFormField(
          label: f.label,
          required: f.required,
          helper: f.helper,
          error: error,
          child: Column(
            children: <Widget>[
              for (final MapEntry<String, String> o in f.options.entries)
                CheckboxListTile(
                  key: Key('record-check-${f.key}-${o.key}'),
                  contentPadding: EdgeInsets.zero,
                  controlAffinity: ListTileControlAffinity.leading,
                  title: Text(o.value),
                  value: picked.contains(o.key),
                  onChanged: (bool? on) => setState(() {
                    if (on == true) {
                      picked.add(o.key);
                    } else {
                      picked.remove(o.key);
                    }
                  }),
                ),
            ],
          ),
        );
      case ActionFieldKind.toggle:
        return SwitchListTile(
          key: Key('record-field-${f.key}'),
          contentPadding: EdgeInsets.zero,
          title: Text(f.label),
          subtitle: f.helper == null ? null : Text(f.helper!),
          value: _values[f.key] == true,
          onChanged: (bool v) => setState(() => _values[f.key] = v),
        );
    }
  }
}
