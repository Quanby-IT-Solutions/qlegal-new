import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/widgets/request_choice_steps.dart';
import 'package:mobile/features/request/presentation/widgets/request_document_step.dart';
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
                        semanticLabel: step.labelOf(l10n),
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
    RequestStep.document => RequestDocumentStep(
      draft: draft,
      onAdvance: onAdvance,
      onAddDocument: onAddDocument,
      instrumentTypes: instrumentTypes,
      onDocumentTypeChosen: onDocumentTypeChosen,
    ),
    RequestStep.act => RequestActStep(
      selected: draft.act,
      // Records the choice and nothing else, as the reference draws it: the card shows
      // a tick and Continue is what moves on. Advancing on the tap took the decision
      // away from someone still reading the third option.
      onChosen: (NotarialAct act) => onDraftChanged(draft.copyWith(act: act)),
      onContinue: onAdvance,
    ),
    RequestStep.mode => RequestModeStep(
      selected: draft.mode,
      // Records the choice and nothing else; Continue is what moves on. Same reasoning
      // as the act step above.
      onChosen: (SessionMode mode) =>
          onDraftChanged(draft.copyWith(mode: mode)),
      onContinue: onAdvance,
    ),
    RequestStep.review => RequestReviewStep(
      onEdit: onEditStep,
      draft: draft,
      fee: fee,
      onConfirm: onConfirm,
      isSubmitting: isSubmitting,
    ),
  };
}
