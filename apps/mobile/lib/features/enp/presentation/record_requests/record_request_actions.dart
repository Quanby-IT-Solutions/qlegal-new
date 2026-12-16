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

const List<ActionField> _approveFields = <ActionField>[
  ActionField.choice(
    'method',
    'Inspection method',
    inspectionArrangementLabels,
    required: true,
  ),
  ActionField.text('date', 'Inspection date', required: true, maxLength: 60),
  ActionField.text('time', 'Inspection time', required: true, maxLength: 60),
  ActionField.multiline(
    'venueOrMeeting',
    'Venue or virtual meeting details',
    required: true,
    maxLength: 500,
  ),
  ActionField.text(
    'authorizedRepresentative',
    'Authorized representative',
    maxLength: 200,
  ),
  ActionField.checks(
    'approvedNature',
    'Approved items',
    inspectionNatureLabels,
    required: true,
  ),
  ActionField.toggle('authorizedCopy', 'Copy authorized'),
  ActionField.multiline(
    'additionalDocuments',
    'Additional documents to bring',
    maxLength: 1000,
  ),
];

bool _isOther(Map<String, Object?> v, String key) =>
    (v[key] as Set<String>? ?? const <String>{}).contains('other');

/// The actions available to [detail]'s viewer, from the same stage logic the web uses
/// (`enpReviewPanel`). A secretary only gets the fee quote and the scheduling actions.
List<RecordAction> recordActionsFor(RecordRequestDetail detail) {
  final bool secretary = detail.isSecretary;
  final RecordAction feeQuote = RecordAction(
    label: 'Send fee quote',
    action: 'fee-quote',
    description:
        'The principal pays directly. Give the fee and how to pay (account or '
        'e-wallet details and the reference to use).',
    fields: const <ActionField>[
      ActionField.pesos('feePhp', 'Fee (PHP, whole pesos)'),
      ActionField.multiline('notes', 'Notes', maxLength: 1000),
      ActionField.multiline(
        'paymentInstructions',
        'How to pay',
        required: true,
        maxLength: 1000,
      ),
    ],
  );
  final RecordAction reschedule = RecordAction(
    label: 'Reschedule',
    action: 'reschedule',
    description: 'Sets a new inspection and re-issues the Notice of Approval.',
    fields: _approveFields,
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
          label: 'Schedule inspection',
          action: 'schedule-inspection-release',
          fields: _approveFields,
          primary: true,
        ),
    ];
  }
  switch (detail.panel) {
    case RecordPanel.inspectionReview:
      return <RecordAction>[
        RecordAction(
          label: 'Approve and schedule',
          action: 'approve-inspection',
          description: 'Issues the Notice of Approval to the requester.',
          fields: _approveFields,
          primary: true,
        ),
        RecordAction(
          label: 'Decline',
          action: 'decline-inspection',
          description: 'Issues the Notice of Denial to the requester.',
          destructive: true,
          fields: <ActionField>[
            const ActionField.checks(
              'reasons',
              'Reasons',
              inspectionDenialLabels,
              required: true,
            ),
            ActionField.multiline(
              'reasonOther',
              'Other reason',
              maxLength: 500,
              visibleWhen: (Map<String, Object?> v) => _isOther(v, 'reasons'),
              requiredWhen: (Map<String, Object?> v) => _isOther(v, 'reasons'),
            ),
            const ActionField.multiline(
              'explanation',
              'Explanation of the decision',
              required: true,
            ),
            const ActionField.multiline(
              'reconsideration',
              'Reconsideration',
              maxLength: 1000,
            ),
          ],
        ),
        if (detail.status == 'received' || detail.status == 'under_review')
          feeQuote,
        if (detail.status != 'pending_requirements')
          const RecordAction(
            label: 'Request requirements',
            action: 'requirements',
            description: 'Tells the principal what is still missing.',
            fields: <ActionField>[
              ActionField.multiline(
                'missing',
                'What is missing',
                required: true,
              ),
            ],
          ),
        const RecordAction(
          label: 'Save ENP-use-only notes',
          action: 'enp-use-only',
          fields: <ActionField>[
            ActionField.choice(
              'identityVerification',
              'Identity verification',
              identityVerificationLabels,
            ),
            ActionField.choice(
              'requestAssessment',
              'Request assessment',
              requestAssessmentLabels,
            ),
            ActionField.multiline('remarks', 'Remarks'),
          ],
        ),
      ];
    case RecordPanel.reproductionAccept:
      return const <RecordAction>[
        RecordAction(
          label: 'Accept request',
          action: 'accept',
          description:
              'Accepting charges 1 Qredit to you and lets you send the fee.',
          primary: true,
        ),
        RecordAction(
          label: 'Return request',
          action: 'return',
          description:
              'Returns the request without a charge. The principal is told by email.',
          destructive: true,
          fields: <ActionField>[
            ActionField.multiline(
              'reason',
              'Reason',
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
      return const <RecordAction>[
        RecordAction(
          label: 'Confirm payment',
          action: 'confirm-payment',
          description:
              'Confirm only once the payment reached you. The request moves to Paid.',
          primary: true,
        ),
      ];
    case RecordPanel.startVerification:
      return const <RecordAction>[
        RecordAction(
          label: 'Start verification',
          action: 'start-verification',
          description: 'Moves the request to Under Verification.',
          primary: true,
        ),
      ];
    case RecordPanel.reproductionDecision:
      return <RecordAction>[
        RecordAction(
          label: 'Approve reproduction',
          action: 'approve-reproduction',
          primary: true,
          fields: <ActionField>[
            const ActionField.checks(
              'approvedItems',
              'Approved items',
              reproductionApprovedItemLabels,
              required: true,
            ),
            const ActionField.choice(
              'releaseMode',
              'Release instructions',
              reproductionReleaseModeLabels,
              required: true,
            ),
            ActionField.multiline(
              'releaseOther',
              'Other arrangement',
              maxLength: 500,
              visibleWhen: (Map<String, Object?> v) =>
                  v['releaseMode'] == 'other',
              requiredWhen: (Map<String, Object?> v) =>
                  v['releaseMode'] == 'other',
            ),
          ],
        ),
        RecordAction(
          label: 'Unable to verify',
          action: 'unable-to-verify',
          description: 'Sends the Notice of Unable to Verify.',
          destructive: true,
          fields: <ActionField>[
            const ActionField.checks(
              'reasons',
              'Reasons',
              unableToVerifyReasonLabels,
              required: true,
            ),
            ActionField.multiline(
              'reasonOther',
              'Other reason',
              maxLength: 500,
              visibleWhen: (Map<String, Object?> v) => _isOther(v, 'reasons'),
              requiredWhen: (Map<String, Object?> v) => _isOther(v, 'reasons'),
            ),
            const ActionField.multiline(
              'additionalInformation',
              'Additional information required',
              required: true,
            ),
          ],
        ),
      ];
    case RecordPanel.reproductionRelease:
      if (detail.releaseMode == 'inspection') {
        return const <RecordAction>[
          RecordAction(
            label: 'Schedule inspection',
            action: 'schedule-inspection-release',
            primary: true,
            fields: _approveFields,
          ),
        ];
      }
      return <RecordAction>[
        RecordAction(
          label: 'Record release',
          action: 'release',
          primary: true,
          description: detail.releaseMode == 'electronic'
              ? 'The copy is delivered electronically.'
              : 'Say how the copy was released.',
          fields: <ActionField>[
            ActionField.multiline(
              'instructions',
              'Release instructions',
              maxLength: 1000,
              required: detail.releaseMode != 'electronic',
            ),
          ],
        ),
      ];
    case RecordPanel.inspectionFulfilment:
      return <RecordAction>[
        const RecordAction(
          label: 'Record outcome',
          action: 'outcome',
          primary: true,
          fields: <ActionField>[
            ActionField.choice(
              'identityVerification',
              'Identity verification',
              identityVerificationLabels,
              required: true,
            ),
            ActionField.choice(
              'outcome',
              'Inspection outcome',
              inspectionOutcomeLabels,
              required: true,
            ),
            ActionField.multiline('remarks', 'Remarks'),
            ActionField.text(
              'enpSignatureName',
              'Your name as the ENP signature',
              required: true,
            ),
          ],
        ),
        reschedule,
        const RecordAction(
          label: 'Mark no-show',
          action: 'no-show',
          description: 'Closes the request as a no-show.',
          destructive: true,
          fields: <ActionField>[ActionField.multiline('note', 'Note')],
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
