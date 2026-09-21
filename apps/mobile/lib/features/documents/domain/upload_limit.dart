/// The server's aggregate upload cap for one notarisation request (NPR-1).
///
/// **Transcribed from `document-upload-limit.ts`**, which is where the tiers and the prices
/// are decided. The values are repeated here because Flutter cannot import the contract, and
/// nowhere else in the app may restate them: the screen reads the *server's* answer from
/// [UploadLimitStatus] and uses these only to name a tier the server already offered.
library;

/// The free tier every request starts on.
const int uploadLimitBaseMb = 15;

/// The first paid tier.
const int uploadLimitMidMb = 25;

/// The largest tier the platform sells.
const int uploadLimitMaxMb = 50;

/// `bytesForUploadLimitMb` — megabytes are binary here, as the server computes them.
int bytesForUploadLimitMb(int mb) => mb <= 0 ? 0 : mb * 1024 * 1024;

/// One upgrade the server says this client may buy.
///
/// **Never constructed from a local price table.** `resolveUploadLimitUpgradePricePhp` is
/// the server's, and a client that computed its own would quote a figure the wallet debit
/// then refused — the "neither client may invent fees" rule, in the one place it is easiest
/// to break.
class UploadLimitUpgrade {
  const UploadLimitUpgrade({
    required this.targetLimitMb,
    required this.amountPhp,
  });

  final int targetLimitMb;

  /// Integer pesos, as everywhere else in this product.
  final int amountPhp;

  int get targetBytes => bytesForUploadLimitMb(targetLimitMb);

  static UploadLimitUpgrade? fromJson(Map<String, Object?> json) {
    final Object? target = json['targetLimitMb'];
    final Object? amount = json['amountPhp'];
    if (target is! num || amount is! num) return null;
    if (target <= 0 || amount <= 0) return null;
    return UploadLimitUpgrade(
      targetLimitMb: target.toInt(),
      amountPhp: amount.toInt(),
    );
  }

  @override
  bool operator ==(Object other) =>
      other is UploadLimitUpgrade &&
      other.targetLimitMb == targetLimitMb &&
      other.amountPhp == amountPhp;

  @override
  int get hashCode => Object.hash(targetLimitMb, amountPhp);
}

/// What the server says this client's cap is, and what raising it would cost.
///
/// **The whole of it comes from `GET /document-review-requests/upload-limit/payment-status`.**
/// A client that guessed any part — the current cap, the price, the balance, or whether a
/// payment had already succeeded — would either block an upload the server would have
/// accepted or start a debit the server would refuse.
class UploadLimitStatus {
  const UploadLimitStatus({
    required this.currentLimitMb,
    this.upgrades = const <UploadLimitUpgrade>[],
    this.paid = false,
    this.paymentIntentId,
    this.availableBalancePhp,
  });

  /// What a client sees before the server has answered.
  ///
  /// The base tier, with no upgrade offered: refusing an oversized file is honest even
  /// without the status, but offering to *sell* an upgrade the server has not confirmed
  /// would be inventing a fee.
  const UploadLimitStatus.unknown()
    : currentLimitMb = uploadLimitBaseMb,
      upgrades = const <UploadLimitUpgrade>[],
      paid = false,
      paymentIntentId = null,
      availableBalancePhp = null;

  final int currentLimitMb;
  final List<UploadLimitUpgrade> upgrades;

  /// Whether an upgrade payment has already succeeded and is waiting to be consumed.
  final bool paid;

  /// The succeeded intent to send as `uploadLimitPaymentIntentId`. Consumed on create.
  final String? paymentIntentId;

  /// The active workspace's wallet balance, in integer pesos. Null when unreported.
  final int? availableBalancePhp;

  int get maxBytes => bytesForUploadLimitMb(currentLimitMb);

  /// Whether this status is worth offering the client an upgrade from.
  bool get offersUpgrade => upgrades.isNotEmpty;

  /// The succeeded intent id, or null when there is nothing to claim.
  ///
  /// **`paid` and an id, not either alone.** An id without a succeeded payment is an
  /// abandoned attempt, and claiming it on create would ask the server to consume a
  /// payment that never landed.
  String? get consumableIntentId =>
      paid && (paymentIntentId ?? '').isNotEmpty ? paymentIntentId : null;

  /// Whether the wallet covers [upgrade]. Null balance means the server did not say, and
  /// an unknown balance is not an affordable one — the funding path is offered instead of
  /// a debit that would be refused.
  bool canAfford(UploadLimitUpgrade upgrade) {
    final int? balance = availableBalancePhp;
    return balance != null && balance >= upgrade.amountPhp;
  }

  static UploadLimitStatus fromJson(Map<String, Object?> json) {
    final Object? current = json['currentLimitMb'];
    final Object? options = json['upgradeOptions'];
    final Object? balance = json['availableBalancePhp'];
    return UploadLimitStatus(
      // An unrecognised cap falls back to the free tier rather than to "no limit": a
      // client that assumed the best about a value it does not understand is one that
      // uploads twenty megabytes and is refused by the server after spending the data.
      currentLimitMb: current is num && current > 0
          ? current.toInt()
          : uploadLimitBaseMb,
      upgrades: <UploadLimitUpgrade>[
        if (options is List)
          for (final Object? row in options)
            if (row is Map<String, Object?>)
              if (UploadLimitUpgrade.fromJson(row) case final UploadLimitUpgrade u)
                u,
      ],
      paid: json['paid'] == true,
      paymentIntentId: json['paymentIntentId'] as String?,
      availableBalancePhp: balance is num ? balance.toInt() : null,
    );
  }
}
