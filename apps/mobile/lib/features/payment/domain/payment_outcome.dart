/// What the server says about a payment — `PaymentIntentStatusEnum`.
enum PaymentStatus {
  pending('pending'),
  processing('processing'),
  succeeded('succeeded'),
  failed('failed'),
  refunded('refunded'),
  cancelled('cancelled');

  const PaymentStatus(this.wireName);

  final String wireName;

  static PaymentStatus? fromWire(String? value) {
    for (final PaymentStatus status in values) {
      if (status.wireName == value) return status;
    }
    return null;
  }
}

/// The five states the user is shown (REQ-2, FR-REQ-07).
///
/// **Four map from a server status; the fifth is the client's own.** `succeeded`,
/// `failed` and `cancelled` map one-to-one, `pending`/`processing` collapse to one wait —
/// but there is **no `timeout` status on the server**, and there could not be: a timeout is
/// the client deciding it has waited long enough for an answer that never came. The
/// criterion asks for five distinct screens, and this is where the fifth comes from.
/// Recorded as `WN-046`.
///
/// **There is also a sixth server status with no screen.** `refunded` is not among the five
/// the criterion names. It is mapped to [succeeded]'s screen with the refund stated,
/// because a user whose money came back has certainly *paid* — telling them "not paid"
/// would be the ambiguity FR-REQ-07 exists to remove.
enum PaymentOutcome {
  /// Paid. A reference number is shown and the receipt is retrievable (FR-REQ-08).
  succeeded,

  /// The gateway refused. Recoverable, and says how.
  failed,

  /// The user backed out at the gateway. **Not a failure** — nothing went wrong, and
  /// showing a red error to someone who changed their mind is the app blaming them.
  cancelled,

  /// The client stopped waiting. Distinct from [pending] because the advice differs:
  /// pending says "we're checking", timeout says "we don't know yet, and here is how to
  /// find out".
  timedOut,

  /// The gateway has the payment and has not settled it. Polled to resolution — the
  /// technical note forbids leaving the user on an indeterminate screen.
  pending;

  /// Whether the user has definitely paid.
  bool get isPaid => this == PaymentOutcome.succeeded;

  /// Whether trying again is the right offer.
  ///
  /// **Never for [pending] or [timedOut].** A second payment while the first is still in
  /// flight is how a user is charged twice, and it is exactly what a "Try again" button on
  /// a waiting screen invites.
  bool get offersRetry =>
      this == PaymentOutcome.failed || this == PaymentOutcome.cancelled;

  /// Whether the app should keep asking the server.
  bool get resolvesByPolling => this == PaymentOutcome.pending;

  static PaymentOutcome fromStatus(PaymentStatus status) => switch (status) {
    PaymentStatus.succeeded => PaymentOutcome.succeeded,
    // A refund means the payment happened. See the class comment.
    PaymentStatus.refunded => PaymentOutcome.succeeded,
    PaymentStatus.failed => PaymentOutcome.failed,
    PaymentStatus.cancelled => PaymentOutcome.cancelled,
    PaymentStatus.pending || PaymentStatus.processing => PaymentOutcome.pending,
  };
}

/// A payment in progress or concluded (REQ-2, FR-REQ-06..08).
class PaymentAttempt {
  const PaymentAttempt({
    required this.intentId,
    required this.outcome,
    required this.amountPhp,
    this.referenceNumber,
    this.checkoutUrl,
    this.paidAt,
    this.isRefunded = false,
  });

  final String intentId;
  final PaymentOutcome outcome;
  final int amountPhp;

  /// What the user quotes to support, and what appears on the receipt (FR-REQ-08).
  ///
  /// **Nullable until the gateway issues one.** A success screen with an invented
  /// reference is worse than one that says the number is coming: the user writes it down
  /// and it matches nothing.
  final String? referenceNumber;

  /// Where the gateway's secure page lives (FR-REQ-06).
  final String? checkoutUrl;

  final DateTime? paidAt;

  /// Whether the money has since come back. Shown on the success screen rather than
  /// changing the outcome — see [PaymentOutcome].
  final bool isRefunded;

  bool get hasReference =>
      referenceNumber != null && referenceNumber!.trim().isNotEmpty;

  /// Whether the receipt can be fetched (FR-REQ-08).
  bool get hasReceipt => outcome.isPaid && hasReference;

  static PaymentAttempt? fromJson(Map<String, Object?> json) {
    final Object? id = json['paymentIntentId'] ?? json['id'];
    final PaymentStatus? status = PaymentStatus.fromWire(
      json['status'] as String?,
    );
    if (id is! String || status == null) return null;

    final Object? amount = json['totalFeePhp'] ?? json['amount'];
    return PaymentAttempt(
      intentId: id,
      outcome: PaymentOutcome.fromStatus(status),
      amountPhp: amount is int ? amount : (amount is num ? amount.toInt() : 0),
      referenceNumber: json['referenceNumber'] as String?,
      checkoutUrl: json['checkoutUrl'] as String?,
      paidAt: DateTime.tryParse(json['paidAt'] as String? ?? ''),
      isRefunded: status == PaymentStatus.refunded,
    );
  }

  PaymentAttempt copyWith({
    PaymentOutcome? outcome,
    String? referenceNumber,
    DateTime? paidAt,
  }) => PaymentAttempt(
    intentId: intentId,
    outcome: outcome ?? this.outcome,
    amountPhp: amountPhp,
    referenceNumber: referenceNumber ?? this.referenceNumber,
    checkoutUrl: checkoutUrl,
    paidAt: paidAt ?? this.paidAt,
    isRefunded: isRefunded,
  );
}

/// How long the client waits for a pending payment before calling it a timeout.
///
/// **Five minutes, matching SF-23's floor.** Short enough that nobody is left watching a
/// spinner for an hour, long enough that a slow gateway settlement is not reported as a
/// problem — and the same number the rest of the product uses for "no step may time out
/// under five minutes", so the user's experience of waiting is consistent.
class PaymentPolling {
  const PaymentPolling._();

  static const Duration limit = Duration(minutes: 5);

  /// How often to ask. **Not a tight loop**: PERF-08 bounds battery, and a payment that
  /// settles in three seconds is not helped by being asked ten times a second.
  static const Duration interval = Duration(seconds: 3);

  static bool hasTimedOut(DateTime startedAt, DateTime now) =>
      now.difference(startedAt) >= limit;
}
