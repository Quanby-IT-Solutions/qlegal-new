import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/shared/widgets/widgets.dart';

EdgeInsets _pagePadding(BuildContext context) => AppLayout.pagePadding.copyWith(
  bottom: AppSpacing.xxl + MediaQuery.paddingOf(context).bottom,
);

class RequestActStep extends StatefulWidget {
  const RequestActStep({
    super.key,
    required this.onChosen,
    required this.onContinue,
    this.selected,
  });

  final void Function(NotarialAct act) onChosen;

  /// Moves on once something is chosen. Separate from [onChosen] because picking a card
  /// is reversible and continuing is not.
  final VoidCallback onContinue;

  /// The act already on the draft, so returning to this step shows what was picked.
  final NotarialAct? selected;

  /// A second channel for each act, never the only one (SF-07, DES-27).
  static String iconFor(NotarialAct act) => switch (act) {
    NotarialAct.acknowledgment => QIcons.signedDocument,
    NotarialAct.jurat => QIcons.signature,
    NotarialAct.oathAffirmation => QIcons.consent,
    NotarialAct.copyCertification => QIcons.documents,
    NotarialAct.signatureWitnessing => QIcons.inviteSigner,
  };

  @override
  State<RequestActStep> createState() => _RequestActStepState();
}

class _RequestActStepState extends State<RequestActStep> {
  bool _comparing = false;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return SingleChildScrollView(
      key: const Key('request-act-scroll'),
      padding: _pagePadding(context),
      child: QReadableWidth(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(
              l10n.reqEyebrow.toUpperCase(),
              style: theme.extension<QTypography>()!.eyebrow.copyWith(
                color: theme.colorScheme.primary,
              ),
            ),
            const SizedBox(height: AppSpacing.xxs),
            Text(l10n.reqActTitle, style: theme.textTheme.displaySmall),
            const SizedBox(height: AppSpacing.xxs),
            Text(
              l10n.reqActIntro,
              style: theme.textTheme.bodyLarge?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: AppSpacing.xs),
            Align(
              alignment: Alignment.centerLeft,
              child: QTapTarget(
                child: TextButton.icon(
                  onPressed: () => setState(() => _comparing = !_comparing),
                  icon: QIcon(
                    _comparing ? QIcons.next : QIcons.help,
                    size: AppSizing.iconSm,
                  ),
                  label: Text(l10n.reqActCompare),
                ),
              ),
            ),
            const SizedBox(height: AppSpacing.xxs),
            for (final NotarialAct act in NotarialAct.values)
              Padding(
                padding: const EdgeInsets.only(
                  bottom: AppSizing.minNeighbourSpacing,
                ),
                child: QJourneyRow(
                  key: Key('request-act-option-${act.name}'),
                  icon: RequestActStep.iconFor(act),
                  title: act.labelOf(l10n),
                  detail: _comparing
                      ? '${act.explanationOf(l10n)}\n${act.differenceOf(l10n)}'
                      : act.explanationOf(l10n),
                  selected: widget.selected == act,
                  onTap: () => widget.onChosen(act),
                ),
              ),
            const SizedBox(height: AppSpacing.xs),
            QButton.primary(
              key: const Key('request-act-continue'),
              label: l10n.commonContinue,
              icon: Icons.arrow_forward,
              iconAlignment: IconAlignment.end,
              fullWidth: true,
              onPressed: widget.selected == null ? null : widget.onContinue,
              // SF-08: unavailable until there is something to continue with, and it
              // says which.
              disabledReason: widget.selected == null ? l10n.reqActIntro : null,
              analyticsAction: 'request_act_chosen',
            ),
          ],
        ),
      ),
    );
  }
}

class RequestModeStep extends StatelessWidget {
  const RequestModeStep({
    super.key,
    required this.onChosen,
    required this.onContinue,
    this.selected,
  });

  final void Function(SessionMode mode) onChosen;

  /// Moves on once something is chosen. Separate from [onChosen] because picking a card
  /// is reversible and continuing is not.
  final VoidCallback onContinue;

  /// The mode already on the draft, so returning to this step shows what was picked.
  final SessionMode? selected;

  /// A second channel for each mode, never the only one (SF-07, DES-27).
  static String iconFor(SessionMode mode) => switch (mode) {
    SessionMode.remote => QIcons.videoSession,
    SessionMode.inPerson => QIcons.appointment,
    SessionMode.hybrid => QIcons.trackStatus,
  };

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return SingleChildScrollView(
      key: const Key('request-mode-scroll'),
      padding: _pagePadding(context),
      child: QReadableWidth(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(
              l10n.reqEyebrow.toUpperCase(),
              style: Theme.of(context)
                  .extension<QTypography>()!
                  .eyebrow
                  .copyWith(color: Theme.of(context).colorScheme.primary),
            ),
            const SizedBox(height: AppSpacing.xxs),
            Text(
              l10n.reqModeTitle,
              style: Theme.of(context).textTheme.displaySmall,
            ),
            const SizedBox(height: AppSpacing.xxs),
            Text(
              l10n.reqModeIntro,
              style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            for (final SessionMode mode in SessionMode.values)
              Padding(
                padding: const EdgeInsets.only(
                  bottom: AppSizing.minNeighbourSpacing,
                ),
                child: QJourneyRow(
                  key: Key('request-mode-option-${mode.name}'),
                  icon: RequestModeStep.iconFor(mode),
                  title: mode.labelOf(l10n),
                  detail: mode.explanationOf(l10n),
                  selected: selected == mode,
                  onTap: () => onChosen(mode),
                ),
              ),
            const SizedBox(height: AppSpacing.xs),
            // What the next step answers, said before the user commits to a mode whose
            // availability this screen cannot promise.
            QCard(
              tone: QCardTone.tinted,
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  QIcon(
                    QIcons.information,
                    color: Theme.of(context).colorScheme.primary,
                  ),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(
                    child: Text(
                      l10n.reqModeNextStep,
                      style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                        color: Theme.of(context).colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            QButton.primary(
              key: const Key('request-mode-continue'),
              label: l10n.commonContinue,
              icon: Icons.arrow_forward,
              iconAlignment: IconAlignment.end,
              fullWidth: true,
              onPressed: selected == null ? null : onContinue,
              // SF-08: unavailable until there is something to continue with, and it
              // says which.
              disabledReason: selected == null ? l10n.reqModeIntro : null,
              analyticsAction: 'request_mode_chosen',
            ),
          ],
        ),
      ),
    );
  }
}
