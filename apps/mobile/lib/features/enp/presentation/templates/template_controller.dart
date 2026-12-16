import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/enp/presentation/templates/template_amounts.dart';
import 'package:mobile/features/enp/presentation/templates/template_draft_store.dart';
import 'package:mobile/features/enp/presentation/templates/template_model.dart';
import 'package:mobile/features/enp/presentation/templates/templates_strings.dart';

enum DraftSaveState { saved, saving, failed }

/// The state of one template fill-in: its values, the current step, validation and the
/// debounced local autosave (spec §4.6 C).
class TemplateFillController extends ChangeNotifier {
  TemplateFillController({
    required this.spec,
    required this.store,
    required this.l10n,
    Values? initial,
    int step = 0,
    this.savedDocumentId,
    this.savedDocumentTitle,
    this.autosaveDelay = const Duration(milliseconds: 800),
    DateTime Function()? clock,
  }) : values = initial ?? spec.defaults(),
       step = step.clamp(0, spec.steps.length - 1),
       _clock = clock ?? DateTime.now {
    _serverSnapshot = jsonEncode(values);
  }

  final TemplateSpec spec;
  final TemplateDraftStore store;
  final AppL10n l10n;
  final Duration autosaveDelay;
  final DateTime Function() _clock;

  Values values;
  int step;

  /// Set when this form was opened from a Saved document.
  String? savedDocumentId;
  String? savedDocumentTitle;

  /// Field key to its error text.
  final Map<String, String> errors = <String, String>{};
  DraftSaveState saveState = DraftSaveState.saved;

  Timer? _timer;
  String _serverSnapshot = '';
  bool _disposed = false;

  bool get isLastStep => step == spec.steps.length - 1;
  TStep get current => spec.steps[step];

  /// Whether the values differ from what the server holds (or from a blank form).
  bool get hasServerChanges => jsonEncode(values) != _serverSnapshot;

  /// Called after a successful server save.
  void markServerSaved({String? id, String? title}) {
    savedDocumentId = id ?? savedDocumentId;
    savedDocumentTitle = title ?? savedDocumentTitle;
    _serverSnapshot = jsonEncode(values);
    notifyListeners();
  }

  // ── Values ─────────────────────────────────────────────────────────────────

  String text(String key) {
    final Object? v = _read(key);
    return v is String ? v : (v == null ? '' : '$v');
  }

  Object? _read(String key) {
    final List<String> p = key.split('.');
    if (p.length == 1) return values[key];
    final Object? list = values[p[0]];
    if (list is! List) return null;
    final int? i = int.tryParse(p[1]);
    if (i == null || i < 0 || i >= list.length) return null;
    final Object? item = list[i];
    if (p.length == 2) return item;
    return item is Map ? item[p[2]] : null;
  }

  /// Sets a top-level value, applying the field's sanitiser and words auto-fill.
  void setField(TField field, String raw) {
    String value = raw;
    if (field.digitsOnly) value = value.replaceAll(RegExp(r'\D+'), '');
    if (field.maxLength != null &&
        value.length > field.maxLength! &&
        field.type != TFieldType.multiline) {
      value = value.substring(0, field.maxLength);
    }
    if (field.type == TFieldType.peso) {
      value = sanitizePesoAmountInput(value);
      _fillWords(field, pesoAmountInWords(value), value);
    } else if (field.type == TFieldType.number && field.wordsKey != null) {
      value = sanitizePesoAmountInput(value).split('.').first;
      _fillWords(field, wholeNumberInWords(value), value);
    }
    values[field.key] = value;
    _changed(field.key);
  }

  void _fillWords(TField field, String words, String figures) {
    final String? wk = field.wordsKey;
    if (wk == null) return;
    // Keep the last good wording while the number is mid-edit; clear it with the figures.
    if (words.isNotEmpty || figures.trim().isEmpty) values[wk] = words;
  }

  /// Rounds a peso field to two decimals when focus leaves it.
  void formatPeso(TField field) {
    if (field.type != TFieldType.peso) return;
    final String formatted = formatPesoAmount(text(field.key));
    if (formatted != text(field.key)) {
      values[field.key] = formatted;
      _changed(field.key);
    }
  }

  void setBool(String key, bool value) {
    values[key] = value;
    _changed(key);
  }

  List<dynamic> _list(String key) =>
      (values[key] as List<dynamic>?) ?? <dynamic>[];

  void setItemField(TGroup g, int index, TField f, String raw) {
    final List<dynamic> list = _list(g.key);
    if (index >= list.length) return;
    String value = f.digitsOnly ? raw.replaceAll(RegExp(r'\D+'), '') : raw;
    if (g.scalar) {
      list[index] = value;
    } else {
      final Map<String, String> m = Map<String, String>.from(
        list[index] as Map,
      );
      m[f.key] = value;
      list[index] = m;
    }
    values[g.key] = list;
    _changed('${g.key}.$index${g.scalar ? '' : '.${f.key}'}');
  }

  void addItem(TGroup g) {
    final List<dynamic> list = _list(g.key);
    if (list.length >= g.max) return;
    list.add(g.scalar ? '' : g.emptyItem());
    values[g.key] = list;
    _changed(g.key);
  }

  void removeItem(TGroup g, int index) {
    final List<dynamic> list = _list(g.key);
    if (list.length <= g.min || index >= list.length) return;
    list.removeAt(index);
    values[g.key] = list;
    errors.removeWhere((String k, String _) => k.startsWith('${g.key}.'));
    _changed(g.key);
  }

  /// Every answer back to the template's blank form.
  void clearAll() {
    values = spec.defaults();
    errors.clear();
    step = 0;
    _changed(null);
  }

  /// Replaces every value (an undo of [clearAll], or a restored draft).
  void restore(Values v, int toStep) {
    values = v;
    step = toStep.clamp(0, spec.steps.length - 1);
    errors.clear();
    _changed(null);
  }

  // ── Steps and validation ───────────────────────────────────────────────────

  bool fieldVisible(TField f, Values scope) =>
      f.visible == null || f.visible!(scope);

  void goTo(int i) {
    step = i.clamp(0, spec.steps.length - 1);
    _scheduleSave();
    notifyListeners();
  }

  /// The step holding the field [key] (`sellers.0.name` belongs to the `sellers` group).
  int? stepOfKey(String key) {
    final String root = key.split('.').first;
    for (final (int i, TStep s) in spec.steps.indexed) {
      for (final TSection sec in s.sections) {
        for (final TItem it in sec.items) {
          if (it is TField && it.key == root) return i;
          if (it is TGroup && it.key == root) return i;
        }
      }
    }
    return null;
  }

  String? _validate(TField f, String value) {
    if (f.required && value.trim().isEmpty) return TemplatesStrings.required(l10n);
    if (f.type == TFieldType.date && value.trim().isNotEmpty) {
      final bool ok = switch (f.dateFormat) {
        TDateFormat.iso => parseIsoDate(value) != null,
        TDateFormat.deed => parseDeedDate(value) != null,
        TDateFormat.long => parseLongDate(value) != null,
      };
      if (!ok) return TemplatesStrings.invalidDate(l10n);
    }
    return null;
  }

  /// Validates one field now (on blur) and stores or clears its error.
  void validateKey(String key, TField f) {
    final String? e = _validate(f, text(key));
    if (e == null) {
      if (errors.remove(key) != null) notifyListeners();
    } else if (errors[key] != e) {
      errors[key] = e;
      notifyListeners();
    }
  }

  /// Validates step [i]; returns its invalid keys in form order.
  List<String> validateStep(int i) {
    final List<String> bad = <String>[];
    for (final TSection sec in spec.steps[i].sections) {
      for (final TItem it in sec.items) {
        if (it is TField) {
          if (!fieldVisible(it, values)) continue;
          final String? e = _validate(it, text(it.key));
          if (e != null) {
            errors[it.key] = e;
            bad.add(it.key);
          } else {
            errors.remove(it.key);
          }
        } else if (it is TGroup) {
          final List<dynamic> list = _list(it.key);
          for (final (int n, dynamic item) in list.indexed) {
            final Map<String, dynamic> scope = it.scalar
                ? <String, dynamic>{'value': item}
                : Map<String, dynamic>.from(item as Map);
            for (final TField f in it.fields) {
              if (!fieldVisible(f, scope)) continue;
              final String key = it.scalar
                  ? '${it.key}.$n'
                  : '${it.key}.$n.${f.key}';
              final String? e = _validate(f, '${scope[f.key] ?? ''}');
              if (e != null) {
                errors[key] = e;
                bad.add(key);
              } else {
                errors.remove(key);
              }
            }
          }
        }
      }
    }
    notifyListeners();
    return bad;
  }

  /// Moves forward when the step is valid. Returns the invalid keys otherwise.
  List<String> next() {
    final List<String> bad = validateStep(step);
    if (bad.isNotEmpty) return bad;
    if (!isLastStep) goTo(step + 1);
    return const <String>[];
  }

  void back() {
    if (step > 0) goTo(step - 1);
  }

  // ── Autosave ───────────────────────────────────────────────────────────────

  void _changed(String? key) {
    if (key != null) errors.remove(key);
    saveState = DraftSaveState.saving;
    _scheduleSave();
    notifyListeners();
  }

  void _scheduleSave() {
    _timer?.cancel();
    _timer = Timer(autosaveDelay, () => unawaited(flush()));
  }

  /// Writes the draft now.
  Future<void> flush() async {
    _timer?.cancel();
    try {
      // A Saved document is edited on its own; the working draft of the template stays.
      if (savedDocumentId == null) {
        await store.save(spec.id, values, step, _clock());
      }
      saveState = DraftSaveState.saved;
    } catch (_) {
      saveState = DraftSaveState.failed;
    }
    if (!_disposed) notifyListeners();
  }

  Future<void> discardDraft() async {
    _timer?.cancel();
    await store.clear(spec.id);
  }

  @override
  void dispose() {
    _disposed = true;
    _timer?.cancel();
    super.dispose();
  }
}
