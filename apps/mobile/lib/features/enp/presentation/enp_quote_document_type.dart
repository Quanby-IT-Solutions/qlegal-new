import 'package:flutter/material.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/q_readable_width.dart';

// Keep aligned with web document-instrument-options.ts and LEGAL_TEMPLATES.
// l10n-exempt-start: wire values sent to the server and mirrored from web; the label is quoteInstrumentLabel below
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

/// The picker label for a document type (PAL-131).
///
/// The English name is the value sent to the server and mirrored from web, so it stays the
/// key; only the words the user reads come from the catalogue. A name with no entry (one
/// the server added) shows as itself rather than as nothing.
String quoteInstrumentLabel(AppL10n l10n, String name) => switch (name) {
  'Affidavit of Loss' => l10n.enpQuoteInstrAffidavitOfLoss,
  'Affidavit of Discrepancy' => l10n.enpQuoteInstrAffidavitOfDiscrepancy,
  'Affidavit of Name Discrepancy (Stocks)' =>
    l10n.enpQuoteInstrAffidavitOfNameDiscrepancyStocks,
  'Judicial Affidavit (Affirmation or Oath)' =>
    l10n.enpQuoteInstrJudicialAffidavitAffirmationOrOath,
  'Affidavit of Undertaking (LUC Form No. 2)' =>
    l10n.enpQuoteInstrAffidavitOfUndertakingLucForm,
  'Affidavit of Undertaking with Minor' =>
    l10n.enpQuoteInstrAffidavitOfUndertakingWithMinor,
  'Affidavit of Undertaking to Submit PSA Copy of Birth/Marriage Certificate' =>
    l10n.enpQuoteInstrAffidavitOfUndertakingToSubmit,
  'Omnibus Sworn Statement' => l10n.enpQuoteInstrOmnibusSwornStatement,
  'Copy Certification' => l10n.enpQuoteInstrCopyCertification,
  'Verification and Certification Against Forum Shopping' =>
    l10n.enpQuoteInstrVerificationAndCertificationAgainstForum,
  'Petition for Voluntary Confinement for Treatment' =>
    l10n.enpQuoteInstrPetitionForVoluntaryConfinementFor,
  'GSIS Board of Trustees Petition' =>
    l10n.enpQuoteInstrGsisBoardOfTrusteesPetition,
  'Sworn Statement of Assets, Liabilities and Net Worth' =>
    l10n.enpQuoteInstrSwornStatementOfAssetsLiabilities,
  'Affidavit of Desistance' => l10n.enpQuoteInstrAffidavitOfDesistance,
  'Deed of Absolute Sale' => l10n.enpQuoteInstrDeedOfAbsoluteSale,
  'Special Power of Attorney' => l10n.enpQuoteInstrSpecialPowerOfAttorney,
  'Deed of Donation' => l10n.enpQuoteInstrDeedOfDonation,
  'Contract of Lease' => l10n.enpQuoteInstrContractOfLease,
  'Real Estate Mortgage' => l10n.enpQuoteInstrRealEstateMortgage,
  'Contract of Services' => l10n.enpQuoteInstrContractOfServices,
  'General Power of Attorney' => l10n.enpQuoteInstrGeneralPowerOfAttorney,
  _ => name,
};
// l10n-exempt-end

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
  Widget build(BuildContext context) => QReadableWidth(
    child: FormField<String>(
      key: ValueKey(value),
      initialValue: value,
      validator: (v) => v == null || !options.containsKey(v)
          ? context.l10n.enpQuoteSelectDocumentType
          : null,
      builder: (field) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(context.l10n.enpQuoteDocTypeLabel),
          const SizedBox(height: AppSpacing.xs),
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
                Expanded(
                  child: Text(
                    options[value] ?? context.l10n.enpQuoteDocTypeSelect,
                  ),
                ),
                const SizedBox(width: AppSpacing.xs),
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
      insetPadding: const EdgeInsets.all(AppSpacing.md),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 520, maxHeight: 560),
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.md),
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
              const SizedBox(height: AppSpacing.xs),
              Flexible(
                child: matches.isEmpty
                    ? Padding(
                        padding: const EdgeInsets.all(AppSpacing.md),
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
