/// Record requests (spec §4.7): inspection and reproduction requests about an ENB entry.
/// Labels and next-step wording mirror the web contract
/// (`notarial-record-request.options.ts`, `notarial-review-steps.ts`).
library;

import 'package:mobile/core/l10n/l10n.dart';

Map<String, String> recordStatusLabels(AppL10n l10n) => <String, String>{
  'received': l10n.enpRrStatusReceived,
  'cancelled': l10n.enpRrStatusCancelled,
  'under_review': l10n.enpRrStatusUnderReview,
  'pending_requirements': l10n.enpRrStatusPendingRequirements,
  'approved_scheduled': l10n.enpRrStatusApprovedScheduled,
  'declined': l10n.enpRrStatusDeclined,
  'completed': l10n.enpRrStatusCompleted,
  'no_show': l10n.enpRrStatusNoShow,
  'accepted': l10n.enpRrStatusAccepted,
  'awaiting_payment': l10n.enpRrStatusAwaitingPayment,
  'paid': l10n.enpRrStatusPaid,
  'under_verification': l10n.enpRrStatusUnderVerification,
  'approved': l10n.enpRrStatusApproved,
  'released': l10n.enpRrStatusReleased,
  'unable_to_verify': l10n.enpRrStatusUnableToVerify,
};

String recordStatusLabel(String status, AppL10n l10n) =>
    recordStatusLabels(l10n)[status] ?? status.replaceAll('_', ' ');

Map<String, String> recordKindLabels(AppL10n l10n) => <String, String>{
  'inspection': l10n.enpRrKindInspection,
  'reproduction': l10n.enpRrKindReproduction,
};

Map<String, String> inspectionNatureLabels(AppL10n l10n) => <String, String>{
  'physical_inspection': l10n.enpRrNaturePhysical,
  'physical_inspection_reproduction': l10n.enpRrNaturePhysicalRepro,
  'virtual_inspection': l10n.enpRrNatureVirtual,
  'virtual_inspection_reproduction': l10n.enpRrNatureVirtualRepro,
  'certified_true_copy': l10n.enpRrNatureCtc,
};

Map<String, String> inspectionArrangementLabels(AppL10n l10n) =>
    <String, String>{
      'physical': l10n.enpRrArrangePhysical,
      'virtual': l10n.enpRrArrangeVirtual,
    };

Map<String, String> inspectionDenialLabels(AppL10n l10n) => <String, String>{
  'insufficient_identity': l10n.enpRrDenyInsufficientIdentity,
  'insufficient_authority': l10n.enpRrDenyInsufficientAuthority,
  'lawful_purpose_not_established': l10n.enpRrDenyLawfulPurpose,
  'entries_not_identified': l10n.enpRrDenyEntriesNotIdentified,
  'overly_broad': l10n.enpRrDenyOverlyBroad,
  'access_restricted': l10n.enpRrDenyAccessRestricted,
  'improper_purpose': l10n.enpRrDenyImproperPurpose,
  'supporting_docs_missing': l10n.enpRrDenySupportingDocsMissing,
  'other': l10n.enpRrDenyOther,
};

Map<String, String> identityVerificationLabels(AppL10n l10n) =>
    <String, String>{
      'verified': l10n.enpRrIdVerified,
      'pending': l10n.enpRrIdPending,
      'insufficient': l10n.enpRrIdInsufficient,
    };

Map<String, String> requestAssessmentLabels(AppL10n l10n) => <String, String>{
  'approved': l10n.enpRrAssessApproved,
  'pending_requirements': l10n.enpRrAssessPendingRequirements,
  'declined': l10n.enpRrAssessDeclined,
};

Map<String, String> inspectionOutcomeLabels(AppL10n l10n) => <String, String>{
  'completed': l10n.enpRrOutcomeCompleted,
  'copy_provided': l10n.enpRrOutcomeCopyProvided,
  'ctc_issued': l10n.enpRrOutcomeCtcIssued,
  'declined': l10n.enpRrOutcomeDeclined,
  'rescheduled': l10n.enpRrOutcomeRescheduled,
};

Map<String, String> reproductionApprovedItemLabels(AppL10n l10n) =>
    <String, String>{
      'enb_entry_reproduction': l10n.enpRrReproEnbEntry,
      'notarial_record_copy': l10n.enpRrReproNotarialRecord,
      'notarization_verification': l10n.enpRrReproVerification,
    };

Map<String, String> reproductionReleaseModeLabels(AppL10n l10n) =>
    <String, String>{
      'electronic': l10n.enpRrReleaseElectronic,
      'inspection': l10n.enpRrReleaseInspection,
      'other': l10n.enpRrReleaseOther,
    };

Map<String, String> unableToVerifyReasonLabels(AppL10n l10n) =>
    <String, String>{
      'no_matching_entry': l10n.enpRrUnableNoMatch,
      'incomplete_details': l10n.enpRrUnableIncomplete,
      'missing_entry_or_date': l10n.enpRrUnableMissingEntry,
      'records_unavailable': l10n.enpRrUnableUnavailable,
      'additional_documents_required': l10n.enpRrUnableAdditionalDocs,
      'commission_confirmation_required': l10n.enpRrUnableCommission,
      'other': l10n.enpRrUnableOther,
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

  String title(AppL10n l10n) => documentTitle.isNotEmpty
      ? documentTitle
      : (referenceNo.isNotEmpty ? referenceNo : l10n.enpRrFallbackTitle);

  String kindLabel(AppL10n l10n) => recordKindLabels(l10n)[kind] ?? kind;
  String statusLabel(AppL10n l10n) => recordStatusLabel(status, l10n);

  /// Whether the notary still has a decision to make (shown as the "Open" count).
  bool get isOpen => !const <String>{
    'cancelled',
    'declined',
    'completed',
    'no_show',
    'released',
  }.contains(status);

  String searchText(AppL10n l10n) =>
      '${title(l10n)} $referenceNo $requesterName $enbEntryNo ${kindLabel(l10n)} ${statusLabel(l10n)}'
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
  String statusLabel(AppL10n l10n) => recordStatusLabel(status, l10n);
  String kindLabel(AppL10n l10n) => recordKindLabels(l10n)[kind] ?? kind;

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
  String? nextStep(AppL10n l10n) {
    final bool attended = fulfilment['attendanceConfirmedAt'] != null;
    final bool signed = fulfilment['inspectionEntrySignedAt'] != null;
    String scheduled() => signed
        ? l10n.enpRrNextRequesterSigned
        : attended
        ? l10n.enpRrNextRequesterAttended
        : l10n.enpRrNextInspectionScheduled;
    if (kind == 'inspection') {
      return switch (status) {
        'received' => l10n.enpRrNextOpenReview,
        'under_review' => l10n.enpRrNextApproveDeclineRequirements,
        'pending_requirements' => l10n.enpRrNextWaitingRequirements,
        'awaiting_payment' =>
          paymentSubmitted
              ? l10n.enpRrNextPaymentSubmittedInspect
              : l10n.enpRrNextWaitingInspectionFee,
        'paid' => l10n.enpRrNextFeePaidSchedule,
        'approved_scheduled' => scheduled(),
        _ => null,
      };
    }
    return switch (status) {
      'received' => l10n.enpRrNextAcceptOrReturn,
      'accepted' => l10n.enpRrNextSendReproductionFee,
      'awaiting_payment' =>
        paymentSubmitted
            ? l10n.enpRrNextPaymentSubmitted
            : l10n.enpRrNextWaitingPay,
      'paid' => l10n.enpRrNextStartVerifying,
      'under_verification' => l10n.enpRrNextApproveOrUnable,
      'unable_to_verify' => l10n.enpRrNextWaitingAdditionalInfo,
      'approved' =>
        releaseMode == 'inspection'
            ? l10n.enpRrNextApprovedScheduleInspection
            : l10n.enpRrNextApprovedRelease,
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
