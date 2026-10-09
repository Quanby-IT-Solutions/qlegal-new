import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/presentation/widgets/consultation_length_picker.dart';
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
              l10n.reqEyebrow,
              style: theme.textTheme.labelLarge?.copyWith(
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
    required this.onRecordingChanged,
    this.selected,
    this.recordingRequested,
    this.purpose = AppointmentPurpose.notarization,
    this.consultationDurationMinutes,
    this.onConsultationDurationChanged,
    this.consultationAt,
    this.onConsultationAtChanged,
  });

  final void Function(SessionMode mode) onChosen;

  /// Moves on once something is chosen. Separate from [onChosen] because picking a card
  /// is reversible and continuing is not.
  final VoidCallback onContinue;

  /// The mode already on the draft, so returning to this step shows what was picked.
  final SessionMode? selected;

  /// The client's answer to the REN recording question, or null if they have not answered.
  ///
  /// **The question the wizard never asked** (NPR-1). `isComplete(RequestStep.mode)`
  /// requires a non-null answer for any video mode, and nothing on any screen wrote one —
  /// so choosing Online left the draft permanently unready and Send request was disabled
  /// forever, with a disabled reason naming a step this wizard does not have. The same
  /// shape as `bookingDocumentIds` before `WN-170`: read by a guard, written by nothing.
  ///
  /// Shown only for a mode that is a video meeting, which is web's own
  /// `shouldNudgeRenRecordingPreference` rule, and drawn unchecked when unanswered — web
  /// starts its checkbox at `false` too. Continuing records the answer either way, so
  /// "left alone" becomes a declined recording the client was shown rather than a null
  /// nobody asked about.
  final bool? recordingRequested;

  final ValueChanged<bool> onRecordingChanged;

  /// What is being booked (NPR-2). A consultation offers one mode and asks a question a
  /// notarisation does not: how long.
  final AppointmentPurpose purpose;

  /// The chosen length, or null until the picker writes one.
  final int? consultationDurationMinutes;

  /// Null for a notarisation, where the ENP sets the duration at quote time.
  final ValueChanged<int>? onConsultationDurationChanged;

  /// When the client would like the consultation, or null until they choose (`WN-288`).
  final DateTime? consultationAt;

  /// Null for a notarisation: the ENP proposes the time at quote time, and the create
  /// contract asks for one only on a consultation.
  final ValueChanged<DateTime>? onConsultationAtChanged;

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
              // A consultation is not a notarisation request, and the eyebrow must not
              // say it is (NPR-2).
              purpose == AppointmentPurpose.consultation
                  ? l10n.reqEyebrowNeutral
                  : l10n.reqEyebrow,
              style: Theme.of(context).textTheme.labelLarge?.copyWith(
                color: Theme.of(context).colorScheme.primary,
              ),
            ),
            const SizedBox(height: AppSpacing.xxs),
            Text(
              l10n.reqModeTitle,
              style: Theme.of(context).textTheme.displaySmall,
            ),
            const SizedBox(height: AppSpacing.xxs),
            Text(
              purpose == AppointmentPurpose.consultation
                  ? l10n.reqModeIntroConsultation
                  : l10n.reqModeIntro,
              style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            // **`principalSelectable`, not `values`** (NPR-1). Hybrid is a real server
            // mode an ENP may run, but it is not a booking choice on either surface — and
            // `isComplete` refuses it, so offering "Either" here handed the client a third
            // option that silently made their request unsendable. The domain comment on
            // `principalSelectable` names this exact loop as the cause.
            // **The purpose decides the list** (NPR-2). `reviewSessionModesForPurpose`
            // allows remote alone for a consultation; drawing In person as well would
            // offer a booking no lawyer can accept.
            for (final SessionMode mode in purpose.selectableModes)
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
            if (purpose == AppointmentPurpose.consultation) ...<Widget>[
              const SizedBox(height: AppSpacing.xxs),
              Text(
                l10n.reqPurposeConsultationRemoteOnly,
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                ),
              ),
              if (onConsultationDurationChanged
                  case final ValueChanged<int> set) ...<Widget>[
                const SizedBox(height: AppSpacing.sm),
                ConsultationLengthPicker(
                  key: const Key('request-consultation-length'),
                  selectedMinutes:
                      consultationDurationMinutes ??
                      ConsultationDuration.defaultMinutes,
                  onChanged: set,
                ),
              ],
              // **When**, which the wizard never asked (`WN-288`). The create contract
              // refuses a consultation without exactly one future requested time, so a
              // booking made from the phone was a 400 the moment the client pressed Send.
              if (onConsultationAtChanged
                  case final ValueChanged<DateTime> pick)
                _ConsultationTimeField(value: consultationAt, onChanged: pick),
            ],
            // Only where there is a video meeting to record, and never for a
            // consultation, which is not recorded (CON-3).
            if (purpose.asksRecordingFor(selected)) ...<Widget>[
              const SizedBox(height: AppSpacing.xs),
              _RecordingChoice(
                value: recordingRequested ?? false,
                onChanged: onRecordingChanged,
              ),
            ],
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
                      purpose == AppointmentPurpose.consultation
                          ? l10n.reqModeNextStepConsultation
                          : l10n.reqModeNextStep,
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
              // A consultation's reason names its own step (CON-DEV-16): this said
              // "how you want the notarization to happen" on a consultation.
              disabledReason: selected == null
                  ? (purpose == AppointmentPurpose.consultation
                        ? l10n.reqModeNeededConsultation
                        : l10n.reqModeIntro)
                  : null,
              analyticsAction: 'request_mode_chosen',
            ),
          ],
        ),
      ),
    );
  }
}

/// The REN recording preference (NPR-1).
///
/// A checkbox rather than a switch, and the same composition `identity_intro_screen.dart`
/// uses for consent: the whole row is the target (SF-10) and the label is the accessible
/// name, so a screen reader announces what is being agreed to rather than "checkbox,
/// unchecked".
///
/// **Unchecked is the honest default.** Checking it commits the client to sharing their
/// screen during the call; the notary's own recording is required by law and happens
/// regardless, which the body says so an empty box cannot be read as an unrecorded
/// session.
class _RecordingChoice extends StatelessWidget {
  const _RecordingChoice({required this.value, required this.onChanged});

  final bool value;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return Semantics(
      checked: value,
      label: '${l10n.reqModeRecordingLabel}. ${l10n.reqModeRecordingBody}',
      onTap: () => onChanged(!value),
      excludeSemantics: true,
      child: QCard(
        tone: QCardTone.tinted,
        child: QTapTarget(
          child: InkWell(
            key: const Key('request-mode-recording'),
            onTap: () => onChanged(!value),
            borderRadius: AppRadius.mdAll,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Checkbox(
                  value: value,
                  onChanged: (bool? next) => onChanged(next ?? false),
                ),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      Text(
                        l10n.reqModeRecordingLabel,
                        style: theme.textTheme.titleSmall,
                      ),
                      const SizedBox(height: AppSpacing.xxs),
                      Text(
                        l10n.reqModeRecordingBody,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// The client's requested consultation time (`WN-288`).
///
/// **The same two pickers the lawyer's quote sheet uses**, so the two ends of the same
/// booking ask the question the same way: a date, then a time, behind one control that
/// states what has been chosen. A time already past is refused here rather than at the
/// server, which answers "Choose a date and time for your consultation." in words about
/// the field rather than about the moment.
class _ConsultationTimeField extends StatelessWidget {
  const _ConsultationTimeField({required this.value, required this.onChanged});

  final DateTime? value;
  final ValueChanged<DateTime> onChanged;

  Future<void> _pick(BuildContext context) async {
    final DateTime now = DateTime.now();
    final DateTime seed = value ?? now.add(const Duration(days: 1));
    final DateTime? day = await showDatePicker(
      context: context,
      initialDate: seed.isAfter(now) ? seed : now,
      firstDate: DateTime(now.year, now.month, now.day),
      lastDate: DateTime(now.year + 2),
    );
    if (day == null || !context.mounted) return;
    final TimeOfDay? time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(seed),
    );
    if (time == null) return;
    onChanged(DateTime(day.year, day.month, day.day, time.hour, time.minute));
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final DateTime? at = value;
    final bool isPast = at != null && !at.isAfter(DateTime.now());

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        const SizedBox(height: AppSpacing.sm),
        Text(l10n.reqConsultationWhenLabel, style: theme.textTheme.titleSmall),
        const SizedBox(height: AppSpacing.xs),
        QTapTarget(
          child: OutlinedButton.icon(
            key: const Key('request-consultation-time'),
            icon: const Icon(Icons.schedule),
            onPressed: () => _pick(context),
            label: Text(
              at == null
                  ? l10n.reqConsultationChooseTime
                  : PhFormats.dateTime(at),
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.xxs),
        Text(
          isPast ? l10n.reqConsultationTimePast : l10n.reqConsultationTimeHint,
          style: theme.textTheme.bodySmall?.copyWith(
            color: isPast
                ? theme.colorScheme.error
                : theme.colorScheme.onSurfaceVariant,
          ),
        ),
      ],
    );
  }
}
