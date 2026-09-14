import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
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
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.lg,
                  AppSpacing.xl,
                  AppSpacing.lg,
                  0,
                ),
                child: QStepProgressBar(
                  key: const Key('request-wizard-progress'),
                  currentStep: step.position,
                  totalSteps: RequestStep.total,
                  stepLabel: step.labelOf(l10n),
                ),
              ),
              Align(
                alignment: Alignment.centerLeft,
                child: Padding(
                  padding: const EdgeInsets.only(left: AppSpacing.sm),
                  child: QBackControl(
                    label: l10n.commonBack,
                    onPressed: onBack,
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
      onChosen: (NotarialAct act) {
        onDraftChanged(draft.copyWith(act: act));
        onAdvance();
      },
    ),
    RequestStep.mode => RequestModeStep(
      onChosen: (SessionMode mode) {
        onDraftChanged(draft.copyWith(mode: mode));
        onAdvance();
      },
    ),
    RequestStep.review => RequestReviewStep(
      draft: draft,
      fee: fee,
      onConfirm: onConfirm,
      isSubmitting: isSubmitting,
    ),
  };
}
