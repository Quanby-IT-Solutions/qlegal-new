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
    this.qreditsConsumed = 0,
    this.qreditsFeePhp = 0,
    this.processingFeeLabel,
  });

  final int notarialFeePhp;

  /// Flat session Qredits consumed (1 per signer), pass-through billed in PHP.
  ///
  /// **PAL-16.** Absent on the old wire shape (a quote with no session fee), so it
  /// defaults to zero rather than being required — the same treatment the server gives it
  /// (`z.number().int().nonnegative().default(0)` in `MeetingFeeBreakdownSchema`).
  final int qreditsConsumed;

  /// `qreditsConsumed × TOKEN_PHP_PER_TOKEN` — the client-paid Qredits line (PAL-16).
  ///
  /// Rendered as its own row on the web client (`MeetingFeeBreakdownView`'s "Platform
  /// fee") whenever it is above zero, and must count towards [isConsistent] the same way:
  /// the server's own total already includes it
  /// (`notarial + qreditsFeePhp + convenienceFeePhp + processingFeePhp + vatPhp`).
  final int qreditsFeePhp;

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
  ///
  /// **Mirrors the server's formula exactly** (`meeting-payment-breakdown.ts`):
  /// `notarial + qreditsFeePhp + convenienceFeePhp + processingFeePhp + vatPhp`. Before
  /// PAL-16 this summed four of the five parts, so any quote carrying a Qredits fee failed
  /// this check and the whole card vanished even though the quote was correct.
  bool get isConsistent =>
      notarialFeePhp +
          qreditsFeePhp +
          convenienceFeePhp +
          processingFeePhp +
          vatPhp ==
      totalPhp;

  /// The same breakdown without the AltPayNet processing fee, as the server prices a
  /// quote paid directly to the notary, through PayMongo, or in cash (backend
  /// appointmentPricing with includeProcessingFee false, quote-einvoice.service.ts:776).
  ///
  /// Before any method is chosen the server prices the open quote with the card MDR
  /// (3% of notarial + platform), so this undoes it: VAT is the server's 12% of
  /// (notarial + platform + processing), so the VAT on the processing fee is
  /// 12% of it, rounded as the server rounds.
  FeeBreakdown withoutProcessingFee() {
    if (processingFeePhp <= 0) return this;
    final int base =
        notarialFeePhp + qreditsFeePhp + convenienceFeePhp + processingFeePhp;
    final int vatOnProcessing = base > 0
        ? vatPhp - ((vatPhp * (base - processingFeePhp)) / base).round()
        : 0;
    return FeeBreakdown(
      notarialFeePhp: notarialFeePhp,
      qreditsConsumed: qreditsConsumed,
      qreditsFeePhp: qreditsFeePhp,
      convenienceFeePhp: convenienceFeePhp,
      processingFeePhp: 0,
      vatPhp: vatPhp - vatOnProcessing,
      totalPhp: totalPhp - processingFeePhp - vatOnProcessing,
    );
  }

  /// Whether this quote is paid without the processing fee: directly to the notary,
  /// by card or QR Ph through PayMongo, or in cash. AltPayNet online payment keeps it.
  static bool channelHasNoProcessingFee(
    String? channel, {
    bool paysDirectly = false,
  }) =>
      paysDirectly ||
      channel == 'external' ||
      channel == 'paymongo' ||
      channel == 'cash';

  static FeeBreakdown? fromJson(Map<String, Object?> json) {
    int? asInt(String key) {
      final Object? value = json[key];
      return value is int ? value : (value is num ? value.toInt() : null);
    }

    final int? total = asInt('totalPhp');
    if (total == null) return null;
    return FeeBreakdown(
      notarialFeePhp: asInt('notarialFeePhp') ?? 0,
      qreditsConsumed: asInt('qreditsConsumed') ?? 0,
      qreditsFeePhp: asInt('qreditsFeePhp') ?? 0,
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
    this.legalSpecializations = const <String>[],
    this.avatarUrl,
    this.isOnline = false,
    this.kind,
    this.bionote,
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

  /// The areas of law a lawyer practises, as the directory names them ("Corporate Law").
  /// What a client choosing a lawyer for a consultation compares (CON-22).
  final List<String> legalSpecializations;

  /// The profile photo from the directory (`avatarUrl`), as the server sent it. Read
  /// through [photoUri], which only answers a URL the app can actually load.
  final String? avatarUrl;

  /// Live presence from the directory (`isOnline`, WebSocket heartbeat within 3 minutes).
  final bool isOnline;

  /// `enp` or `lawyer`, as the server decides it. Null on an older cached entry.
  final String? kind;

  /// The short biography from the lawyer's or ENP's profile (`bionote`).
  final String? bionote;

  /// Whether the server called this person a lawyer (course done, not yet commissioned).
  bool get isLawyer => kind == 'lawyer';

  /// [avatarUrl] when it is an `https://` URL, or a same-origin path resolved against
  /// [apiOrigin]; null for anything else, which draws the initials instead.
  String? photoUri(String apiOrigin) {
    final String? url = avatarUrl?.trim();
    if (url == null || url.isEmpty) return null;
    if (url.startsWith('https://')) return fullSizeGoogleAvatar(url);
    if (url.startsWith('/')) return '$apiOrigin$url';
    return null;
  }

  /// A Google account picture (Sign in with Google) is stored with the size Google's
  /// default asks for, `=s96-c`: a 96x96 thumbnail. Drawn on an Our ENPs card (about
  /// 150 wide, times the screen's pixel ratio) it is stretched several times over and
  /// looks blurry, whatever the filter quality. `=s0` is the original upload.
  static String fullSizeGoogleAvatar(String url) {
    final Uri? uri = Uri.tryParse(url);
    if (uri == null || !uri.host.endsWith('.googleusercontent.com')) return url;
    return url.replaceFirst(RegExp(r'=s\d+(-[\w-]+)?$'), '=s0');
  }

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
