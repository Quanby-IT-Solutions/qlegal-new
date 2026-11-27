import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// What the client is here for (REQ-1, NPR-2).
///
/// **The first question, because it changes the ones after it.** A consultation needs no
/// document and runs only as a video session, so asking later would mean telling someone to
/// attach a file they do not need, then withdrawing the instruction. Web asks the same two
/// on one long form, where order costs nothing; a stepper has to put it first.
///
/// Nothing is selected until the client taps: [selected] is null for a fresh draft, and
/// Continue stays unavailable until it is not, so a default never answers for them.
class RequestPurposeStep extends StatelessWidget {
  const RequestPurposeStep({
    super.key,
    required this.onChosen,
    required this.onContinue,
    this.selected,
  });

  final void Function(AppointmentPurpose purpose) onChosen;

  /// Moves on once something is chosen. Separate from [onChosen] because picking a card is
  /// reversible and continuing is not — the same split the mode step uses.
  final VoidCallback onContinue;

  final AppointmentPurpose? selected;

  static String iconFor(AppointmentPurpose purpose) => switch (purpose) {
    AppointmentPurpose.notarization => QIcons.notary,
    AppointmentPurpose.consultation => QIcons.lawyer,
  };

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return SingleChildScrollView(
      key: const Key('request-purpose-scroll'),
      padding: AppLayout.pagePadding.copyWith(
        bottom: AppSpacing.xxl + MediaQuery.paddingOf(context).bottom,
      ),
      child: QReadableWidth(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(
              // **Not `reqEyebrow`** ("New notarization request"): on this step the user
              // has not said it is a notarisation, and the eyebrow would be answering for
              // them (NPR-2).
              l10n.reqEyebrowNeutral,
              style: theme.textTheme.labelLarge?.copyWith(
                color: theme.colorScheme.primary,
              ),
            ),
            const SizedBox(height: AppSpacing.xxs),
            Semantics(
              header: true,
              child: Text(
                l10n.reqPurposeTitle,
                style: theme.textTheme.displaySmall,
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            for (final AppointmentPurpose purpose in AppointmentPurpose.values)
              Padding(
                padding: const EdgeInsets.only(
                  bottom: AppSizing.minNeighbourSpacing,
                ),
                child: QJourneyRow(
                  key: Key('request-purpose-option-${purpose.name}'),
                  icon: iconFor(purpose),
                  title: purpose.labelOf(l10n),
                  detail: purpose.descriptionOf(l10n),
                  selected: selected == purpose,
                  onTap: () => onChosen(purpose),
                ),
              ),
            const SizedBox(height: AppSpacing.sm),
            QButton.primary(
              key: const Key('request-purpose-continue'),
              label: l10n.commonContinue,
              icon: Icons.arrow_forward,
              iconAlignment: IconAlignment.end,
              fullWidth: true,
              onPressed: selected == null ? null : onContinue,
              // SF-08: unavailable until there is something to continue with, and it says
              // which — the same shape as the mode step's own disabled reason.
              disabledReason: selected == null ? l10n.reqPurposeChoose : null,
              analyticsAction: 'request_purpose_chosen',
            ),
          ],
        ),
      ),
    );
  }
}
