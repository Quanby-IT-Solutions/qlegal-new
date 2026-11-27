import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/widgets/consultation_acknowledgment.dart';
import 'package:mobile/features/request/presentation/widgets/request_choice_steps.dart';
import 'package:mobile/features/request/presentation/widgets/request_fee_card.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';
import 'package:mobile/shared/widgets/widgets.dart';

class RequestReviewStep extends StatelessWidget {
  const RequestReviewStep({
    super.key,
    required this.draft,
    required this.fee,
    required this.onConfirm,
    this.isSubmitting = false,
    this.onEdit,
    this.failure,
    this.onDisclaimerChanged,
  });

  final RequestDraft draft;
  final FeeBreakdown? fee;
  final VoidCallback? onConfirm;
  final bool isSubmitting;

  /// Returns to the step that set a line. Null where the host has no way back to one —
  /// the link is then not drawn rather than drawn dead.
  final void Function(RequestStep step)? onEdit;

  /// Why the last attempt to send did not work, in the shell's words (FND-6).
  ///
  /// **A refused submission used to look like nothing at all.** The host watches the
  /// submission controller for its *value*; on an error the value is null, so the wizard
  /// rebuilt on this step with `isSubmitting` back to false and no message anywhere. The
  /// user pressed Send, saw a spinner, and was returned to the same screen — which reads
  /// as a button that does nothing rather than a request that failed.
  ///
  /// The catalogue's own words for the mapped failure, title and all — the same record
  /// shape `delivery_route.dart` passes its notices as. Nothing here invents copy, and
  /// nothing here shows the server's sentence (FR-GEN-05).
  final ({String title, String body})? failure;

  /// Records the client's tick on the Online Consultation Disclaimer. Null leaves the box
  /// disabled, which is also what a host with no way to record it gets.
  final ValueChanged<bool>? onDisclaimerChanged;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final bool isConsultation =
        draft.effectivePurpose == AppointmentPurpose.consultation;
    // **The server refuses a consultation without the tick** (Sean, 10/13), so Send waits
    // for it and says why, rather than letting the request fail after the press.
    final bool needsDisclaimer =
        isConsultation && !draft.consultationDisclaimerAccepted;

    return QFormLayout(
      padding: AppLayout.pagePadding.copyWith(
        bottom: AppSpacing.xxl + MediaQuery.paddingOf(context).bottom,
      ),
      primaryAction: QButton.primary(
        key: const Key('request-review-action'),
        icon: Icons.arrow_forward,
        iconAlignment: IconAlignment.end,
        label: l10n.reqReviewSend,
        onPressed: isSubmitting || !draft.isReadyForReview || needsDisclaimer
            ? null
            : onConfirm,
        // **Names the step that is actually unfinished** (SF-08). This showed
        // `reqInstrumentIntro` — "Choose the closest one, so your notary knows what
        // they're being asked to do" — which is the document step's copy about instrument
        // types. On a permanently disabled Send it was worse than no message: it pointed
        // at a question this wizard does not ask, so the one clue on the screen led away
        // from the answer.
        disabledReason: !draft.isReadyForReview
            ? l10n.reqReviewIncomplete(draft.firstIncomplete.labelOf(l10n))
            : needsDisclaimer
            ? l10n.consultDisclaimerRequired
            : (isSubmitting || onConfirm == null)
            ? l10n.shellLoadingBody
            : null,
        analyticsAction: 'request_submitted',
      ),
      children: <Widget>[
        Text(
          draft.effectivePurpose == AppointmentPurpose.consultation
              ? l10n.reqEyebrowNeutral
              : l10n.reqEyebrow,
          style: theme.textTheme.labelLarge?.copyWith(
            color: theme.colorScheme.primary,
          ),
        ),
        const SizedBox(height: AppSpacing.xxs),
        Text(l10n.reqReviewTitle, style: theme.textTheme.displaySmall),
        const SizedBox(height: AppSpacing.xxs),
        Text(
          // "Available lawyers" is the pool's promise only (CON-22).
          !isConsultation
              ? l10n.reqReviewIntro
              : draft.hasChosenLawyer
              ? l10n.reqReviewIntroConsultationChosen(
                  l10n.reqLawyerName(draft.notaryName ?? ''),
                )
              : l10n.reqReviewIntroConsultation,
          style: theme.textTheme.bodyLarge?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
        KeyedSubtree(
          key: const Key('request-review-summary'),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              // **Only when it is not the default** (NPR-2). Every other row on this
              // screen already reads as a notarisation — the document, the notary, the
              // fee — so a row saying so adds a line without adding an answer. A
              // consultation is the departure, and says so.
              if (draft.effectivePurpose == AppointmentPurpose.consultation)
                _ReviewRow(
                  label: l10n.reqPurposeTitle,
                  step: RequestStep.purpose,
                  onEdit: onEdit,
                  value: draft.effectivePurpose.labelOf(l10n),
                  icon: QIcons.consent,
                ),
              // **Every document, one per line** (MUL-3), in the order they will be sent.
              _ReviewRow(
                label: draft.documents.length > 1
                    ? l10n.reqReviewDocuments
                    : l10n.reqReviewDocument,
                step: RequestStep.document,
                onEdit: onEdit,
                value: draft.documents.isEmpty
                    ? null
                    : <String>[
                        for (final (int i, RequestDocument d)
                            in draft.documents.indexed)
                          <String>[
                            d.title.trim().isEmpty
                                ? l10n.vidDocsUnnamed(i + 1)
                                : d.title,
                            // A document sent as several files books several (MUL-2):
                            // said on its own line, so the count below adds up.
                            if (d.fileObjectIds.length > 1)
                              l10n.reqReviewDocumentFiles(
                                d.fileObjectIds.length,
                              ),
                          ].join(' · '),
                      ].join('\n'),
                icon: QIcons.file,
              ),
              if (draft.effectivePurpose == AppointmentPurpose.consultation)
                _ReviewRow(
                  label: l10n.reqConsultationLengthTitle,
                  step: RequestStep.time,
                  onEdit: onEdit,
                  value: draft.consultationDurationMinutes == null
                      ? null
                      : ConsultationDuration.labelOf(
                          l10n,
                          draft.consultationDurationMinutes!,
                        ),
                  icon: QIcons.clock,
                ),
              _ReviewRow(
                label: l10n.reqReviewMode,
                // A consultation is remote only and has no mode step to go back to.
                step: isConsultation ? null : RequestStep.mode,
                onEdit: onEdit,
                value: draft.mode?.labelOf(l10n),
                // The mode step's own icon, so "In person" is not drawn as a video call.
                icon: RequestModeStep.iconFor(draft.mode ?? SessionMode.remote),
              ),
              _ReviewRow(
                label: isConsultation
                    ? l10n.reqReviewNotaryConsultation
                    : l10n.reqReviewNotary,
                step: isConsultation ? RequestStep.lawyer : null,
                onEdit: onEdit,
                value: isConsultation
                    ? (draft.hasChosenLawyer
                          ? l10n.reqLawyerName(draft.notaryName ?? '')
                          : l10n.reqLawyerAssignedTitle)
                    : (draft.notaryName ?? l10n.reqNotaryAssignedTitle),
                icon: QIcons.lawyer,
              ),
              // Only when the client picked any: the question is optional, and a row
              // saying "none" would read as something missing.
              if (isConsultation && draft.legalSpecializationsToSend.isNotEmpty)
                _ReviewRow(
                  key: const Key('request-review-legal-fields'),
                  label: l10n.reqReviewLegalFields,
                  step: RequestStep.document,
                  onEdit: onEdit,
                  value: draft.legalSpecializationsToSend.join(', '),
                  icon: QIcons.review,
                ),
              _ReviewRow(
                label: l10n.reqReviewWhen,
                // **Editable for a consultation, because a consultation is the one that
                // chose it** (`WN-288`). The step is null for a notarisation, where the
                // time is the ENP's at quote time and an Edit link would lead nowhere —
                // but the client picked this one on the mode step, and the row they are
                // asked to check it on has to be able to take them back to it.
                step: isConsultation ? RequestStep.time : null,
                onEdit: onEdit,
                value: draft.isOnDemand
                    ? l10n.reqScheduleOnDemand
                    : draft.scheduledAt == null
                    ? null
                    // Start to end for a consultation, whose length is chosen (CON-22).
                    : isConsultation &&
                          draft.consultationDurationMinutes != null
                    ? l10n.reqReviewWhenRange(
                        PhFormats.date(draft.scheduledAt!),
                        PhFormats.time(draft.scheduledAt!),
                        PhFormats.time(
                          draft.scheduledAt!.add(
                            Duration(
                              minutes: draft.consultationDurationMinutes!,
                            ),
                          ),
                        ),
                      )
                    : PhFormats.dateTime(draft.scheduledAt!),
                icon: QIcons.calendar,
              ),
              _ReviewRow(
                label: isConsultation
                    ? l10n.reqReviewPartiesConsultation
                    : l10n.reqReviewParties,
                onEdit: onEdit,
                value: <String>[
                  l10n.reqReviewYou,
                  ...draft.signers.map(
                    (AdditionalSigner signer) => signer.name,
                  ),
                ].join('\n'),
                icon: QIcons.inviteSigner,
              ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.lg),
        // **A consultation already has a price; a notarisation does not** (NPR-2).
        //
        // The length the client chose *is* the lawyer's fee — ₱50 per 30 minutes, the same
        // arithmetic the server runs into `quoteFeePhp` — so the figure can be shown
        // before any notary answers. A notarisation's fee is the ENP's to quote, which is
        // why that branch still says the estimate is unavailable rather than inventing one.
        //
        // **Labelled as the lawyer's fee, never as a total** (CON-2). The client pays that
        // fee plus payment processing and VAT; Qredits are the ENP's, not the client's
        // (product rule, 2026-10-06, `docs/integrations/con-2-consultation-price-display.md`).
        // The note under the figure names what is added, in the same card.
        if (draft.effectivePurpose == AppointmentPurpose.consultation &&
            draft.consultationDurationMinutes != null)
          QCard(
            key: const Key('request-review-consultation-fee'),
            tone: QCardTone.tinted,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                // One stop, label and amount (CON-DEV-15): TalkBack read "Lawyer's fee" and
                // "₱50.00" as two items, so the figure arrived without its name. The quote
                // screen already reads its lines this way.
                MergeSemantics(
                  child: Row(
                    children: <Widget>[
                      Expanded(
                        child: Text(
                          l10n.reqConsultationLawyerFee,
                          style: theme.textTheme.titleMedium,
                        ),
                      ),
                      Text(
                        PhFormats.currency(
                          ConsultationDuration.feePhpFor(
                            draft.consultationDurationMinutes!,
                          ),
                        ),
                        style: theme.textTheme.titleMedium,
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: AppSpacing.xxs),
                Text(
                  l10n.reqConsultationFeeNote,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          )
        else if (fee == null)
          QCard(
            key: const Key('request-review-fee-pending'),
            tone: QCardTone.tinted,
            child: Text(
              // **Per document, said before the quote** (MUL-3), and **counted the way
              // the server will count it** (MUL-2): one fee per stored file, so the
              // number here is the number of fees the quote will carry.
              draft.bookedDocumentCount > 1
                  ? l10n.reqReviewFeeBooks(draft.bookedDocumentCount)
                  : l10n.reqReviewFeeUnavailable,
              style: theme.textTheme.bodyLarge,
            ),
          )
        else
          RequestFeeCard(key: const Key('request-review-fee'), fee: fee!),
        // **On the review step, above Send** (Miguel, 10/14): the moment the client commits,
        // with every detail of what they are agreeing to on the same screen. Web puts it
        // under the time; the phone's time step is already the longest in the flow.
        if (isConsultation) ...<Widget>[
          const SizedBox(height: AppSpacing.sm),
          ConsultationAcknowledgment.client(
            l10n,
            key: const Key('request-review-disclaimer'),
            accepted: draft.consultationDisclaimerAccepted,
            onChanged: isSubmitting ? null : onDisclaimerChanged,
          ),
        ],
        // Beneath the summary and above the no-charge note, so it is read before the
        // action rather than found after it.
        if (failure case final ({String title, String body}) said?) ...<Widget>[
          const SizedBox(height: AppSpacing.sm),
          QGuidanceSlot(
            key: const Key('request-review-failure'),
            title: said.title,
            message: said.body,
          ),
        ],
        const SizedBox(height: AppSpacing.sm),
        // **Above the action, not after it.** The figures on this screen are an estimate;
        // the bill arrives when a notary quotes and the user accepts it, and someone who
        // reads a total and a Send button in the same glance has been told they are
        // paying now.
        Semantics(
          container: true,
          child: QCard(
            tone: QCardTone.tinted,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                QIcon(QIcons.information, color: theme.colorScheme.primary),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Text(
                    isConsultation
                        ? l10n.reqReviewNoChargeYetConsultation
                        : l10n.reqReviewNoChargeYet,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

/// One line of the summary, as the reference draws it: a card with a tinted mark, the
/// field's name, what it is set to, and the way back to the step that set it.
class _ReviewRow extends StatelessWidget {
  const _ReviewRow({
    super.key,
    required this.label,
    required this.value,
    required this.icon,
    this.step,
    this.onEdit,
  });

  final String label;
  final String? value;
  final String icon;

  /// The step that owns this line. Null for lines no single step sets — the notary and
  /// the parties are decided elsewhere, and an Edit link on them would lead nowhere.
  final RequestStep? step;

  final void Function(RequestStep step)? onEdit;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String? shown = value;
    if (shown == null) return const SizedBox.shrink();

    final RequestStep? target = step;
    final void Function(RequestStep)? edit = onEdit;
    final bool editable = target != null && edit != null;
    // At large text the Edit link under the value, not beside it: beside it, it takes
    // the width the label and value need and splits their words (SF-03).
    final bool stacked = MediaQuery.textScalerOf(context).scale(1) > 1.3;
    // **Through the library's guard, like every other control.** A bare `TextButton` is
    // outside [QSingleTap], so three fast taps ran this three times. Jumping steps is
    // synchronous today — `goTo` on the step controller — so the repeats were harmless;
    // the guard is here because the control, not the action, is what the rule is about,
    // and the next thing wired to `onEdit` need not be synchronous.
    final Widget? editLink = editable
        ? QSingleTap(
            action: () => edit(target),
            builder: (BuildContext context, VoidCallback? activate) =>
                Semantics(
                  button: true,
                  label: l10n.reqReviewEditHint(label),
                  excludeSemantics: true,
                  onTap: activate,
                  child: QTapTarget(
                    child: TextButton(
                      key: Key('request-review-edit-${target.name}'),
                      onPressed: activate,
                      child: QWordSafeText(l10n.reqReviewEdit),
                    ),
                  ),
                ),
          )
        : null;

    return Padding(
      padding: const EdgeInsets.only(bottom: AppSizing.minNeighbourSpacing),
      child: QCard(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            SizedBox.square(
              dimension: MediaQuery.textScalerOf(
                context,
              ).scale(AppSizing.minTouchTarget),
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: theme.colorScheme.primaryContainer,
                  shape: BoxShape.circle,
                ),
                child: Center(child: QIcon(icon, size: AppSizing.iconMd)),
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  Semantics(
                    // One node for the pair: the field and what it is set to. Read apart,
                    // "Session mode" and "Online" are two announcements for one fact.
                    label: '$label: $shown',
                    excludeSemantics: true,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: <Widget>[
                        QWordSafeText(
                          label,
                          style: theme.textTheme.titleSmall?.copyWith(
                            color: theme.colorScheme.secondary,
                          ),
                        ),
                        QWordSafeText(
                          shown,
                          style: theme.textTheme.bodyMedium?.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                        ),
                      ],
                    ),
                  ),
                  if (stacked && editLink != null) editLink,
                ],
              ),
            ),
            if (!stacked && editLink != null) ...<Widget>[
              const SizedBox(width: AppSpacing.xs),
              // **Named for what it changes**, because five links all called "Edit" are
              // five identical announcements to anyone who cannot see which row they sit
              // on (SF-30).
              editLink,
            ],
          ],
        ),
      ),
    );
  }
}
