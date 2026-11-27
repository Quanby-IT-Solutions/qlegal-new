/// How the notary asked to be paid directly (`ExternalPaymentMethodEnum`).
enum ExternalPaymentMethod {
  gcash('gcash'),
  maya('maya'),
  bankTransfer('bank_transfer');

  const ExternalPaymentMethod(this.wireName);

  final String wireName;

  static ExternalPaymentMethod? fromWire(Object? value) {
    for (final ExternalPaymentMethod method in values) {
      if (method.wireName == value) return method;
    }
    return null;
  }
}

/// Where the client's proof of a direct payment has got to
/// (`ExternalPaymentProofStatusEnum`).
enum ExternalProofStatus {
  /// Nothing sent yet: the form is shown.
  awaitingProof('awaiting_proof'),

  /// Sent, and the notary has not confirmed it.
  submitted('submitted'),

  /// The notary could not confirm it; the client may send a new one.
  rejected('rejected');

  const ExternalProofStatus(this.wireName);

  final String wireName;

  static ExternalProofStatus? fromWire(Object? value) {
    for (final ExternalProofStatus status in values) {
      if (status.wireName == value) return status;
    }
    return null;
  }
}

/// The notary's direct-payment details and the state of the client's proof
/// (`ExternalQuotePaymentSummarySchema`).
///
/// **Every field is tolerated absent.** The summary is new on the server, and a missing
/// proof status reads as "awaiting proof": showing the form to someone whose proof is
/// already in is recoverable (the server refuses a second one), while hiding it from
/// someone who still owes one is not.
class ExternalQuotePayment {
  const ExternalQuotePayment({
    required this.proofStatus,
    this.method,
    this.accountName,
    this.accountNumber,
    this.bankName,
    this.instructions,
    this.referenceNo,
    this.rejectionReason,
    this.hasProof = false,
  });

  final ExternalPaymentMethod? method;
  final String? accountName;
  final String? accountNumber;
  final String? bankName;
  final String? instructions;
  final ExternalProofStatus proofStatus;
  final String? referenceNo;
  final String? rejectionReason;
  final bool hasProof;

  /// Whether a bank transfer, which has a bank and an account number rather than a mobile
  /// number.
  bool get isBank => method == ExternalPaymentMethod.bankTransfer;

  /// Whether the form is on offer: no proof yet, or the last one was rejected.
  bool get canSubmitProof =>
      proofStatus == ExternalProofStatus.awaitingProof ||
      proofStatus == ExternalProofStatus.rejected;

  static ExternalQuotePayment? fromJson(Object? body) {
    if (body is! Map<String, Object?>) return null;
    final Object? rawDetails = body['details'];
    final Map<String, Object?> details = rawDetails is Map<String, Object?>
        ? rawDetails
        : const <String, Object?>{};
    return ExternalQuotePayment(
      method: ExternalPaymentMethod.fromWire(details['method']),
      accountName: _text(details['accountName']),
      accountNumber: _text(details['accountNumber']),
      bankName: _text(details['bankName']),
      instructions: _text(details['instructions']),
      proofStatus:
          ExternalProofStatus.fromWire(body['proofStatus']) ??
          ExternalProofStatus.awaitingProof,
      referenceNo: _text(body['referenceNo']),
      rejectionReason: _text(body['rejectionReason']),
      hasProof: body['hasProof'] == true,
    );
  }

  static String? _text(Object? value) =>
      value is String && value.trim().isNotEmpty ? value.trim() : null;
}

/// The limits on the proof, as the server enforces them.
class ExternalProofRules {
  const ExternalProofRules._();

  /// `referenceNo` is trimmed, 1 to 100 characters.
  static const int maxReferenceLength = 100;

  /// 10 MB, the upload route's ceiling.
  static const int maxBytes = 10 * 1024 * 1024;

  /// PDF, PNG, JPEG and WEBP. HEIC is re-encoded to JPEG by the picker before this runs.
  static const Set<String> mimeTypes = <String>{
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/webp',
  };

  static bool acceptsType(String mimeType) => mimeTypes.contains(mimeType);
}
