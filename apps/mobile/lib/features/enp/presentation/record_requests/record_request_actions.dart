import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/enp/presentation/record_requests/enp_record_requests_api.dart';
import 'package:mobile/features/enp/presentation/record_requests/record_request_action_sheet.dart';
import 'package:mobile/features/enp/presentation/record_requests/record_request_models.dart';

/// One thing the notary can do to a request at its current stage.
class RecordAction {
  const RecordAction({
    required this.label,
    required this.action,
    this.title,
    this.description,
    this.fields = const <ActionField>[],
    this.primary = false,
    this.destructive = false,
  });

  /// Button label.
  final String label;

  /// The endpoint segment: `POST /notarial-record-requests/{id}/<action>`.
  final String action;
  final String? title;
  final String? description;
  final List<ActionField> fields;
  final bool primary;
  final bool destructive;

  String get sheetTitle => title ?? label;
}

List<ActionField> _approveFields(AppL10n l10n) => <ActionField>[
  ActionField.choice(
    'method',
    l10n.enpRrFieldMethod,
    inspectionArrangementLabels(l10n),
    required: true,
  ),
  ActionField.text(
    'date',
    l10n.enpRrFieldDate,
    required: true,
    maxLength: 60,
  ),
  ActionField.text(
    'time',
    l10n.enpRrFieldTime,
    required: true,
    maxLength: 60,
  ),
  ActionField.multiline(
    'venueOrMeeting',
    l10n.enpRrFieldVenue,
    required: true,
    maxLength: 500,
  ),
  ActionField.text(
    'authorizedRepresentative',
    l10n.enpRrFieldAuthorizedRep,
    maxLength: 200,
  ),
  ActionField.checks(
    'approvedNature',
    l10n.enpRrFieldApprovedItems,
    inspectionNatureLabels(l10n),
    required: true,
  ),
  ActionField.toggle('authorizedCopy', l10n.enpRrFieldCopyAuthorized),
  ActionField.multiline(
    'additionalDocuments',
    l10n.enpRrFieldAdditionalDocs,
    maxLength: 1000,
  ),
];

bool _isOther(Map<String, Object?> v, String key) =>
    (v[key] as Set<String>? ?? const <String>{}).contains('other');

/// The actions available to [detail]'s viewer, from the same stage logic the web uses
/// (`enpReviewPanel`). A secretary only gets the fee quote and the scheduling actions.
List<RecordAction> recordActionsFor(
  RecordRequestDetail detail,
  AppL10n l10n,
) {
  final bool secretary = detail.isSecretary;
  final List<ActionField> approveFields = _approveFields(l10n);
  final RecordAction feeQuote = RecordAction(
    label: l10n.enpRrActionFeeQuote,
    action: 'fee-quote',
    description: l10n.enpRrActionDescFeeQuote,
    fields: <ActionField>[
      ActionField.pesos('feePhp', l10n.enpRrFieldFeePhp),
      ActionField.multiline('notes', l10n.enpRrFieldNotes, maxLength: 1000),
      ActionField.multiline(
        'paymentInstructions',
        l10n.enpRrFieldPaymentInstructions,
        required: true,
        maxLength: 1000,
      ),
    ],
  );
  final RecordAction reschedule = RecordAction(
    label: l10n.enpRrActionReschedule,
    action: 'reschedule',
    description: l10n.enpRrActionDescReschedule,
    fields: approveFields,
  );
  if (secretary) {
    return <RecordAction>[
      if (detail.panel == RecordPanel.feeQuote ||
          (detail.panel == RecordPanel.inspectionReview &&
              (detail.status == 'received' || detail.status == 'under_review')))
        feeQuote,
      if (detail.panel == RecordPanel.inspectionFulfilment) reschedule,
      if (detail.panel == RecordPanel.reproductionRelease &&
          detail.releaseMode == 'inspection')
        RecordAction(
          label: l10n.enpRrActionSchedule,
          action: 'schedule-inspection-release',
          fields: approveFields,
          primary: true,
        ),
    ];
  }
  switch (detail.panel) {
    case RecordPanel.inspectionReview:
      return <RecordAction>[
        RecordAction(
          label: l10n.enpRrActionApproveSchedule,
          action: 'approve-inspection',
          description: l10n.enpRrActionDescApproveSchedule,
          fields: approveFields,
          primary: true,
        ),
        RecordAction(
          label: l10n.enpRrActionDecline,
          action: 'decline-inspection',
          description: l10n.enpRrActionDescDecline,
          destructive: true,
          fields: <ActionField>[
            ActionField.checks(
              'reasons',
              l10n.enpRrFieldReasons,
              inspectionDenialLabels(l10n),
              required: true,
            ),
            ActionField.multiline(
              'reasonOther',
              l10n.enpRrFieldOtherReason,
              maxLength: 500,
              visibleWhen: (Map<String, Object?> v) => _isOther(v, 'reasons'),
              requiredWhen: (Map<String, Object?> v) => _isOther(v, 'reasons'),
            ),
            ActionField.multiline(
              'explanation',
              l10n.enpRrFieldExplanation,
              required: true,
            ),
            ActionField.multiline(
              'reconsideration',
              l10n.enpRrFieldReconsideration,
              maxLength: 1000,
            ),
          ],
        ),
        if (detail.status == 'received' || detail.status == 'under_review')
          feeQuote,
        if (detail.status != 'pending_requirements')
          RecordAction(
            label: l10n.enpRrActionRequestRequirements,
            action: 'requirements',
            description: l10n.enpRrActionDescRequestRequirements,
            fields: <ActionField>[
              ActionField.multiline(
                'missing',
                l10n.enpRrFieldWhatMissing,
                required: true,
              ),
            ],
          ),
        RecordAction(
          label: l10n.enpRrActionSaveNotes,
          action: 'enp-use-only',
          fields: <ActionField>[
            ActionField.choice(
              'identityVerification',
              l10n.enpRrFieldIdentity,
              identityVerificationLabels(l10n),
            ),
            ActionField.choice(
              'requestAssessment',
              l10n.enpRrFieldAssessment,
              requestAssessmentLabels(l10n),
            ),
            ActionField.multiline('remarks', l10n.enpRrFieldRemarks),
          ],
        ),
      ];
    case RecordPanel.reproductionAccept:
      return <RecordAction>[
        RecordAction(
          label: l10n.enpRrActionAccept,
          action: 'accept',
          description: l10n.enpRrActionDescAccept,
          primary: true,
        ),
        RecordAction(
          label: l10n.enpRrActionReturn,
          action: 'return',
          description: l10n.enpRrActionDescReturn,
          destructive: true,
          fields: <ActionField>[
            ActionField.multiline(
              'reason',
              l10n.enpRrFieldReason,
              required: true,
              maxLength: 1000,
            ),
          ],
        ),
      ];
    case RecordPanel.feeQuote:
      return <RecordAction>[
        RecordAction(
          label: feeQuote.label,
          action: feeQuote.action,
          description: feeQuote.description,
          fields: feeQuote.fields,
          primary: true,
        ),
      ];
    case RecordPanel.confirmPayment:
      return <RecordAction>[
        RecordAction(
          label: l10n.enpRrActionConfirmPayment,
          action: 'confirm-payment',
          description: l10n.enpRrActionDescConfirmPayment,
          primary: true,
        ),
      ];
    case RecordPanel.startVerification:
      return <RecordAction>[
        RecordAction(
          label: l10n.enpRrActionStartVerification,
          action: 'start-verification',
          description: l10n.enpRrActionDescStartVerification,
          primary: true,
        ),
      ];
    case RecordPanel.reproductionDecision:
      return <RecordAction>[
        RecordAction(
          label: l10n.enpRrActionApproveReproduction,
          action: 'approve-reproduction',
          primary: true,
          fields: <ActionField>[
            ActionField.checks(
              'approvedItems',
              l10n.enpRrFieldApprovedItems,
              reproductionApprovedItemLabels(l10n),
              required: true,
            ),
            ActionField.choice(
              'releaseMode',
              l10n.enpRrFieldReleaseInstructions,
              reproductionReleaseModeLabels(l10n),
              required: true,
            ),
            ActionField.multiline(
              'releaseOther',
              l10n.enpRrFieldOtherArrangement,
              maxLength: 500,
              visibleWhen: (Map<String, Object?> v) =>
                  v['releaseMode'] == 'other',
              requiredWhen: (Map<String, Object?> v) =>
                  v['releaseMode'] == 'other',
            ),
          ],
        ),
        RecordAction(
          label: l10n.enpRrActionUnableToVerify,
          action: 'unable-to-verify',
          description: l10n.enpRrActionDescUnableToVerify,
          destructive: true,
          fields: <ActionField>[
            ActionField.checks(
              'reasons',
              l10n.enpRrFieldReasons,
              unableToVerifyReasonLabels(l10n),
              required: true,
            ),
            ActionField.multiline(
              'reasonOther',
              l10n.enpRrFieldOtherReason,
              maxLength: 500,
              visibleWhen: (Map<String, Object?> v) => _isOther(v, 'reasons'),
              requiredWhen: (Map<String, Object?> v) => _isOther(v, 'reasons'),
            ),
            ActionField.multiline(
              'additionalInformation',
              l10n.enpRrFieldAdditionalInfo,
              required: true,
            ),
          ],
        ),
      ];
    case RecordPanel.reproductionRelease:
      if (detail.releaseMode == 'inspection') {
        return <RecordAction>[
          RecordAction(
            label: l10n.enpRrActionSchedule,
            action: 'schedule-inspection-release',
            primary: true,
            fields: approveFields,
          ),
        ];
      }
      return <RecordAction>[
        RecordAction(
          label: l10n.enpRrActionRecordRelease,
          action: 'release',
          primary: true,
          description: detail.releaseMode == 'electronic'
              ? l10n.enpRrActionDescReleaseElectronic
              : l10n.enpRrActionDescReleaseOther,
          fields: <ActionField>[
            ActionField.multiline(
              'instructions',
              l10n.enpRrFieldReleaseInstructions,
              maxLength: 1000,
              required: detail.releaseMode != 'electronic',
            ),
          ],
        ),
      ];
    case RecordPanel.inspectionFulfilment:
      return <RecordAction>[
        RecordAction(
          label: l10n.enpRrActionRecordOutcome,
          action: 'outcome',
          primary: true,
          fields: <ActionField>[
            ActionField.choice(
              'identityVerification',
              l10n.enpRrFieldIdentity,
              identityVerificationLabels(l10n),
              required: true,
            ),
            ActionField.choice(
              'outcome',
              l10n.enpRrFieldOutcome,
              inspectionOutcomeLabels(l10n),
              required: true,
            ),
            ActionField.multiline('remarks', l10n.enpRrFieldRemarks),
            ActionField.text(
              'enpSignatureName',
              l10n.enpRrFieldEnpSignature,
              required: true,
            ),
          ],
        ),
        reschedule,
        RecordAction(
          label: l10n.enpRrActionMarkNoShow,
          action: 'no-show',
          description: l10n.enpRrActionDescMarkNoShow,
          destructive: true,
          fields: <ActionField>[
            ActionField.multiline('note', l10n.enpRrFieldNote),
          ],
        ),
      ];
    case RecordPanel.none:
      return const <RecordAction>[];
  }
}

/// Runs [action] with [body]; returns the updated request.
Future<RecordRequestDetail> runRecordAction(
  EnpRecordRequestsApi api,
  String id,
  RecordAction action,
  Map<String, dynamic> body,
) => api.act(id, action.action, body);
