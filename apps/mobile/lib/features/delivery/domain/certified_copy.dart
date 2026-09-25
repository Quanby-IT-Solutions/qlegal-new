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

  /// Whether a sent quote is still unsettled.
  ///
  /// **Asked independently of the outcome, because a grant does not clear a debt.** The
  /// ENP may grant while the fee is outstanding — web's row says "CTC approved · payment
  /// due" and keeps view and download locked — so reading "granted" as "paid for" would
  /// hand over certified content the client has not paid for.
  ///
  /// **[paymentRequired] as well as [isQuoted], the same pair the pending branch of
  /// [stage] uses.** The server sets `paymentRequired` from `quoteSentAt`, so a fee
  /// recorded without a quote having been sent is not money owed — and reading the figure
  /// alone would lock a granted copy behind a debt nobody had asked for.
  bool get paymentOutstanding => paymentRequired && isQuoted && !paymentPaid;

  /// Whether the wallet covers the quoted fee.
  ///
  /// An unreported balance is **not** an affordable one: the funding path is offered
  /// rather than a debit the server would refuse.
  bool get walletCovers {
    final int? balance = walletBalancePhp;
    final int? fee = quotedFeePhp;
    return balance != null && fee != null && balance >= fee;
  }

  /// The same request with the money the payment route reports (`WN-253`).
  ///
  /// **The list does not carry a wallet balance.** `SignedDocumentCtcRequestSchema` has no
  /// `walletBalancePhp` — only `GET /signed/ctc/{id}/payment` does — so a row read from
  /// the list alone can never satisfy [walletCovers], and every quote resolved to
  /// "insufficient balance" with no figure and no way to pay. The ENP's decision stays the
  /// list's; the money comes from the route that owns it.
  CertifiedCopyRequest withMoney(
    CertifiedCopyRequest money,
  ) => CertifiedCopyRequest(
    id: id,
    outcome: outcome,
    refusalReason: refusalReason,
    quotedFeePhp: quotedFeePhp,
    quoteSentAt: quoteSentAt,
    paymentRequired: paymentRequired,
    // The payment route is where a wallet debit lands, so its answer is the fresher
    // of the two. Never downgraded to unpaid: the list may simply not have caught up.
    paymentPaid: paymentPaid || money.paymentPaid,
    walletBalancePhp: money.walletBalancePhp ?? walletBalancePhp,
  );

  /// Which of the five client-facing states this is.
  CtcStage get stage {
    switch (outcome) {
      case null:
        return CtcStage.unknown;
      case CtcOutcome.granted:
        // **Granted and still owed for is a payment state, not an access state**
        // (`WN-246`). Web keeps view and download locked behind `!paymentDue` whatever the
        // outcome says; collapsing this into `granted` would open certified content
        // against an unpaid quote.
        if (paymentOutstanding) {
          return walletCovers
              ? CtcStage.paymentDue
              : CtcStage.insufficientBalance;
        }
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

/// One finished notarized document as `GET /signed/documents` reports it (NPR-6).
///
/// **The row is the authority on what may be offered.** Web drives the whole
/// post-notarization surface from this one payload — the certified-copy request, its
/// money, the void request, and the registry entry the compliance form has to name — and
/// the phone now reads the same row rather than inferring any of it from the documents
/// list. A document with no row here is a document the server is not offering the
/// lifecycle for, and nothing is drawn for it.
class SignedDocumentRecord {
  const SignedDocumentRecord({
    required this.id,
    required this.appointmentId,
    required this.documentFileId,
    required this.documentTitle,
    required this.enpName,
    this.documentType,
    this.registryEntryHint,
    this.registryActId,
    this.ctc,
    this.voidRequest = const VoidRequest(stage: VoidStage.available),
  });

  /// `{appointmentId}:{documentFileId}`, the server's own key.
  final String id;

  final String appointmentId;
  final String documentFileId;
  final String documentTitle;

  /// The notary who performed the act. Named in the form's own description, because the
  /// request goes to a person rather than into a queue.
  final String enpName;

  final String? documentType;

  /// `Book 6 / Entry 103` — the registry label the compliance form's "entry requested"
  /// must carry. Prefilled and locked where the server supplied it, so a client cannot
  /// name an entry other than the one they are asking about.
  final String? registryEntryHint;

  /// The notarial book entry behind this document.
  ///
  /// **Void is offered only where one exists.** There is nothing to void without a
  /// registry entry, which is exactly the rule web applies (`canRequestVoid`).
  final String? registryActId;

  /// The latest certified-copy request, or null when none has been made.
  final CertifiedCopyRequest? ctc;

  final VoidRequest voidRequest;

  /// Where the certified copy has got to. No request is [CtcStage.available].
  CtcStage get ctcStage => ctc?.stage ?? CtcStage.available;

  bool get isVoided => voidRequest.stage == VoidStage.voided;

  /// Whether a certified copy may be asked for.
  ///
  /// **A refusal may be answered with a fresh request**, which is why this is not
  /// [CtcStage.allowsRequest] alone: web offers "Submit a new request" on a refused row,
  /// and a client whose first attempt was refused for a fixable reason otherwise has no
  /// way back. A request that is still moving is not offered again — the server would
  /// refuse the duplicate — and neither is one on a voided entry.
  bool get allowsCtcRequest =>
      !isVoided &&
      (ctcStage == CtcStage.available || ctcStage == CtcStage.refused);

  /// Whether the fee may be settled from the wallet now.
  bool get allowsCtcPayment => !isVoided && ctcStage.allowsPayment;

  /// Whether the certified content may be opened.
  ///
  /// A granted request that is still owed money does **not** qualify: see
  /// [CertifiedCopyRequest.paymentOutstanding].
  bool get allowsCtcAccess => !isVoided && ctcStage.allowsAccess;

  /// Whether somebody else still owes this document a decision.
  ///
  /// **The states the phone cannot learn about on its own** (`WN-249`). A quote, a grant
  /// and a refusal are all the ENP's acts, performed on another device, and the server
  /// emits nothing to the client when they happen — `decideEnbAccessRequest` writes the
  /// outcome and returns. Nothing arrives; the row has to be asked for again. This is what
  /// says whether asking again is worth doing.
  bool get awaitsDecision =>
      voidRequest.stage == VoidStage.pending ||
      switch (ctcStage) {
        CtcStage.awaitingQuote ||
        CtcStage.paymentDue ||
        CtcStage.insufficientBalance ||
        CtcStage.paidAwaitingGrant ||
        // An unrecognised outcome is worth re-reading: this build could not place it, and
        // the next answer may be one it can.
        CtcStage.unknown => true,
        CtcStage.available || CtcStage.granted || CtcStage.refused => false,
      };

  /// Whether the client may ask for the entry to be voided.
  bool get allowsVoidRequest =>
      (registryActId ?? '').trim().isNotEmpty &&
      voidRequest.stage.allowsRequest;

  static SignedDocumentRecord? fromJson(Map<String, Object?> json) {
    final Object? appointmentId = json['appointmentId'];
    final Object? documentFileId = json['documentFileId'];
    // Both ids or nothing: every route in this lifecycle is addressed by the pair, and a
    // row missing one of them is a row no action could be performed against.
    if (appointmentId is! String || appointmentId.isEmpty) return null;
    if (documentFileId is! String || documentFileId.isEmpty) return null;

    final Object? ctc = json['ctcRequest'];
    final Object? voided = json['voidRequest'];
    return SignedDocumentRecord(
      id: json['id'] as String? ?? '$appointmentId:$documentFileId',
      appointmentId: appointmentId,
      documentFileId: documentFileId,
      documentTitle: json['documentTitle'] as String? ?? '',
      enpName: json['enpName'] as String? ?? '',
      documentType: json['documentType'] as String?,
      registryEntryHint: json['registryEntryHint'] as String?,
      registryActId: json['registryActId'] as String?,
      ctc: ctc is Map<String, Object?>
          ? CertifiedCopyRequest.fromJson(ctc)
          : null,
      voidRequest: VoidRequest.fromJson(
        voided is Map<String, Object?> ? voided : null,
      ),
    );
  }

  /// The same row with a newer certified-copy state, leaving everything else alone.
  ///
  /// Used after a payment: the payment route answers with the money and nothing else, and
  /// discarding the registry fields to take it would empty the compliance prefill.
  SignedDocumentRecord withCtc(CertifiedCopyRequest? next) =>
      SignedDocumentRecord(
        id: id,
        appointmentId: appointmentId,
        documentFileId: documentFileId,
        documentTitle: documentTitle,
        enpName: enpName,
        documentType: documentType,
        registryEntryHint: registryEntryHint,
        registryActId: registryActId,
        ctc: next,
        voidRequest: voidRequest,
      );
}
