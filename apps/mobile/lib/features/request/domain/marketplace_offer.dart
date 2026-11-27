import 'package:flutter/foundation.dart';

/// Where one open-pool offer has got to (`DocumentReviewOfferStatusEnum`).
enum MarketplaceOfferStatus {
  /// Still standing, and still choosable.
  active('active'),

  /// The client picked this one; the request now carries a quote.
  accepted('accepted'),

  /// The notary took it back.
  withdrawn('withdrawn');

  const MarketplaceOfferStatus(this.wireName);

  final String wireName;

  static MarketplaceOfferStatus? fromWire(String? wire) {
    for (final MarketplaceOfferStatus status in MarketplaceOfferStatus.values) {
      if (status.wireName == wire) return status;
    }
    return null;
  }
}

/// One notary's bid on an open-pool request (`DocumentReviewOfferSchema`).
///
/// **The request keeps `status: "open"` while these exist**, which is the whole reason this
/// type had to be built: the phone read the request's status and nothing else, so a request
/// with three offers against it was indistinguishable from one nobody had looked at. The
/// server has carried `offers` on every request it shapes from the start
/// (`document-review-requests.service.ts:4372`); only the client never read them.
///
/// **Choosing one is a server operation, not a local one.** `POST
/// /document-review-requests/{id}/select-offer` assigns the ENP and materialises the quote,
/// after which the request reaches `quote_sent` and every screen that already existed —
/// the price, accept, decline, pay — takes over unchanged.
@immutable
class MarketplaceOffer {
  const MarketplaceOffer({
    required this.id,
    required this.requestId,
    required this.enpId,
    required this.enpName,
    required this.status,
    required this.totalPhp,
    this.notes,
    this.proposedSlots = const <DateTime>[],
    this.durationMinutes,
    this.enpRecordingRequested = false,
    this.createdAt,
  });

  final String id;
  final String requestId;
  final String enpId;

  /// The notary's name as the server resolved it. The server falls back to "ENP" rather
  /// than sending null, so this is never empty.
  final String enpName;

  final MarketplaceOfferStatus status;

  /// What this notary is asking, in whole pesos.
  final int totalPhp;

  final String? notes;

  /// The times this notary offered, already parsed. Empty is normal: a quote may leave the
  /// scheduling to the server.
  final List<DateTime> proposedSlots;

  final int? durationMinutes;

  final bool enpRecordingRequested;

  final DateTime? createdAt;

  bool get isActive => status == MarketplaceOfferStatus.active;

  /// **Null for anything that is not a well-formed offer**, rather than a placeholder.
  ///
  /// An offer with no id, no notary or an unreadable status cannot be chosen — `selectOffer`
  /// would be sent a string the server does not know — so drawing a row for it would be
  /// drawing a control that cannot work (`WN-089`).
  static MarketplaceOffer? fromJson(Map<String, Object?> json) {
    final Object? id = json['id'];
    final Object? requestId = json['reviewRequestId'];
    final Object? enpId = json['enpId'];
    if (id is! String || id.isEmpty) return null;
    if (requestId is! String || requestId.isEmpty) return null;
    if (enpId is! String || enpId.isEmpty) return null;

    final MarketplaceOfferStatus? status = MarketplaceOfferStatus.fromWire(
      json['status'] as String?,
    );
    if (status == null) return null;

    final Object? name = json['enpName'];
    final Object? total = json['quoteTotalPhp'];
    final Object? notes = json['quoteNotes'];
    final Object? slots = json['quoteProposedSlots'];
    final Object? duration = json['quoteDurationMinutes'];

    return MarketplaceOffer(
      id: id,
      requestId: requestId,
      enpId: enpId,
      enpName: name is String && name.trim().isNotEmpty ? name.trim() : enpId,
      status: status,
      totalPhp: total is num ? total.toInt() : 0,
      notes: notes is String && notes.trim().isNotEmpty ? notes.trim() : null,
      proposedSlots: <DateTime>[
        if (slots is List)
          for (final Object? slot in slots)
            if (slot is String)
              if (DateTime.tryParse(slot) case final DateTime at) at.toUtc(),
      ],
      durationMinutes: duration is num && duration > 0
          ? duration.toInt()
          : null,
      enpRecordingRequested: json['enpRecordingRequested'] == true,
      createdAt: json['createdAt'] is String
          ? DateTime.tryParse(json['createdAt']! as String)?.toUtc()
          : null,
    );
  }

  /// Every readable offer on a request payload, in the order the server sent them.
  static List<MarketplaceOffer> listFrom(Object? raw) => <MarketplaceOffer>[
    if (raw is List)
      for (final Object? entry in raw)
        if (entry is Map<String, Object?>)
          if (MarketplaceOffer.fromJson(entry) case final MarketplaceOffer o) o,
  ];

  /// How many offers on a request are still choosable.
  static int activeCount(Object? raw) =>
      listFrom(raw).where((MarketplaceOffer o) => o.isActive).length;

  @override
  bool operator ==(Object other) =>
      other is MarketplaceOffer &&
      other.id == id &&
      other.status == status &&
      other.totalPhp == totalPhp &&
      other.enpName == enpName;

  @override
  int get hashCode => Object.hash(id, status, totalPhp, enpName);
}

/// What one request's pool looks like right now.
///
/// **The closing time travels with the offers** because it is the one fact that makes the
/// list urgent, and it arrives on the same payload: a request whose `offersOpenUntil` has
/// passed stops being visible to notaries, so an unchosen pool quietly stops growing.
@immutable
class MarketplaceOfferBoard {
  const MarketplaceOfferBoard({required this.offers, this.closesAt});

  const MarketplaceOfferBoard.empty()
    : offers = const <MarketplaceOffer>[],
      closesAt = null;

  final List<MarketplaceOffer> offers;

  /// Null where the server sent none, which is a real state and not an error — the
  /// window is nullable in the contract and a null one is how a request becomes invisible
  /// to every notary.
  final DateTime? closesAt;

  /// The only ones the user can act on.
  List<MarketplaceOffer> get choosable =>
      offers.where((MarketplaceOffer o) => o.isActive).toList();

  static MarketplaceOfferBoard fromRequestJson(Map<String, Object?> json) =>
      MarketplaceOfferBoard(
        offers: MarketplaceOffer.listFrom(json['offers']),
        closesAt: json['offersOpenUntil'] is String
            ? DateTime.tryParse(json['offersOpenUntil']! as String)?.toLocal()
            : null,
      );
}
