/// Record requests (spec §4.7): inspection and reproduction requests about an ENB entry.
/// Labels and next-step wording mirror the web contract
/// (`notarial-record-request.options.ts`, `notarial-review-steps.ts`).
library;

const Map<String, String> recordStatusLabels = <String, String>{
  'received': 'Received',
  'cancelled': 'Cancelled',
  'under_review': 'Under Review',
  'pending_requirements': 'Pending Additional Requirements',
  'approved_scheduled': 'Approved – Scheduled',
  'declined': 'Declined',
  'completed': 'Completed',
  'no_show': 'No-show',
  'accepted': 'Accepted',
  'awaiting_payment': 'Awaiting Payment',
  'paid': 'Paid',
  'under_verification': 'Under Verification',
  'approved': 'Approved',
  'released': 'Released',
  'unable_to_verify': 'Unable to Verify',
};

String recordStatusLabel(String status) =>
    recordStatusLabels[status] ?? status.replaceAll('_', ' ');

const Map<String, String> recordKindLabels = <String, String>{
  'inspection': 'Inspection',
  'reproduction': 'Reproduction',
};

const Map<String, String> inspectionNatureLabels = <String, String>{
  'physical_inspection': 'Physical inspection of the specified ENB entry',
  'physical_inspection_reproduction':
      'Physical inspection and reproduction (a copy of the entry)',
  'virtual_inspection': 'Virtual inspection of the specified ENB entry',
  'virtual_inspection_reproduction':
      'Virtual inspection and reproduction (a copy of the entry)',
  'certified_true_copy':
      'Certified true copy of the notarial record or a part of it',
};

const Map<String, String> inspectionArrangementLabels = <String, String>{
  'physical': 'Physical, before the ENP',
  'virtual': 'Virtual, through the ENF',
};

const Map<String, String> inspectionDenialLabels = <String, String>{
  'insufficient_identity': 'Insufficient proof of identity',
  'insufficient_authority': 'Insufficient proof of authority',
  'lawful_purpose_not_established': 'Lawful purpose not established',
  'entries_not_identified': 'Requested entries not sufficiently identified',
  'overly_broad': 'Request is overly broad',
  'access_restricted':
      'Access is restricted under the applicable rules or data privacy laws',
  'improper_purpose':
      'Reasonable grounds to believe the request is for an unlawful or improper purpose',
  'supporting_docs_missing': 'Required supporting documents were not submitted',
  'other': 'Other',
};

const Map<String, String> identityVerificationLabels = <String, String>{
  'verified': 'Verified',
  'pending': 'Pending',
  'insufficient': 'Insufficient',
};

const Map<String, String> requestAssessmentLabels = <String, String>{
  'approved': 'Approved',
  'pending_requirements': 'Pending Additional Requirements',
  'declined': 'Declined',
};

const Map<String, String> inspectionOutcomeLabels = <String, String>{
  'completed': 'Inspection Completed',
  'copy_provided': 'Copy Provided',
  'ctc_issued': 'CTC Issued if authorized',
  'declined': 'Inspection Declined',
  'rescheduled': 'Rescheduled',
};

const Map<String, String> reproductionApprovedItemLabels = <String, String>{
  'enb_entry_reproduction': 'Reproduction of the ENB entry',
  'notarial_record_copy': 'Copy of the electronic notarial record',
  'notarization_verification': 'Verification of the notarization',
};

const Map<String, String> reproductionReleaseModeLabels = <String, String>{
  'electronic': 'Delivered electronically',
  'inspection': 'Made available for inspection',
  'other': 'Other arrangement',
};

const Map<String, String> unableToVerifyReasonLabels = <String, String>{
  'no_matching_entry': 'No matching ENB entry was found',
  'incomplete_details': 'The details provided are incomplete or inaccurate',
  'missing_entry_or_date':
      'The ENB entry number or date of notarization is missing',
  'records_unavailable': 'The records are unavailable or inaccessible',
  'additional_documents_required':
      'Additional supporting documents are required',
  'commission_confirmation_required':
      'The commission details need confirmation from the appropriate authority',
  'other': 'Other',
};

/// One row of `GET /notarial-record-requests/enp`.
class RecordRequestSummary {
  const RecordRequestSummary(this.json);

  final Map<String, dynamic> json;

  String _s(String key) => '${json[key] ?? ''}';

  String get id => _s('id');
  String get kind => _s('kind');
  String get status => _s('status');
  String get referenceNo => _s('referenceNo');
  String get documentTitle => _s('documentTitle');
  String get requesterName => _s('requesterName');
  String get enbEntryNo => _s('enbEntryNo');
  String get dateOfNotarization => _s('dateOfNotarization');
  DateTime? get createdAt => DateTime.tryParse(_s('createdAt'))?.toLocal();
  DateTime? get updatedAt => DateTime.tryParse(_s('updatedAt'))?.toLocal();

  String get title => documentTitle.isNotEmpty
      ? documentTitle
      : (referenceNo.isNotEmpty ? referenceNo : 'Record request');

  String get kindLabel => recordKindLabels[kind] ?? kind;
  String get statusLabel => recordStatusLabel(status);

  /// Whether the notary still has a decision to make (shown as the "Open" count).
  bool get isOpen => !const <String>{
    'cancelled',
    'declined',
    'completed',
    'no_show',
    'released',
  }.contains(status);

  String get searchText =>
      '$title $referenceNo $requesterName $enbEntryNo $kindLabel $statusLabel'
          .toLowerCase();
}

/// The stage panel the notary acts in (web `enpReviewPanel`).
enum RecordPanel {
  inspectionReview,
  inspectionFulfilment,
  reproductionAccept,
  feeQuote,
  confirmPayment,
  startVerification,
  reproductionDecision,
  reproductionRelease,
  none,
}

/// `GET /notarial-record-requests/{id}`.
class RecordRequestDetail {
  const RecordRequestDetail(this.json);

  final Map<String, dynamic> json;

  String _s(String key) => '${json[key] ?? ''}';

  String get id => _s('id');
  String get kind => _s('kind');
  String get status => _s('status');
  String get referenceNo => _s('referenceNo');
  String get documentTitle => _s('documentTitle');
  String get requesterName => _s('requesterName');
  String get viewerRole => _s('viewerRole');
  bool get isSecretary => viewerRole == 'secretary';
  bool get isPrincipal => viewerRole == 'principal';
  String get statusLabel => recordStatusLabel(status);
  String get kindLabel => recordKindLabels[kind] ?? kind;

  Map<String, dynamic> get review => _map(json['review']);
  Map<String, dynamic> get fee => _map(review['fee']);
  Map<String, dynamic> get fulfilment => _map(review['fulfilment']);
  Map<String, dynamic> get enpUseOnly => _map(review['enpUseOnly']);
  Map<String, dynamic> get letterFields => _map(json['letterFields']);

  List<Map<String, dynamic>> get history => _list(json['history']);
  List<Map<String, dynamic>> get supportingFiles =>
      _list(json['supportingFiles']);
  List<Map<String, dynamic>> get availableDocuments =>
      _list(json['availableDocuments']);

  bool get paymentSubmitted => fee['paymentSubmittedAt'] != null;
  String? get releaseMode => fulfilment['releaseMode'] as String?;

  /// Inspection arrangement method (`physical` / `virtual`) from fulfilment.schedule.
  String? get inspectionMethod {
    final Object? schedule = fulfilment['schedule'];
    if (schedule is! Map) return null;
    final Object? method = schedule['method'];
    return method is String && method.isNotEmpty ? method : null;
  }

  /// Web shows "Join video inspection" only when the scheduled method is virtual.
  bool get canJoinVirtualInspection =>
      inspectionMethod == 'virtual' &&
      (panel == RecordPanel.inspectionFulfilment ||
          status == 'approved_scheduled');

  RecordPanel get panel {
    if (kind == 'inspection') {
      if (status == 'approved_scheduled') {
        return RecordPanel.inspectionFulfilment;
      }
      if (status == 'awaiting_payment') {
        return paymentSubmitted ? RecordPanel.confirmPayment : RecordPanel.none;
      }
      return const <String>{
            'received',
            'under_review',
            'pending_requirements',
            'paid',
          }.contains(status)
          ? RecordPanel.inspectionReview
          : RecordPanel.none;
    }
    return switch (status) {
      'received' => RecordPanel.reproductionAccept,
      'accepted' => RecordPanel.feeQuote,
      'awaiting_payment' =>
        paymentSubmitted ? RecordPanel.confirmPayment : RecordPanel.none,
      'paid' => RecordPanel.startVerification,
      'under_verification' => RecordPanel.reproductionDecision,
      'approved' => RecordPanel.reproductionRelease,
      'approved_scheduled' => RecordPanel.inspectionFulfilment,
      _ => RecordPanel.none,
    };
  }

  /// What happens next, for the notary (web `notarialNextStep`, ENP branch).
  String? get nextStep {
    final bool attended = fulfilment['attendanceConfirmedAt'] != null;
    final bool signed = fulfilment['inspectionEntrySignedAt'] != null;
    String scheduled() => signed
        ? 'The requester signed the inspection entry. Record the outcome.'
        : attended
        ? 'The requester confirmed attendance. Hold the inspection, then record the outcome.'
        : 'Inspection is scheduled. Waiting for the requester to confirm attendance.';
    if (kind == 'inspection') {
      return switch (status) {
        'received' => 'Open the request to start the review.',
        'under_review' =>
          'Approve, decline, or ask for additional requirements.',
        'pending_requirements' =>
          'Waiting for the principal to submit the missing requirements.',
        'awaiting_payment' =>
          paymentSubmitted
              ? 'The principal sent a payment for the inspection fee. Check it and confirm.'
              : 'Waiting for the principal to pay the inspection fee.',
        'paid' =>
          'Inspection fee paid. Approve and schedule the inspection, or decline.',
        'approved_scheduled' => scheduled(),
        _ => null,
      };
    }
    return switch (status) {
      'received' =>
        'Accept the request (1 Qredit is charged to you) or return it.',
      'accepted' => 'Send the reproduction fee and payment instructions.',
      'awaiting_payment' =>
        paymentSubmitted
            ? 'The principal sent a payment. Check it and confirm.'
            : 'Waiting for the principal to pay.',
      'paid' => 'Payment confirmed. Start verifying the record.',
      'under_verification' =>
        'Approve the reproduction or send a Notice of Unable to Verify.',
      'unable_to_verify' =>
        'Waiting for the principal to send the additional information.',
      'approved' =>
        releaseMode == 'inspection'
            ? 'Approved and made available for inspection. Schedule the inspection.'
            : 'Approved. Release the reproduction to the principal.',
      'approved_scheduled' => scheduled(),
      _ => null,
    };
  }
}

Map<String, dynamic> _map(Object? value) =>
    value is Map ? Map<String, dynamic>.from(value) : <String, dynamic>{};

List<Map<String, dynamic>> _list(Object? value) => value is List
    ? <Map<String, dynamic>>[
        for (final Object? e in value)
          if (e is Map) Map<String, dynamic>.from(e),
      ]
    : const <Map<String, dynamic>>[];
