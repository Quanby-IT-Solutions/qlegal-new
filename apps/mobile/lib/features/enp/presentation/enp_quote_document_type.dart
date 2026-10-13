import 'package:flutter/material.dart';
import 'package:mobile/core/l10n/l10n.dart';

// Keep aligned with web document-instrument-options.ts and LEGAL_TEMPLATES.
const quoteInstrumentTypes = <String>[
  'Affidavit of Loss',
  'Affidavit of Discrepancy',
  'Affidavit of Name Discrepancy (Stocks)',
  'Judicial Affidavit (Affirmation or Oath)',
  'Affidavit of Undertaking (LUC Form No. 2)',
  'Affidavit of Undertaking with Minor',
  'Affidavit of Undertaking to Submit PSA Copy of Birth/Marriage Certificate',
  'Omnibus Sworn Statement',
  'Copy Certification',
  'Verification and Certification Against Forum Shopping',
  'Petition for Voluntary Confinement for Treatment',
  'GSIS Board of Trustees Petition',
  'Sworn Statement of Assets, Liabilities and Net Worth',
  'Affidavit of Desistance',
  'Deed of Absolute Sale',
  'Special Power of Attorney',
  'Deed of Donation',
  'Contract of Lease',
  'Real Estate Mortgage',
  'Contract of Services',
  'General Power of Attorney',
];
const quoteOtherInstrument = '__other__';

/// Searchable document-type dropdown, shared by catalog and instrument choices.
class EnpQuoteDocumentType extends StatelessWidget {
  const EnpQuoteDocumentType({
    super.key,
    required this.value,
    required this.options,
    required this.onChanged,
    this.enabled = true,
  });
  final String? value;
  final Map<String, String> options;
  final ValueChanged<String> onChanged;
  final bool enabled;

  @override
  Widget build(BuildContext context) => FormField<String>(
    key: ValueKey(value),
    initialValue: value,
    validator: (v) =>
        v == null || !options.containsKey(v) ? 'Select a document type' : null,
    builder: (field) => Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(context.l10n.enpQuoteDocTypeLabel),
        const SizedBox(height: 8),
        OutlinedButton(
          onPressed: !enabled
              ? null
              : () async {
                  final selected = await showDialog<String>(
                    context: context,
                    builder: (_) =>
                        _TypePicker(options: options, selected: value),
                  );
                  if (selected != null) {
                    field.didChange(selected);
                    onChanged(selected);
                  }
                },
          child: Row(
            children: [
              Expanded(child: Text(options[value] ?? context.l10n.enpQuoteDocTypeSelect)),
              const SizedBox(width: 8),
              const Icon(Icons.unfold_more),
            ],
          ),
        ),
        if (field.hasError)
          Text(
            field.errorText!,
            style: TextStyle(color: Theme.of(context).colorScheme.error),
          ),
      ],
    ),
  );
}

class _TypePicker extends StatefulWidget {
  const _TypePicker({required this.options, required this.selected});
  final Map<String, String> options;
  final String? selected;
  @override
  State<_TypePicker> createState() => _TypePickerState();
}

class _TypePickerState extends State<_TypePicker> {
  String _search = '';
  @override
  Widget build(BuildContext context) {
    final matches = widget.options.entries
        .where((e) => e.value.toLowerCase().contains(_search))
        .toList();
    return Dialog(
      insetPadding: const EdgeInsets.all(16),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 520, maxHeight: 560),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                children: [
                  Expanded(child: Text(context.l10n.enpQuoteDocTypeSelect)),
                  IconButton(
                    tooltip: context.l10n.enpQuoteDocTypeClose,
                    onPressed: () => Navigator.pop(context),
                    icon: const Icon(Icons.close),
                  ),
                ],
              ),
              TextField(
                decoration: InputDecoration(
                  hintText: context.l10n.enpQuoteDocTypeSearchHint,
                  prefixIcon: const Icon(Icons.search),
                ),
                onChanged: (v) =>
                    setState(() => _search = v.trim().toLowerCase()),
              ),
              const SizedBox(height: 8),
              Flexible(
                child: matches.isEmpty
                    ? Padding(
                        padding: const EdgeInsets.all(16),
                        child: Text(context.l10n.enpQuoteDocTypeNoMatch),
                      )
                    : ListView.builder(
                        shrinkWrap: true,
                        itemCount: matches.length,
                        itemBuilder: (context, index) {
                          final option = matches[index];
                          return ListTile(
                            title: Text(option.value),
                            selected: option.key == widget.selected,
                            trailing: option.key == widget.selected
                                ? const Icon(Icons.check)
                                : null,
                            onTap: () => Navigator.pop(context, option.key),
                          );
                        },
                      ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
