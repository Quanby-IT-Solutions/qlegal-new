/// What the notarisation costs, itemised (REQ-1, FR-REQ-05).
///
/// Transcribed from `MeetingFeeBreakdownSchema`. **Whole pesos** — the schema is
/// `z.number().int()` throughout, so the client uses `int` and never a `double`: a fee held
/// as floating point is a total that disagrees with the receipt by a centavo.
class FeeBreakdown {
  const FeeBreakdown({
    required this.notarialFeePhp,
    required this.convenienceFeePhp,
    required this.processingFeePhp,
    required this.vatPhp,
    required this.totalPhp,
    this.processingFeeLabel,
  });

  final int notarialFeePhp;
  final int convenienceFeePhp;
  final int processingFeePhp;
  final int vatPhp;

  /// What the user will actually pay.
  ///
  /// **The server's number, not a sum computed here.** If the parts and the total ever
  /// disagree, the server is right and the client must say so rather than quietly showing
  /// its own arithmetic — see [isConsistent].
  final int totalPhp;

  /// AltPayNet's MDR label, e.g. "QR Ph · ₱15 flat".
  final String? processingFeeLabel;

  /// Whether the itemisation adds up.
  ///
  /// **Checked rather than assumed.** FR-REQ-05 requires the total to be "inclusive of all
  /// charges", and the way that requirement fails in practice is a line item the client
  /// does not know about: the parts sum to less than the total, and the user is shown a
  /// breakdown that looks like it explains the price and does not. When this is false the
  /// review screen shows the total **without** a breakdown, because an incomplete
  /// itemisation is worse than none — it invites the user to believe they have seen
  /// everything.
  bool get isConsistent =>
      notarialFeePhp + convenienceFeePhp + processingFeePhp + vatPhp ==
      totalPhp;

  static FeeBreakdown? fromJson(Map<String, Object?> json) {
    int? asInt(String key) {
      final Object? value = json[key];
      return value is int ? value : (value is num ? value.toInt() : null);
    }

    final int? total = asInt('totalPhp');
    if (total == null) return null;
    return FeeBreakdown(
      notarialFeePhp: asInt('notarialFeePhp') ?? 0,
      convenienceFeePhp: asInt('convenienceFeePhp') ?? 0,
      processingFeePhp: asInt('processingFeePhp') ?? 0,
      vatPhp: asInt('vatPhp') ?? 0,
      totalPhp: total,
      processingFeeLabel: json['processingFeeLabel'] as String?,
    );
  }
}

/// One notary the user may choose (REQ-1, FR-REQ-01).
///
/// Transcribed from `NotaryDirectoryEntrySchema`. `GET /appointments/directory` exists, so
/// **selection is a real choice** rather than the automatic assignment the criterion allows
/// for as an alternative.
class NotaryOption {
  const NotaryOption({
    required this.id,
    required this.firstName,
    required this.lastName,
    required this.city,
    required this.province,
    required this.baseFeePhp,
    this.specializations = const <String>[],
    this.availableModes = const <String>[],
    this.rating,
    this.reviewCount,
  });

  final String id;
  final String firstName;
  final String lastName;
  final String city;
  final String province;
  final int baseFeePhp;
  final List<String> specializations;
  final List<String> availableModes;
  final double? rating;
  final int? reviewCount;

  String get fullName => '$firstName $lastName'.trim();

  String get place => '$city, $province';

  /// Whether this notary can do [act].
  ///
  /// An empty list means "not stated", which is **not** "none" — a directory entry that
  /// omits its specialisations should not vanish from every filter.
  bool performs(NotarialActFilter act) =>
      specializations.isEmpty || specializations.contains(act.wireName);

  bool offers(String mode) =>
      availableModes.isEmpty || availableModes.contains(mode);
}

/// The subset of [NotaryOption] filtering needs, so the domain does not depend on the l10n
/// layer that `NotarialAct` does.
typedef NotarialActFilter = ({String wireName});
