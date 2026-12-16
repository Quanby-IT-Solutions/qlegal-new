import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:flutter/services.dart';
import 'package:intl/intl.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/presentation/templates/template_amounts.dart';
import 'package:mobile/features/enp/presentation/templates/template_model.dart';
import 'package:mobile/features/enp/presentation/templates/templates_strings.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// "single" shows as "Single"; the stored value is untouched.
String optionLabel(AppL10n l10n, TField f, String value) {
  if (f.key == 'notarizationType') {
    return value == 'ien'
        ? TemplatesStrings.notarizationIen(l10n)
        : TemplatesStrings.notarizationRen(l10n);
  }
  if (value.isEmpty) return value;
  return value[0].toUpperCase() + value.substring(1);
}

/// One FORM RULE field (spec §1.2): label above, outlined 48 dp, radius 12, helper or
/// error below. [fieldKey] is the document key (`sellers.0.name`), [value] the current text.
class TemplateFieldTile extends StatefulWidget {
  const TemplateFieldTile({
    super.key,
    required this.field,
    required this.fieldKey,
    required this.value,
    required this.error,
    required this.onChanged,
    required this.focusNode,
    this.onBlur,
    this.labelOverride,
  });

  final TField field;
  final String fieldKey;
  final String value;
  final String? error;
  final ValueChanged<String> onChanged;
  final FocusNode focusNode;
  final VoidCallback? onBlur;
  final String? labelOverride;

  @override
  State<TemplateFieldTile> createState() => _TemplateFieldTileState();
}

class _TemplateFieldTileState extends State<TemplateFieldTile> {
  AppL10n get l10n => context.l10n;

  late final TextEditingController _text = TextEditingController(
    text: widget.value,
  );

  bool get _isTyped => switch (widget.field.type) {
    TFieldType.text ||
    TFieldType.multiline ||
    TFieldType.number ||
    TFieldType.peso => true,
    _ => false,
  };

  @override
  void initState() {
    super.initState();
    widget.focusNode.addListener(_focusChanged);
  }

  void _focusChanged() {
    if (!widget.focusNode.hasFocus) widget.onBlur?.call();
  }

  @override
  void didUpdateWidget(TemplateFieldTile old) {
    super.didUpdateWidget(old);
    if (old.focusNode != widget.focusNode) {
      old.focusNode.removeListener(_focusChanged);
      widget.focusNode.addListener(_focusChanged);
    }
    // Words auto-fill, Clear all and Undo change the value from outside.
    if (_isTyped && _text.text != widget.value) {
      _text.value = TextEditingValue(
        text: widget.value,
        selection: TextSelection.collapsed(offset: widget.value.length),
      );
    }
  }

  @override
  void dispose() {
    widget.focusNode.removeListener(_focusChanged);
    _text.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final TField f = widget.field;
    if (f.type == TFieldType.checkbox) return _checkbox(context);
    final String label = widget.labelOverride ?? f.label;
    return QFormField(
      key: ValueKey<String>('tpl-field-${widget.fieldKey}'),
      label: label,
      required: f.required,
      helper: f.helper,
      error: widget.error,
      child: switch (f.type) {
        TFieldType.select => _select(context),
        TFieldType.date => _date(context),
        _ => _typed(context),
      },
    );
  }

  Widget _typed(BuildContext context) {
    final TField f = widget.field;
    final bool multi = f.type == TFieldType.multiline;
    return Semantics(
      label: f.label,
      hint: widget.error ?? f.helper,
      textField: true,
      excludeSemantics: true,
      child: TextField(
        key: Key('tpl-input-${widget.fieldKey}'),
        controller: _text,
        focusNode: widget.focusNode,
        minLines: multi ? 3 : 1,
        maxLines: multi ? 8 : 1,
        maxLength: f.maxLength != null && multi ? f.maxLength : null,
        keyboardType: switch (f.type) {
          TFieldType.number || TFieldType.peso =>
            const TextInputType.numberWithOptions(decimal: true),
          TFieldType.multiline => TextInputType.multiline,
          _ => TextInputType.text,
        },
        textCapitalization: TextCapitalization.sentences,
        inputFormatters: <TextInputFormatter>[
          if (f.digitsOnly) FilteringTextInputFormatter.digitsOnly,
          if (f.type == TFieldType.peso)
            FilteringTextInputFormatter.allow(RegExp(r'[0-9.,]')),
          if (f.maxLength != null && !multi)
            LengthLimitingTextInputFormatter(f.maxLength),
        ],
        onChanged: widget.onChanged,
        decoration: QFormField.decoration(
          context,
          hint: f.hint,
          hasError: widget.error != null,
        ),
      ),
    );
  }

  Widget _select(BuildContext context) {
    final TField f = widget.field;
    final String shown = widget.value.isEmpty
        ? ''
        : optionLabel(l10n, f, widget.value);
    return _Picker(
      pickerKey: Key('tpl-input-${widget.fieldKey}'),
      focusNode: widget.focusNode,
      text: shown,
      placeholder: f.hint ?? TemplatesStrings.pickOption(l10n),
      icon: Icons.keyboard_arrow_down,
      hasError: widget.error != null,
      semanticLabel:
          '${f.label}, ${shown.isEmpty ? TemplatesStrings.pickOption(l10n) : shown}',
      onTap: () async {
        final String? picked = await _showOptionSheet(context, f, widget.value);
        if (picked != null) widget.onChanged(picked);
      },
    );
  }

  Widget _date(BuildContext context) {
    final TField f = widget.field;
    final DateTime? parsed = switch (f.dateFormat) {
      TDateFormat.iso => parseIsoDate(widget.value),
      TDateFormat.deed => parseDeedDate(widget.value),
      TDateFormat.long => parseLongDate(widget.value),
    };
    final String shown = widget.value.isEmpty
        ? ''
        : (parsed == null
              ? widget.value
              : (f.dateFormat == TDateFormat.iso
                    ? DateFormat.yMMMMd().format(parsed)
                    : widget.value));
    return _Picker(
      pickerKey: Key('tpl-input-${widget.fieldKey}'),
      focusNode: widget.focusNode,
      text: shown,
      placeholder: f.hint ?? TemplatesStrings.pickDate(l10n),
      icon: Icons.calendar_today_outlined,
      hasError: widget.error != null,
      semanticLabel:
          '${f.label}, ${shown.isEmpty ? TemplatesStrings.pickDate(l10n) : shown}',
      onTap: () async {
        final DateTime now = DateTime.now();
        final DateTime? d = await showDatePicker(
          context: context,
          initialDate: parsed ?? now,
          firstDate: DateTime(1900),
          lastDate: DateTime(now.year + 20),
        );
        if (d != null) {
          widget.onChanged(switch (f.dateFormat) {
            TDateFormat.iso => toIsoDate(d),
            TDateFormat.deed => formatDeedDate(d),
            TDateFormat.long => formatLongDate(d),
          });
        }
      },
    );
  }

  Widget _checkbox(BuildContext context) {
    final bool on = widget.value == 'true';
    return MergeSemantics(
      child: CheckboxListTile(
        key: Key('tpl-input-${widget.fieldKey}'),
        focusNode: widget.focusNode,
        contentPadding: EdgeInsets.zero,
        controlAffinity: ListTileControlAffinity.leading,
        value: on,
        title: Text(widget.field.label),
        onChanged: (bool? v) =>
            widget.onChanged((v ?? false) ? 'true' : 'false'),
      ),
    );
  }
}

class _Picker extends StatelessWidget {
  const _Picker({
    required this.pickerKey,
    required this.focusNode,
    required this.text,
    required this.placeholder,
    required this.icon,
    required this.hasError,
    required this.semanticLabel,
    required this.onTap,
  });

  final Key pickerKey;
  final FocusNode focusNode;
  final String text;
  final String placeholder;
  final IconData icon;
  final bool hasError;
  final String semanticLabel;
  final Future<void> Function() onTap;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final Color border = hasError
        ? AppSurfaces.formError
        : AppSemanticColors.borderStrong;
    return Semantics(
      button: true,
      label: semanticLabel,
      excludeSemantics: true,
      child: InkWell(
        key: pickerKey,
        focusNode: focusNode,
        borderRadius: BorderRadius.circular(AppRadius.field),
        onTap: () => onTap(),
        child: Container(
          constraints: const BoxConstraints(
            minHeight: AppSizing.minTouchTarget,
          ),
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.md,
            vertical: AppSpacing.sm,
          ),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(AppRadius.field),
            border: Border.all(color: border, width: hasError ? 2 : 1),
          ),
          child: Row(
            children: <Widget>[
              Expanded(
                child: Text(
                  text.isEmpty ? placeholder : text,
                  style: theme.textTheme.bodyLarge?.copyWith(
                    color: text.isEmpty
                        ? AppSemanticColors.textSecondary
                        : AppPalette.navy,
                  ),
                ),
              ),
              Icon(icon, color: AppPalette.navy),
            ],
          ),
        ),
      ),
    );
  }
}

/// A bottom-sheet picker; searchable past 8 options, with "Or type custom" when allowed.
Future<String?> _showOptionSheet(
  BuildContext context,
  TField f,
  String current,
) {
  return showModalBottomSheet<String>(
    context: context,
    useRootNavigator: true,
    useSafeArea: true,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (BuildContext sheet) => _OptionSheet(field: f, current: current),
  );
}

class _OptionSheet extends StatefulWidget {
  const _OptionSheet({required this.field, required this.current});
  final TField field;
  final String current;

  @override
  State<_OptionSheet> createState() => _OptionSheetState();
}

class _OptionSheetState extends State<_OptionSheet> {
  AppL10n get l10n => context.l10n;

  String _query = '';
  late final TextEditingController _custom = TextEditingController(
    text: widget.field.options.contains(widget.current) ? '' : widget.current,
  );

  @override
  void dispose() {
    _custom.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final TField f = widget.field;
    final List<String> options = <String>[
      for (final String o in f.options)
        if (_query.isEmpty ||
            optionLabel(l10n, f, o).toLowerCase().contains(_query.toLowerCase()))
          o,
    ];
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: ConstrainedBox(
        constraints: BoxConstraints(
          maxHeight: MediaQuery.sizeOf(context).height * 0.8,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
              child: Text(
                f.label,
                style: theme.textTheme.titleLarge?.copyWith(
                  color: AppPalette.navy,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
            if (f.options.length > 8)
              Padding(
                padding: const EdgeInsets.all(AppSpacing.md),
                child: TextField(
                  key: const Key('tpl-option-search'),
                  onChanged: (String s) => setState(() => _query = s),
                  decoration: InputDecoration(
                    hintText: TemplatesStrings.searchOptions(l10n),
                    prefixIcon: const Icon(Icons.search),
                  ),
                ),
              ),
            Flexible(
              child: ListView(
                shrinkWrap: true,
                children: <Widget>[
                  for (final String o in options)
                    ListTile(
                      key: Key('tpl-option-$o'),
                      minTileHeight: AppSizing.minTouchTarget,
                      title: Text(optionLabel(l10n, f, o)),
                      trailing: o == widget.current
                          ? const Icon(Icons.check, color: AppPalette.royalBlue)
                          : null,
                      onTap: () => Navigator.of(context).pop(o),
                    ),
                  if (f.allowOther)
                    Padding(
                      padding: const EdgeInsets.all(AppSpacing.md),
                      child: QFormField(
                        label: TemplatesStrings.typeCustom(l10n),
                        child: TextField(
                          key: const Key('tpl-option-custom'),
                          controller: _custom,
                          textInputAction: TextInputAction.done,
                          onSubmitted: (String v) {
                            if (v.trim().isNotEmpty) {
                              Navigator.of(context).pop(v.trim());
                            }
                          },
                          decoration: QFormField.decoration(
                            context,
                            hint: TemplatesStrings.customHint(l10n),
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
            if (f.allowOther)
              QStickyFooter(
                children: <Widget>[
                  FilledButton(
                    key: const Key('tpl-option-use-custom'),
                    onPressed: () {
                      final String v = _custom.text.trim();
                      if (v.isNotEmpty) Navigator.of(context).pop(v);
                    },
                    child: Text(TemplatesStrings.useCustom(l10n)),
                  ),
                ],
              ),
          ],
        ),
      ),
    );
  }
}
