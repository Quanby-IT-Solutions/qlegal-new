import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/marketplace_offer.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/signing_plan.dart';

/// Where the user's documents come from (WIR-13, FR-DOC-05, FR-DOC-06, FR-DOC-09).
abstract interface class DocumentSource {
  Future<DocumentList> fetch();
}

/// The shipped implementation, reachable because of BEN-1.
///
/// **Three lists, one screen.** `GET /appointments` holds booked notarisations,
/// `GET /quicksign` holds signing projects, and `GET /document-review-requests` holds what
/// the user has sent to the open pool and no ENP has claimed yet. A user's documents are
/// the union, and no route alone answers "what have I sent you?".
///
/// **The third was missing, and it is the one a new upload lands in** (`WN-176`). A request
/// becomes an appointment only when an ENP approves it, so between sending and being
/// claimed the document existed on the server and appeared nowhere in the app: the
/// Documents tab said "No documents yet" to a user who had just watched one send.
///
/// Fetched together and merged, and a failure in one does not lose the others — showing
/// part of a list is better than showing none, so long as the list says it is incomplete.
class HttpDocumentSource implements DocumentSource {
  const HttpDocumentSource(this._dio);

  final Dio _dio;

  static String get appointmentsEndpoint =>
      '${ApiConstants.versionedUrl}/appointments';
  static String get quicksignEndpoint =>
      '${ApiConstants.versionedUrl}/quicksign';
  static String get reviewRequestsEndpoint =>
      '${ApiConstants.versionedUrl}/document-review-requests';

  @override
  Future<DocumentList> fetch() async {
    final (List<DocumentSummary> appointments, bool appointmentsFailed) =
        await _safely(_appointments);
    final (List<DocumentSummary> projects, bool projectsFailed) = await _safely(
      _quicksign,
    );
    final (List<DocumentSummary> waiting, bool waitingFailed) = await _safely(
      _reviewRequests,
    );

    // **Every source failing is not "you have no documents"** (`WN-176`).
    //
    // It is the same state `UnavailableDocumentSource` returns, and the rule is already
    // written down and tested for that class: *the unavailable source reports stale, not
    // empty*. This class broke it in the far more common case — a reachable app and an
    // unreachable API — so a dead backend was rendered as DOC-2's empty state, which
    // `DocumentListController` then persisted to the cache as fact.
    //
    // A **partial** failure stays fresh on purpose: those rows are current, the list is
    // merely incomplete, and marking it stale would put a "saved earlier" notice over
    // documents fetched a second ago.
    final bool everySourceFailed =
        appointmentsFailed && projectsFailed && waitingFailed;

    return DocumentList(
      documents: <DocumentSummary>[...appointments, ...projects, ...waiting]
        // Newest first, and a document with no date sorts last rather than first: an
        // unknown date is not "just now".
        ..sort((DocumentSummary a, DocumentSummary b) {
          final DateTime? left = a.updatedAt;
          final DateTime? right = b.updatedAt;
          if (left == null && right == null) return 0;
          if (left == null) return 1;
          if (right == null) return -1;
          return right.compareTo(left);
        }),
      // Null rather than "now" when nothing answered: `_StaleNotice` reads this to say how
      // old the rows are, and stamping a failed fetch with the current time would claim the
      // server had just confirmed an empty list.
      retrievedAt: everySourceFailed ? null : DateTime.now(),
      isStale: everySourceFailed,
    );
  }

  /// Runs one source of the fetch, returning empty rather than failing the whole list.
  ///
  /// **Reports whether it failed, because empty and failed are different answers.** The
  /// caller cannot tell them apart from the rows alone, and the difference decides whether
  /// the user is shown "no documents" or "we could not ask".
  ///
  /// The earlier note here claimed the caller was protected because
  /// `DocumentListController` "only replaces its cache on a fetch that produced something".
  /// That guard only fires when the existing list already has rows, so on a fresh install —
  /// no cache, every source failing — it does nothing at all, and the empty result both
  /// replaced the stale-empty placeholder and was written to the cache.
  static Future<(List<DocumentSummary>, bool)> _safely(
    Future<List<DocumentSummary>> Function() fetch,
  ) async {
    try {
      return (await fetch(), false);
    } on Object {
      return (const <DocumentSummary>[], true);
    }
  }

  Future<List<DocumentSummary>> _appointments() async {
    final List<Map<String, Object?>> rows = await _paged(appointmentsEndpoint);
    return rows.map(_fromAppointment).nonNulls.toList();
  }

  /// The largest page the contract allows (`PaginationInputSchema`, max 100).
  ///
  /// **Asked for explicitly, because the server's fallback is ten.** `appointment.list`
  /// defaults to `{page: 1, limit: 10}` when no input arrives, so a request with no query
  /// silently truncates the user's own document list at ten rows.
  static const int _pageSize = 100;

  /// Stops a malformed `meta` turning paging into an unbounded loop. 20 pages is 2,000
  /// documents; a user with more than that has a list problem this class cannot fix, and
  /// the ceiling is a backstop rather than a limit anyone should reach.
  static const int _maxPages = 20;

  /// Reads every page of a paginated route rather than only the first (`WN-189`).
  ///
  /// Follows `meta.totalPages`, and stops early on a page that comes back empty so a
  /// server disagreeing with its own `meta` ends the loop instead of spinning.
  Future<List<Map<String, Object?>>> _paged(String url) async {
    final List<Map<String, Object?>> all = <Map<String, Object?>>[];
    int page = 1;
    while (page <= _maxPages) {
      final Response<Object?> response = await _dio.get<Object?>(
        url,
        queryParameters: <String, Object?>{'page': page, 'limit': _pageSize},
      );
      final Object? body = response.data;
      final List<Map<String, Object?>> rows = _rowsOf(body);
      if (rows.isEmpty) break;
      all.addAll(rows);

      final Object? meta = body is Map<String, Object?> ? body['meta'] : null;
      final Object? totalPages = meta is Map<String, Object?>
          ? meta['totalPages']
          : null;
      if (totalPages is! num || page >= totalPages) break;
      page++;
    }
    return all;
  }

  Future<List<DocumentSummary>> _quicksign() async {
    final List<Map<String, Object?>> rows = await _list(quicksignEndpoint);
    return rows.map(_fromQuicksign).nonNulls.toList();
  }

  Future<List<DocumentSummary>> _reviewRequests() async {
    final List<Map<String, Object?>> rows = await _list(reviewRequestsEndpoint);
    return rows.map(_fromReviewRequest).nonNulls.toList();
  }

  Future<List<Map<String, Object?>>> _list(String url) async {
    final Response<Object?> response = await _dio.get<Object?>(url);
    return _rowsOf(response.data);
  }

  /// The rows in a response body, whichever envelope it arrived in (`WN-189`).
  ///
  /// **`items` first, because that is what the server sends.** `/appointments` answers
  /// `{items, meta, statusCounts}` — `AppointmentListResponseSchema` is the contract it is
  /// validated against — and this method used to read `data` and nothing else. It found
  /// null, returned empty, and `_safely` had nothing to catch because nothing failed: every
  /// booked notarisation the user had was dropped in silence. A document the user had paid
  /// for and accepted appeared nowhere, because `_fromReviewRequest` correctly skips an
  /// approved request on the grounds that `/appointments` returns it — and it did, to a
  /// reader that could not see it.
  ///
  /// `data` and the bare array are still read: `/document-review-requests` and `/quicksign`
  /// return arrays, and reading all three shapes costs nothing.
  static List<Map<String, Object?>> _rowsOf(Object? body) {
    final Object? rows = body is Map<String, Object?>
        ? body['items'] ?? body['data']
        : body;
    if (rows is! List) return const <Map<String, Object?>>[];
    return rows.whereType<Map<String, Object?>>().toList();
  }

  /// An appointment as a document row.
  ///
  /// `AppointmentStatusEnum` is the **notarisation stage**, not a file scan state — DOC-2's
  /// mapper takes them as separate arguments for exactly this reason (`WN-043`).
  static DocumentSummary? _fromAppointment(Map<String, Object?> json) {
    final Object? id = json['id'];
    final Object? title = json['title'];
    if (id is! String || id.isEmpty) return null;
    final AppointmentPurpose purpose = AppointmentPurpose.fromWire(
      json['appointmentPurpose'] as String?,
    );
    final Object? minutes = json['durationMinutes'];
    return DocumentSummary(
      kind: DocumentRowKind.appointment,
      id: id,
      title: title is String && title.trim().isNotEmpty
          ? title.trim()
          // A row with no title is still the user's document; hiding it would lose it.
          // DOC-2's empty-title fallback is the reference number.
          : (json['referenceNumber'] as String? ?? id),
      status: DocumentStatusMapper.map(
        // Appointments carry no file scan state of their own. `clean` rather than null,
        // because null means "unrecognised" and would render every appointment as
        // "being checked" forever.
        scanStatus: 'clean',
        // `draft` is the only lifecycle that defers to the notarisation stage, and an
        // appointment's document *is* a draft until the session ends. Passing null here
        // sends every appointment to `unknown` without the stage ever being read.
        lifecycle: 'draft',
        notarisationStage: json['status'] as String?,
        // CON-15 — a consultation books and completes in its own words, never
        // "Notarized".
        isConsultation: purpose == AppointmentPurpose.consultation,
      ),
      // CON-15 — what makes a consultation legible on the row: who, when, how long.
      purpose: purpose,
      enpName: json['enpName'] as String?,
      scheduledAt: _time(json['scheduledAt']),
      durationMinutes: minutes is num ? minutes.toInt() : null,
      reference: json['referenceNumber'] as String?,
      updatedAt: _time(json['updatedAt']) ?? _time(json['scheduledAt']),
      // **The fields the row was dropping** (NPR-3).
      //
      // `sessionMode` decides whether a live row opens the LiveKit lobby or the IEN
      // signing path; the signing plan decides whether a multi-signer REN is one meeting
      // or several; parent and child ids decide *which* meeting this client joins. All
      // four arrived on every appointment and none of them reached the list, so every
      // live row went to the lobby and a pure in-person client waited in an empty room.
      sessionMode: SessionMode.fromWire(json['sessionMode'] as String?),
      plan: SigningPlan.fromJson(json),
      parentAppointmentId: json['parentAppointmentId'] as String?,
      childAppointmentIds: <String>[
        if (json['childAppointmentIds'] case final List<Object?> children)
          for (final Object? child in children)
            if (child is String && child.isNotEmpty) child,
      ],
      // Preserved verbatim: a client-no-show cancellation has its own recovery, and a
      // generic "cancelled" loses the one thing that says what to do next.
      cancelReasonCode: json['cancelReasonCode'] as String?,
      cancelledBy: json['cancelledBy'] as String?,
    );
  }

  /// A document sent to the open pool, before any ENP has claimed it (`WN-176`).
  ///
  /// **Mapped here rather than through the appointment mapper**, because this is a
  /// different lifecycle: `DocumentReviewRequestStatusEnum` has `open` and `approved`,
  /// which no notarisation stage does. Routing it through a mapper that does not know
  /// those words would render them as `unknown` — "we don't know what's happening to your
  /// document" — for the two states that are least uncertain of all.
  ///
  /// **An approved request is skipped**, because approving it creates the appointment that
  /// `/appointments` already returns. Showing both would list one document twice, under two
  /// different statuses.
  static DocumentSummary? _fromReviewRequest(Map<String, Object?> json) {
    final Object? id = json['id'];
    if (id is! String || id.isEmpty) return null;
    if (json['approvedAppointmentId'] is String) return null;

    final String? status = json['status'] as String?;
    // **The request stays `open` while notaries bid on it**, so the status alone cannot
    // tell "nobody has looked at this" from "three notaries have quoted and you have to
    // choose". The offers are the difference, and they have been on this payload all along.
    final int offers = MarketplaceOffer.activeCount(json['offers']);
    final PlainStatus plain = switch (status) {
      // Open with offers standing is the user's move, not ours.
      'open' || 'pending' when offers > 0 => PlainStatus.offersReady,
      // The server needs three words for "nobody has picked this up yet"; the user needs
      // one, and it is the same one an appointment awaiting its notary already shows.
      'open' || 'pending' => PlainStatus.waitingForNotary,
      // **Not "waiting for a notary"** (`WN-179`). `WN-176` mapped this alongside the other
      // two, following the appointment mapper's rule that the server needs three words for
      // waiting and the user needs one. That rule does not hold here: a quote hands the
      // decision back, so the row was telling the user to wait for something that was
      // waiting for them.
      'quote_sent' => PlainStatus.quoteReady,
      'rejected' || 'declined' || 'cancelled' => PlainStatus.cancelled,
      // `approved` is handled above by the appointment it created. Anything else is a
      // status this build does not know, which is exactly what `unknown` is for.
      _ => PlainStatus.unknown,
    };

    final Object? title = json['title'];
    return DocumentSummary(
      kind: DocumentRowKind.reviewRequest,
      id: id,
      title: title is String && title.trim().isNotEmpty ? title.trim() : id,
      status: plain,
      updatedAt: _time(json['updatedAt']) ?? _time(json['createdAt']),
      offerCount: offers,
      // CON-15 — a consultation in the pool waits for a lawyer, not a notary.
      purpose: AppointmentPurpose.fromWire(
        json['appointmentPurpose'] as String?,
      ),
    );
  }

  /// A quicksign project as a document row.
  static DocumentSummary? _fromQuicksign(Map<String, Object?> json) {
    final Object? id = json['id'];
    final Object? title = json['title'];
    if (id is! String || id.isEmpty) return null;
    return DocumentSummary(
      kind: DocumentRowKind.quicksign,
      id: id,
      title: title is String && title.trim().isNotEmpty ? title.trim() : id,
      status: DocumentStatusMapper.map(
        scanStatus: 'clean',
        // `QuicksignStatusEnum` is the document's own lifecycle, which is the argument
        // DOC-2's mapper calls `lifecycle`.
        lifecycle: json['status'] as String?,
      ),
      reference: json['doconchainProjectUuid'] as String?,
      updatedAt: _time(json['updatedAt']) ?? _time(json['createdAt']),
    );
  }

  static DateTime? _time(Object? raw) =>
      raw is String ? DateTime.tryParse(raw)?.toUtc() : null;
}

/// Used where documents must not be fetched.
///
/// Returns an empty **stale** list rather than throwing: DOC-2 already draws "we have never
/// been online" for that, and an exception would replace a designed state with an error.
class UnavailableDocumentSource implements DocumentSource {
  const UnavailableDocumentSource();

  @override
  Future<DocumentList> fetch() async =>
      const DocumentList(documents: <DocumentSummary>[], isStale: true);
}
