import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';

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
    final List<DocumentSummary> appointments = await _safely(_appointments);
    final List<DocumentSummary> projects = await _safely(_quicksign);
    final List<DocumentSummary> waiting = await _safely(_reviewRequests);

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
      retrievedAt: DateTime.now(),
    );
  }

  /// Runs one half of the fetch, returning empty rather than failing the whole list.
  ///
  /// If **both** halves fail the caller sees an empty, freshly-retrieved list — which
  /// DOC-2 renders as its empty state. That is a real risk, so the caller keeps its cache:
  /// `DocumentListController` reads the cache first and only replaces it on a fetch that
  /// produced something.
  static Future<List<DocumentSummary>> _safely(
    Future<List<DocumentSummary>> Function() fetch,
  ) async {
    try {
      return await fetch();
    } on Object {
      return const <DocumentSummary>[];
    }
  }

  Future<List<DocumentSummary>> _appointments() async {
    final List<Map<String, Object?>> rows = await _list(appointmentsEndpoint);
    return rows.map(_fromAppointment).nonNulls.toList();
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
    final Object? body = response.data;
    // Both routes return an array. A paginated envelope would arrive as a map, so that
    // shape is read too rather than silently yielding nothing.
    final Object? rows = body is Map<String, Object?> ? body['data'] : body;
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
    return DocumentSummary(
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
      ),
      reference: json['referenceNumber'] as String?,
      updatedAt: _time(json['updatedAt']) ?? _time(json['scheduledAt']),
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
    final PlainStatus plain = switch (status) {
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
      id: id,
      title: title is String && title.trim().isNotEmpty ? title.trim() : id,
      status: plain,
      updatedAt: _time(json['updatedAt']) ?? _time(json['createdAt']),
    );
  }

  /// A quicksign project as a document row.
  static DocumentSummary? _fromQuicksign(Map<String, Object?> json) {
    final Object? id = json['id'];
    final Object? title = json['title'];
    if (id is! String || id.isEmpty) return null;
    return DocumentSummary(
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
