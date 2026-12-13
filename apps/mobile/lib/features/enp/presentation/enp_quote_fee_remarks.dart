import 'package:flutter/material.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';

/// `FEE_REMARKS_MAX_LENGTH` in the contracts' `appointments.schema.ts`.
const feeRemarksMaxLength = 500;

/// What a consultation's second and later documents are told when the lawyer's fee sits on
/// the first (SHIP-16, PAL-170).
///
/// The phone puts a consultation's whole fee on the first document and ₱0 on the rest
/// (CON-6), but the server asks for remarks on **every** line whose fee is ₱0
/// (`assertQuoteFeeRemarks`), including those. This is stored data that the web shows on
/// the notarial book row, in English like the web's own presets, so it is a constant
/// rather than a string that would change with the phone's language.
// l10n-exempt-start: stored data the web shows on the notarial book row, in English like
// the web's own presets; translating it would store one reason in several languages.
const consultationIncludedRemark = 'Included in the consultation fee.';

/// `NOTARIAL_FEE_REASON_OPTIONS` in the contracts: the stored value and its label. The
/// free text field is the web's "Other"; the bare word is refused.
const notarialFeeReasonOptions = <(String value, String label)>[
  ('Standard Rate', 'Standard Rate'),
  ('Discounted Rate', 'Discounted Rate'),
  ('Pro bono or legal aid', 'Pro bono or legal aid'),
  ('Professional or family courtesy', 'Professional or family courtesy'),
  ('Re-notarization after the notary’s own error', 'Re-notarization'),
];
const _bareOther = 'Other';
// l10n-exempt-end

/// Whether [value] satisfies `validateNotarialFeeRemarks`: not blank, not a bare "Other".
bool isFeeRemarkComplete(String value) {
  final trimmed = value.trim();
  return trimmed.isNotEmpty && trimmed != _bareOther;
}

/// The rate or reason a fee owes the notarial book. Every notarization line asks for one,
/// charged or ₱0 (`assertQuoteFeeRemarks`); the chips fill the field, and the field stays
/// free text up to the server's 500.
class EnpQuoteFeeRemarks extends StatelessWidget {
  const EnpQuoteFeeRemarks({
    super.key,
    required this.controller,
    required this.enabled,
    required this.onChanged,
  });

  /// The chip's padding, label padding and border around its label.
  static const double _chipChrome = 48;

  final TextEditingController controller;
  final bool enabled;
  final VoidCallback onChanged;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: AppSpacing.sm,
      children: [
        Text(
          l10n.enpQuoteFeeRemarksHelp,
          style: Theme.of(context).textTheme.bodySmall,
        ),
        MediaQuery.withClampedTextScaling(
          maxScaleFactor: AppSizing.maxFixedTextScale,
          child: TextFormField(
            controller: controller,
            enabled: enabled,
            maxLength: feeRemarksMaxLength,
            minLines: 1,
            maxLines: 3,
            onChanged: (_) => onChanged(),
            decoration: InputDecoration(
              labelText: l10n.enpQuoteFeeRemarksLabel,
            ),
            validator: (v) {
              if (v?.trim().isEmpty ?? true) {
                return l10n.enpQuoteFeeRemarksRequired;
              }
              return isFeeRemarkComplete(v!)
                  ? null
                  : l10n.enpQuoteFeeRemarksOther;
            },
          ),
        ),
        // A chip gives its label all the width it asks for and fades what does not
        // fit, which cut a long reason mid-word (MQA-10 F3). Capping the label at
        // the row's width, less the chip's own padding, makes a long reason wrap.
        LayoutBuilder(
          builder: (context, constraints) => Wrap(
            spacing: AppSpacing.sm,
            runSpacing: AppSpacing.xs,
            children: [
              for (final (value, label) in notarialFeeReasonOptions)
                ActionChip(
                  label: ConstrainedBox(
                    constraints: BoxConstraints(
                      maxWidth: constraints.maxWidth - _chipChrome,
                    ),
                    // The chip's text style says one line; a long reason takes two at
                    // normal size and three at 200% text.
                    child: Text(label, maxLines: 4, softWrap: true),
                  ),
                  onPressed: enabled
                      ? () {
                          controller.text = value;
                          onChanged();
                        }
                      : null,
                ),
            ],
          ),
        ),
      ],
    );
  }
}
