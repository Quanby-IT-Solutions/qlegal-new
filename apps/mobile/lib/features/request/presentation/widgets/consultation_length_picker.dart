import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// How long the consultation runs, and what that costs (NPR-2, FR-REQ-05).
///
/// **The price is on every option, not only on the total.** The length *is* the price —
/// ₱50 per 30 minutes — so a picker that showed only durations would ask the user to
/// choose a figure they cannot see. Web's select puts the amount on each row for the same
/// reason; rows rather than a dropdown here because a sheet of six options is one tap on a
/// phone and a dropdown is two (SF-10).
class ConsultationLengthPicker extends StatelessWidget {
  const ConsultationLengthPicker({
    super.key,
    required this.selectedMinutes,
    required this.onChanged,
  });

  final int selectedMinutes;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Semantics(
          header: true,
          child: Text(
            l10n.reqConsultationLengthTitle,
            style: theme.textTheme.titleMedium,
          ),
        ),
        const SizedBox(height: AppSpacing.xxs),
        Text(
          l10n.reqConsultationLengthRate(
            PhFormats.currency(ConsultationDuration.ratePhpPerStep),
          ),
          style: theme.textTheme.bodySmall?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
        const SizedBox(height: AppSpacing.xs),
        for (final int minutes in ConsultationDuration.options)
          Padding(
            padding: const EdgeInsets.only(
              bottom: AppSizing.minNeighbourSpacing,
            ),
            child: QJourneyRow(
              key: Key('request-consultation-length-$minutes'),
              icon: QIcons.clock,
              title: ConsultationDuration.labelOf(l10n, minutes),
              // The amount is the second half of the same answer, so it is on the row
              // rather than in a summary the user has to scroll to.
              detail: PhFormats.currency(
                ConsultationDuration.feePhpFor(minutes),
              ),
              selected: minutes == selectedMinutes,
              onTap: () => onChanged(minutes),
            ),
          ),
      ],
    );
  }
}
