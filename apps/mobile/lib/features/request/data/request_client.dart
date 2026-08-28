import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/request_draft.dart';

/// One thing this notary will notarise, and what they charge for it.
///
/// Transcribed from `EnpDocumentTypeSchema`. **Per-notary, and priced** — the same act
/// costs different amounts at different ENPs, which is why the list cannot be a constant
/// and cannot be fetched before the notary is chosen.
class RequestDocumentType {
  const RequestDocumentType({
    required this.id,
    required this.name,
    required this.pricePhp,
  });

  final String id;
  final String name;
  final int pricePhp;

  static RequestDocumentType? fromJson(Map<String, Object?> json) {
    final Object? id = json['id'];
    final Object? name = json['name'];
    if (id is! String || id.isEmpty) return null;
    // Inactive types are the notary's retired price list. Offering one produces a booking
    // at a price they no longer honour.
    if (json['isActive'] == false) return null;
    final Object? price = json['pricePhp'];
    return RequestDocumentType(
      id: id,
      name: name is String && name.trim().isNotEmpty ? name.trim() : id,
      pricePhp: price is int ? price : (price is num ? price.toInt() : 0),
    );
  }
}

/// The appointment that now exists, as the user needs to see it.
class SubmittedRequest {
  const SubmittedRequest({
    required this.id,
    this.reference,
    this.status,
    this.wasAlreadyCreated = false,
  });

  final String id;

  /// What the user quotes to support. Falls back to [id] — never blank, because a
  /// confirmation with nothing to write down is one the user cannot follow up.
  final String? reference;

  final String? status;

  /// True when this appointment was found rather than created — see
  /// [HttpRequestClient.submit].
  final bool wasAlreadyCreated;

  String get displayReference => reference ?? id;

  static SubmittedRequest? fromJson(
    Map<String, Object?> json, {
    bool wasAlreadyCreated = false,
  }) {
    final Object? id = json['id'];
    if (id is! String || id.isEmpty) return null;
    return SubmittedRequest(
      id: id,
      reference: json['referenceNumber'] as String?,
      status: json['status'] as String?,
      wasAlreadyCreated: wasAlreadyCreated,
    );
  }
}

/// The notary's quote for a booking, itemised.
///
/// Transcribed from `MeetingPaymentStatusSchema`, of which this reads the part FR-REQ-06
/// needs. The rest of that schema is the payment mechanics WIR-15 owns.
class BookingQuote {
  const BookingQuote({
    required this.appointmentId,
    required this.isPaymentRequired,
    required this.totalFeePhp,
    required this.isPaid,
    this.breakdown,
    this.status,
  });

  final String appointmentId;
  final bool isPaymentRequired;
  final int totalFeePhp;
  final bool isPaid;

  /// Null when the server sent no itemisation — the total is then shown alone rather than
  /// beside a breakdown that does not explain it (FR-REQ-05).
  final FeeBreakdown? breakdown;

  final String? status;

  /// Whether the fee may be shown broken down.
  ///
  /// An itemisation that does not sum to the total is worse than none: it invites the user
  /// to believe they have seen every charge. [FeeBreakdown.isConsistent] is the same rule
  /// REQ-1 already applies on review.
  bool get isItemisable {
    final FeeBreakdown? parts = breakdown;
    if (parts == null || !parts.isConsistent) return false;
    // The itemisation must also agree with the amount actually being charged. A breakdown
    // that adds up to its own total while the quote asks for a different one explains a
    // price the user is not being asked to pay.
    return parts.totalPhp == totalFeePhp;
  }

  static BookingQuote? fromJson(Map<String, Object?> json) {
    final Object? id = json['appointmentId'];
    if (id is! String || id.isEmpty) return null;
    final Object? breakdown = json['breakdown'];
    final Object? total = json['totalFeePhp'];
    return BookingQuote(
      appointmentId: id,
      isPaymentRequired: json['required'] == true,
      totalFeePhp: total is int ? total : (total is num ? total.toInt() : 0),
      isPaid: json['paid'] == true,
      breakdown: breakdown is Map<String, Object?>
          ? FeeBreakdown.fromJson(breakdown)
          : null,
      status: json['status'] as String?,
    );
  }
}

/// What cancelling would actually cost, before it is done.
///
/// Transcribed from `ClientCancelPreviewSchema`. SF-24's rule is that a consequence is
/// stated before the action, and a cancellation fee discovered afterwards is exactly the
/// outcome that rule exists to prevent.
class CancelPreview {
  const CancelPreview({
    required this.appointmentId,
    required this.isFirstFreeCancellation,
    required this.cancellationFeePhp,
    required this.deferFeeToNextQuotePhp,
    required this.creditToTokenPhp,
  });

  final String appointmentId;
  final bool isFirstFreeCancellation;
  final int cancellationFeePhp;

  /// The fee is **not** charged now — it is added to the next paid quote. Saying "you will
  /// be charged ₱75" would be wrong about when, which is the part the user plans around.
  final int deferFeeToNextQuotePhp;

  /// What an already-made payment becomes: wallet credit, not a refund to the card.
  final int creditToTokenPhp;

  bool get isFree => cancellationFeePhp == 0 && deferFeeToNextQuotePhp == 0;

  static CancelPreview? fromJson(Map<String, Object?> json) {
    final Object? id = json['appointmentId'];
    if (id is! String || id.isEmpty) return null;
    int amount(String key) {
      final Object? value = json[key];
      return value is int ? value : (value is num ? value.toInt() : 0);
    }

    return CancelPreview(
      appointmentId: id,
      isFirstFreeCancellation: json['isFirstFreeCancellation'] == true,
      cancellationFeePhp: amount('cancellationFeePhp'),
      deferFeeToNextQuotePhp: amount('deferFeeToNextQuotePhp'),
      creditToTokenPhp: amount('creditToTokenPhp'),
    );
  }
}

/// Asking for a notary, being quoted, and getting out again (WIR-14).
abstract interface class RequestClient {
  /// What [enpId] will notarise, and at what price.
  Future<List<RequestDocumentType>> documentTypes(String enpId);

  /// Creates the appointment. See [HttpRequestClient.submit] for the duplicate rule.
  Future<SubmittedRequest> submit(RequestDraft draft);

  /// The fee breakdown for an appointment's quote.
  Future<BookingQuote> quote(String appointmentId);

  /// Accepts the quote. Explicit and separate — never folded into submission.
  Future<void> acceptQuote(String appointmentId);

  /// What cancelling would cost. Always called before [cancel].
  Future<CancelPreview> cancelPreview(String appointmentId);

  Future<void> cancel(String appointmentId, {required String reason});
}

/// The shipped implementation, reachable because of BEN-1.
class HttpRequestClient implements RequestClient {
  const HttpRequestClient(this._dio);

  final Dio _dio;

  static String get appointmentsEndpoint =>
      '${ApiConstants.versionedUrl}/appointments';
  static String get documentTypesEndpoint =>
      '${ApiConstants.versionedUrl}/enp-document-types';

  static String quoteEndpoint(String id) =>
      '$appointmentsEndpoint/$id/booking-quote/payment';
  static String acceptEndpoint(String id) =>
      '$appointmentsEndpoint/$id/booking-quote/accept';
  static String cancelPreviewEndpoint(String id) =>
      '$appointmentsEndpoint/$id/cancel-preview';
  static String cancelEndpoint(String id) => '$appointmentsEndpoint/$id/cancel';

  /// The header the key travels in.
  ///
  /// **The server does not read it yet** (`WN-075`). It is sent anyway so the day it does,
  /// no client release is needed; meanwhile [submit] enforces the same property from this
  /// side by looking before it creates.
  static const String idempotencyHeader = 'Idempotency-Key';

  @override
  Future<List<RequestDocumentType>> documentTypes(String enpId) async {
    final Response<Object?> response = await _dio.get<Object?>(
      documentTypesEndpoint,
      queryParameters: <String, Object?>{'enpId': enpId},
    );
    final Object? body = response.data;
    final Object? rows = body is Map<String, Object?> ? body['data'] : body;
    if (rows is! List) return const <RequestDocumentType>[];
    return rows
        .whereType<Map<String, Object?>>()
        .map(RequestDocumentType.fromJson)
        .nonNulls
        .toList();
  }

  /// Creates the appointment, **looking before it creates**.
  ///
  /// NFR-OFF-07 forbids retrying a non-idempotent request without confirmation, and the
  /// shell honours that: `POST` is not in the auto-retry allow-list. What it cannot prevent
  /// is the user pressing Submit again after a request that timed out — at which point
  /// nobody, client or user, knows whether the first one landed.
  ///
  /// The server has no idempotency support of any kind (`WN-075`), so this reconciles
  /// instead: a draft that has already been submitted once carries its key, and a second
  /// call lists the user's appointments and returns the matching one rather than creating a
  /// second booking for the same document, notary and time. Matching on those three is
  /// what the user would call "the same appointment" — an id cannot be used because the
  /// failed attempt never learned one.
  @override
  Future<SubmittedRequest> submit(RequestDraft draft) async {
    final String? enpId = draft.notaryId;
    if (enpId == null || enpId == RequestDraft.autoAssignedNotary) {
      // There is no auto-assignment route. Submitting an appointment with no ENP would be
      // rejected as a validation error the user cannot act on, so this refuses in terms
      // the wizard can explain instead (`WN-076`).
      throw FailureMapper.of(FailureKind.validation);
    }
    if (draft.documentTypeIds.isEmpty || draft.bookingDocumentIds.isEmpty) {
      throw FailureMapper.of(FailureKind.validation);
    }
    final DateTime? scheduledAt = draft.scheduledAt;
    if (scheduledAt == null) {
      // On-demand has no route of its own: the backend books a time. REQ-1 offers "as soon
      // as possible" as a *time*, so a draft reaching here without one is incomplete.
      throw FailureMapper.of(FailureKind.validation);
    }

    if (draft.wasSubmitted) {
      final SubmittedRequest? existing = await _findExisting(draft);
      if (existing != null) return existing;
    }

    final Response<Object?> response = await _dio.post<Object?>(
      appointmentsEndpoint,
      data: <String, Object?>{
        'enpId': enpId,
        'title': draft.documentTitle ?? draft.documentId,
        'scheduledAt': scheduledAt.toUtc().toIso8601String(),
        // The server's own default. Sent explicitly so a change to that default cannot
        // silently change what the user was shown on review.
        'durationMinutes': RequestDraft.defaultDurationMinutes,
        'notarizationType': draft.act?.wireName,
        'sessionMode': draft.mode?.wireName,
        'documentTypeIds': draft.documentTypeIds,
        'bookingDocuments': <Map<String, Object?>>[
          for (final String id in draft.bookingDocumentIds)
            <String, Object?>{'fileObjectId': id},
        ],
        if (draft.bookingInviteToken != null)
          'bookingInviteToken': draft.bookingInviteToken,
      },
      options: Options(
        headers: <String, Object?>{idempotencyHeader: draft.idempotencyKey},
      ),
    );

    final Object? body = response.data;
    final SubmittedRequest? created = body is Map<String, Object?>
        ? SubmittedRequest.fromJson(body)
        : null;
    if (created == null) {
      // A 2xx with no id means an appointment the user can never open again. Reporting
      // success would leave them believing it is booked.
      throw FailureMapper.of(FailureKind.server);
    }
    return created;
  }

  /// The appointment this draft already created, if it did.
  ///
  /// Failing to *look* is not failing to submit: if the list cannot be read, this returns
  /// null and the caller creates. A duplicate booking the user can cancel is a better
  /// outcome than a booking that never happened because a reconciliation read timed out.
  Future<SubmittedRequest?> _findExisting(RequestDraft draft) async {
    try {
      final Response<Object?> response = await _dio.get<Object?>(
        appointmentsEndpoint,
      );
      final Object? body = response.data;
      final Object? rows = body is Map<String, Object?>
          ? (body['items'] ?? body['data'])
          : body;
      if (rows is! List) return null;
      for (final Map<String, Object?> row
          in rows.whereType<Map<String, Object?>>()) {
        if (!_isSameBooking(row, draft)) {
          continue;
        }
        return SubmittedRequest.fromJson(row, wasAlreadyCreated: true);
      }
      return null;
    } on Object {
      return null;
    }
  }

  static bool _isSameBooking(Map<String, Object?> row, RequestDraft draft) {
    if (row['enpId'] != draft.notaryId) return false;
    final Object? scheduled = row['scheduledAt'];
    final DateTime? when = scheduled is String
        ? DateTime.tryParse(scheduled)
        : null;
    if (when == null || draft.scheduledAt == null) return false;
    final bool sameMoment = when.toUtc().isAtSameMomentAs(
      draft.scheduledAt!.toUtc(),
    );
    if (!sameMoment) return false;
    final Object? title = row['title'];
    return title is String &&
        title == (draft.documentTitle ?? draft.documentId);
  }

  @override
  Future<BookingQuote> quote(String appointmentId) async {
    final Response<Object?> response = await _dio.get<Object?>(
      quoteEndpoint(appointmentId),
    );
    final Object? body = response.data;
    final BookingQuote? quote = body is Map<String, Object?>
        ? BookingQuote.fromJson(body)
        : null;
    // A price the app cannot read is not a price it may guess at.
    if (quote == null) throw FailureMapper.of(FailureKind.server);
    return quote;
  }

  @override
  Future<void> acceptQuote(String appointmentId) async {
    await _dio.post<Object?>(acceptEndpoint(appointmentId));
  }

  @override
  Future<CancelPreview> cancelPreview(String appointmentId) async {
    final Response<Object?> response = await _dio.get<Object?>(
      cancelPreviewEndpoint(appointmentId),
    );
    final Object? body = response.data;
    final CancelPreview? preview = body is Map<String, Object?>
        ? CancelPreview.fromJson(body)
        : null;
    // Refuses rather than defaulting to "free". A cancellation whose cost is discovered
    // afterwards is the failure SF-24 exists to prevent, and an unreadable preview is not
    // evidence that there is nothing to disclose.
    if (preview == null) throw FailureMapper.of(FailureKind.server);
    return preview;
  }

  @override
  Future<void> cancel(String appointmentId, {required String reason}) async {
    await _dio.post<Object?>(
      cancelEndpoint(appointmentId),
      data: <String, Object?>{'reason': reason},
    );
  }
}

/// Used where a request must not be sent. Refuses, in every direction.
class UnavailableRequestClient implements RequestClient {
  const UnavailableRequestClient();

  @override
  Future<List<RequestDocumentType>> documentTypes(String enpId) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<SubmittedRequest> submit(RequestDraft draft) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<BookingQuote> quote(String appointmentId) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<void> acceptQuote(String appointmentId) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<CancelPreview> cancelPreview(String appointmentId) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<void> cancel(String appointmentId, {required String reason}) async =>
      throw FailureMapper.of(FailureKind.unknown);
}
