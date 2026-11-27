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
// l10n-exempt-end

/// The remarks a ₱0 fee owes the notarial book (SHIP-16, PAL-170).
///
/// Shown only while the fee it belongs to is ₱0: the server refuses a ₱0 line without
/// remarks ("Enter remarks when the fee is ₱0.") and a consultation-only quote at ₱0
/// without `quoteFeeRemarks`. The web offers four preset reasons; the same four are chips
/// here that fill the field, and the field stays free text up to the server's 500.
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
    final reasons = <String>[
      l10n.enpQuoteFeeReasonProBono,
      l10n.enpQuoteFeeReasonRetainer,
      l10n.enpQuoteFeeReasonCourtesy,
      l10n.enpQuoteFeeReasonRenotarization,
    ];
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
            validator: (v) => (v?.trim().isEmpty ?? true)
                ? l10n.enpQuoteFeeRemarksRequired
                : null,
          ),
        ),
        // A chip gives its label all the width it asks for and fades what does not
        // fit, which cut the retainer reason mid-word (MQA-10 F3). Capping the label at
        // the row's width, less the chip's own padding, makes a long reason wrap.
        LayoutBuilder(
          builder: (context, constraints) => Wrap(
            spacing: AppSpacing.sm,
            runSpacing: AppSpacing.xs,
            children: [
              for (final reason in reasons)
                ActionChip(
                  label: ConstrainedBox(
                    constraints: BoxConstraints(
                      maxWidth: constraints.maxWidth - _chipChrome,
                    ),
                    // The chip's text style says one line; the longest reason takes two at
                    // normal size and three at 200% text.
                    child: Text(reason, maxLines: 4, softWrap: true),
                  ),
                  onPressed: enabled
                      ? () {
                          controller.text = reason;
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
