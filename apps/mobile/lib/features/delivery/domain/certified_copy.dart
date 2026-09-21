import 'package:mobile/core/l10n/l10n.dart';

/// How a certified true copy is paid for — `CtcPaymentMethodEnum`.
enum CtcPaymentMethod {
  cash('cash'),
  online('online');

  const CtcPaymentMethod(this.wireName);

  final String wireName;

  static CtcPaymentMethod? fromWire(Object? value) {
    for (final CtcPaymentMethod method in values) {
      if (method.wireName == value) return method;
    }
    return null;
  }
}

/// The ENP's decision on a certified-copy request — `EnbAccessRequestOutcomeEnum`.
enum CtcOutcome {
  pending('pending'),
  granted('granted'),
  refused('refused');

  const CtcOutcome(this.wireName);

  final String wireName;

  static CtcOutcome? fromWire(Object? value) {
    for (final CtcOutcome outcome in values) {
      if (outcome.wireName == value) return outcome;
    }
    return null;
  }
}

/// What the client sees while a certified-copy request moves (NPR-6).
///
/// **Five states, not one "pending".** The ticket asks for awaiting quote, payment due, paid
/// awaiting grant, granted, and refused to be *distinct*, and they are genuinely different
/// situations: one is waiting on the ENP to price it, one is waiting on the client to pay,
/// one is waiting on the ENP again, and two are over. Collapsing them leaves a client who
/// owes money looking at a screen that says "pending".
enum CtcStage {
  /// No request exists. The action may be offered where the server permits it.
  available,

  /// Submitted; the ENP has not priced it yet.
  awaitingQuote,

  /// Priced and unpaid.
  paymentDue,

  /// Priced, unpaid, and the wallet does not cover it.
  ///
  /// **Its own state because its remedy is its own.** Offering a wallet debit the server
  /// would refuse is the "doomed payment" the ticket rules out; this state offers the
  /// funding path instead.
  insufficientBalance,

  /// Paid, and the ENP has not decided yet.
  paidAwaitingGrant,

  /// Granted. The authorized certified content is available.
  granted,

  /// Refused, with the ENP's reason.
  refused,

  /// A state this build does not recognise. Never treated as granted or paid.
  unknown;

  bool get allowsRequest => this == CtcStage.available;

  /// Whether a payment may be attempted at all.
  bool get allowsPayment => this == CtcStage.paymentDue;

  /// Whether the certified content may be opened.
  bool get allowsAccess => this == CtcStage.granted;

  /// What the client is told.
  ///
  /// **The two money-bearing states take their figures as arguments**, because the figures
  /// are the server's and this enum holds none: `quotedFeePhp` and `walletBalancePhp` live
  /// on [CertifiedCopyRequest]. A label that formatted its own numbers would be a second
  /// place able to state a fee.
  String labelOf(AppL10n l10n, {String? amount, String? balance}) =>
      switch (this) {
        CtcStage.available => l10n.ctcStageAvailable,
        CtcStage.awaitingQuote => l10n.ctcStageAwaitingQuote,
        CtcStage.paymentDue => l10n.ctcStagePaymentDue(amount ?? ''),
        CtcStage.insufficientBalance => l10n.ctcStageInsufficientBalance(
          amount ?? '',
          balance ?? '',
        ),
        CtcStage.paidAwaitingGrant => l10n.ctcStagePaidAwaitingGrant,
        CtcStage.granted => l10n.ctcStageGranted,
        CtcStage.refused => l10n.ctcStageRefused,
        CtcStage.unknown => l10n.ctcStageUnknown,
      };
}

/// The ENB compliance answers a certified-copy request must carry (NPR-6).
///
/// **Transcribed from `CtcComplianceFormSchema`**, bounds included. Every field is the
/// requester's own statement about a legal record; the client validates the shape the
/// server will accept and invents none of the content.
class CtcComplianceForm {
  const CtcComplianceForm({
    required this.requestingPartyIdentityCheck,
    required this.notarialActDate,
    required this.documentType,
    required this.principalNames,
    required this.purposeOfRequest,
    required this.entryRequested,
    required this.paymentMethod,
    this.witnessNames,
    this.lawEnforcementCourtOrderAttached = false,
    this.lawEnforcementNotes,
  });

  final String requestingPartyIdentityCheck;
  final String notarialActDate;
  final String documentType;
  final String principalNames;
  final String? witnessNames;
  final String purposeOfRequest;
  final String entryRequested;
  final bool lawEnforcementCourtOrderAttached;
  final String? lawEnforcementNotes;
  final CtcPaymentMethod paymentMethod;

  /// Whether the server would accept this, checked before it is sent.
  ///
  /// **Refused here so the message is one the client can act on.** A server validation
  /// error naming `lawEnforcementNotes` is not something a person reading a form can use.
  /// The one cross-field rule is the contract's own `refine`: a court order that is
  /// attached must be described.
  bool get isComplete {
    bool filled(String? v, int max) {
      final String t = (v ?? '').trim();
      return t.isNotEmpty && t.length <= max;
    }

    if (!filled(requestingPartyIdentityCheck, 500)) return false;
    if (!filled(notarialActDate, 100)) return false;
    if (!filled(documentType, 500)) return false;
    if (!filled(principalNames, 2000)) return false;
    if (!filled(purposeOfRequest, 2000)) return false;
    if (!filled(entryRequested, 200)) return false;
    if ((witnessNames ?? '').length > 2000) return false;
    if ((lawEnforcementNotes ?? '').length > 2000) return false;
    if (lawEnforcementCourtOrderAttached &&
        (lawEnforcementNotes ?? '').trim().isEmpty) {
      return false;
    }
    return true;
  }

  Map<String, Object?> toJson() => <String, Object?>{
    'requestingPartyIdentityCheck': requestingPartyIdentityCheck.trim(),
    'notarialActDate': notarialActDate.trim(),
    'documentType': documentType.trim(),
    'principalNames': principalNames.trim(),
    if ((witnessNames ?? '').trim().isNotEmpty)
      'witnessNames': witnessNames!.trim(),
    'purposeOfRequest': purposeOfRequest.trim(),
    'entryRequested': entryRequested.trim(),
    'lawEnforcementCourtOrderAttached': lawEnforcementCourtOrderAttached,
    if ((lawEnforcementNotes ?? '').trim().isNotEmpty)
      'lawEnforcementNotes': lawEnforcementNotes!.trim(),
    'paymentMethod': paymentMethod.wireName,
  };
}

/// The certified-copy request and its money, as the server reports them (NPR-6).
class CertifiedCopyRequest {
  const CertifiedCopyRequest({
    required this.id,
    required this.outcome,
    this.refusalReason,
    this.quotedFeePhp,
    this.quoteSentAt,
    this.paymentRequired = false,
    this.paymentPaid = false,
    this.walletBalancePhp,
  });

  final String id;
  final CtcOutcome? outcome;

  /// The ENP's words when it refused. Shown verbatim; never paraphrased.
  final String? refusalReason;

  /// Integer pesos, and the **server's**. A client that computed its own would quote a
  /// figure the wallet debit then refused.
  final int? quotedFeePhp;
  final DateTime? quoteSentAt;
  final bool paymentRequired;
  final bool paymentPaid;

  /// The active workspace's wallet balance. Null when the server did not say, which is not
  /// zero and is not "affordable".
  final int? walletBalancePhp;

  /// Whether the ENP has priced it.
  bool get isQuoted => quotedFeePhp != null && quotedFeePhp! > 0;

  /// Whether the wallet covers the quoted fee.
  ///
  /// An unreported balance is **not** an affordable one: the funding path is offered
  /// rather than a debit the server would refuse.
  bool get walletCovers {
    final int? balance = walletBalancePhp;
    final int? fee = quotedFeePhp;
    return balance != null && fee != null && balance >= fee;
  }

  /// Which of the five client-facing states this is.
  CtcStage get stage {
    switch (outcome) {
      case null:
        return CtcStage.unknown;
      case CtcOutcome.granted:
        return CtcStage.granted;
      case CtcOutcome.refused:
        return CtcStage.refused;
      case CtcOutcome.pending:
        if (paymentPaid) return CtcStage.paidAwaitingGrant;
        if (!paymentRequired || !isQuoted) return CtcStage.awaitingQuote;
        return walletCovers
            ? CtcStage.paymentDue
            : CtcStage.insufficientBalance;
    }
  }

  static CertifiedCopyRequest? fromJson(Map<String, Object?> json) {
    final Object? id = json['id'];
    if (id is! String || id.isEmpty) return null;
    final Object? fee = json['quotedFeePhp'];
    final Object? balance = json['walletBalancePhp'];
    final Object? sentAt = json['quoteSentAt'];
    return CertifiedCopyRequest(
      id: id,
      outcome: CtcOutcome.fromWire(json['outcome']),
      refusalReason: json['refusalReason'] as String?,
      quotedFeePhp: fee is num ? fee.toInt() : null,
      quoteSentAt: sentAt is String ? DateTime.tryParse(sentAt) : null,
      paymentRequired: json['paymentRequired'] == true,
      paymentPaid: json['paymentPaid'] == true,
      walletBalancePhp: balance is num ? balance.toInt() : null,
    );
  }
}

/// A client's request to void a notarial entry — `SignedDocumentVoidRequestStatusEnum`.
enum VoidStage {
  /// No request exists; the action may be offered where the server permits it.
  available,

  /// Submitted, and the ENP has not decided.
  pending,

  /// The entry is void, with the ENP's recorded reason.
  voided,

  /// Unrecognised. Never treated as granted or absent.
  unknown;

  bool get allowsRequest => this == VoidStage.available;

  String labelOf(AppL10n l10n) => switch (this) {
    VoidStage.available => l10n.voidStageAvailable,
    VoidStage.pending => l10n.voidStagePending,
    VoidStage.voided => l10n.voidStageVoided,
    VoidStage.unknown => l10n.voidStageUnknown,
  };
}

/// The void request as the server reports it.
class VoidRequest {
  const VoidRequest({required this.stage, this.reason, this.voidReason});

  final VoidStage stage;

  /// The client's own reason, echoed back.
  final String? reason;

  /// The ENP's reason once the entry is void.
  final String? voidReason;

  /// The bound the contract puts on a client's reason: 1..2000 characters.
  static bool isAcceptableReason(String value) {
    final String trimmed = value.trim();
    return trimmed.isNotEmpty && trimmed.length <= 2000;
  }

  static VoidRequest fromJson(Map<String, Object?>? json) {
    if (json == null) return const VoidRequest(stage: VoidStage.available);
    final Object? status = json['status'];
    return VoidRequest(
      stage: switch (status) {
        'pending' => VoidStage.pending,
        'voided' => VoidStage.voided,
        // An unrecognised status is not "no request": offering the action again would
        // submit a duplicate the server refuses.
        _ => VoidStage.unknown,
      },
      reason: json['reason'] as String?,
      voidReason: json['voidReason'] as String?,
    );
  }
}
