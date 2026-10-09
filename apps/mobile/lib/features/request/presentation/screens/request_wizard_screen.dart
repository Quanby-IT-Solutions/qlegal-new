import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/widgets/request_choice_steps.dart';
import 'package:mobile/features/request/presentation/widgets/request_document_step.dart';
import 'package:mobile/features/request/presentation/widgets/request_purpose_step.dart';
import 'package:mobile/features/request/presentation/widgets/request_review_step.dart';
import 'package:mobile/shared/widgets/widgets.dart';

export 'package:mobile/features/request/presentation/widgets/request_fee_card.dart';

/// Hosts request progress and navigation while focused widgets present each step.
class RequestWizardScreen extends StatelessWidget {
  const RequestWizardScreen({
    super.key,
    required this.step,
    required this.draft,
    required this.onBack,
    required this.onDraftChanged,
    required this.onAdvance,
    this.fee,
    this.onConfirm,
    this.isSubmitting = false,
    this.submissionFailure,
    this.onAddDocument,
    this.onEditStep,
    this.instrumentTypes = const <String>[],
    this.onDocumentTypeChosen,
  });

  final RequestStep step;
  final RequestDraft draft;
  final VoidCallback onBack;
  final void Function(RequestDraft draft) onDraftChanged;
  final VoidCallback onAdvance;
  final FeeBreakdown? fee;
  final VoidCallback? onConfirm;
  final bool isSubmitting;

  /// Why the last Send did not work, for the review step to say out loud.
  final ({String title, String body})? submissionFailure;

  final List<String> instrumentTypes;
  final void Function(String type)? onDocumentTypeChosen;
  final VoidCallback? onAddDocument;

  /// Returns to a named step from the review summary. Null where the host cannot jump.
  final void Function(RequestStep step)? onEditStep;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return QAnalyticsStep(
      flow: 'request',
      step: step.name,
      index: step.position,
      count: RequestStep.total,
      child: Material(
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: Column(
            children: <Widget>[
              // The reference's header: the way out and the brand on the left, the
              // phase on the right — the same shape the onboarding steps carry.
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppLayout.pageGutter,
                  AppSpacing.xxs,
                  AppLayout.pageGutter,
                  0,
                ),
                child: SizedBox(
                  width: double.infinity,
                  child: Wrap(
                    key: const Key('request-wizard-progress'),
                    alignment: WrapAlignment.spaceBetween,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    spacing: AppSizing.minNeighbourSpacing,
                    runSpacing: AppSpacing.xs,
                    children: <Widget>[
                      Row(
                        mainAxisSize: MainAxisSize.min,
                        children: <Widget>[
                          QBackControl(
                            label: l10n.commonBack,
                            onPressed: onBack,
                            showLabel: false,
                          ),
                          const SizedBox(width: AppSpacing.xxs),
                          QBrandLockup(
                            height: AppSizing.brandLockupHeight,
                            semantics: QImageSemantics.informative(
                              l10n.appTitle,
                            ),
                          ),
                        ],
                      ),
                      QStepDots(
                        currentStep: step.position,
                        totalSteps: RequestStep.total,
                        label: l10n.onbAccountPhase(
                          step.position,
                          RequestStep.total,
                        ),
                        // The position as well as the name (CON-DEV-15): this read
                        // "Document" alone, the contract `QStepDots` documents.
                        semanticLabel: l10n.reqStepSpoken(
                          step.position,
                          RequestStep.total,
                          step.labelOf(l10n),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              Expanded(child: _body()),
            ],
          ),
        ),
      ),
    );
  }

  Widget _body() => switch (step) {
    RequestStep.purpose => RequestPurposeStep(
      selected: draft.purpose,
      // `withPurpose`, not `copyWith`: choosing one clears what the other answered — see
      // the method's own note (NPR-2).
      onChosen: (AppointmentPurpose purpose) =>
          onDraftChanged(draft.withPurpose(purpose)),
      onContinue: onAdvance,
    ),
    RequestStep.document => RequestDocumentStep(
      draft: draft,
      onAdvance: onAdvance,
      onAddDocument: onAddDocument,
      onDraftChanged: onDraftChanged,
      instrumentTypes: instrumentTypes,
      onDocumentTypeChosen: onDocumentTypeChosen,
    ),
    RequestStep.mode => RequestModeStep(
      selected: draft.mode,
      purpose: draft.effectivePurpose,
      consultationAt: draft.scheduledAt,
      onConsultationAtChanged:
          draft.effectivePurpose == AppointmentPurpose.consultation
          ? (DateTime when) => onDraftChanged(draft.scheduledFor(when))
          : null,
      consultationDurationMinutes: draft.consultationDurationMinutes,
      onConsultationDurationChanged:
          draft.effectivePurpose == AppointmentPurpose.consultation
          ? (int minutes) => onDraftChanged(
              draft.copyWith(consultationDurationMinutes: minutes),
            )
          : null,
      recordingRequested: draft.clientRecordingRequested,
      // Records the choice and nothing else; Continue is what moves on. Same reasoning
      // as the act step above.
      onChosen: (SessionMode mode) =>
          onDraftChanged(draft.copyWith(mode: mode)),
      onRecordingChanged: (bool value) =>
          onDraftChanged(draft.copyWith(clientRecordingRequested: value)),
      // **Continuing is what turns "not asked" into an answer** (NPR-1).
      //
      // `isComplete` insists on a non-null recording preference for a video mode, which is
      // what keeps a draft restored from an older build out of the review step. Nothing
      // wrote one, so the insistence was absolute: an Online request could never be sent.
      //
      // A client who has read the box and left it alone has declined, and that is the
      // answer recorded here — `false`, explicitly, which is the same value web's
      // checkbox starts at and sends. Writing it on selection instead would make "not
      // asked" and "no" the same thing, which is the distinction the field exists for.
      onContinue: () {
        if (draft.effectivePurpose.asksRecordingFor(draft.mode) &&
            draft.clientRecordingRequested == null) {
          onDraftChanged(draft.copyWith(clientRecordingRequested: false));
        }
        onAdvance();
      },
    ),
    RequestStep.review => RequestReviewStep(
      onEdit: onEditStep,
      draft: draft,
      fee: fee,
      onConfirm: onConfirm,
      isSubmitting: isSubmitting,
      failure: submissionFailure,
    ),
  };
}
