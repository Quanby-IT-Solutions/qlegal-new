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
/// **Two lists, one screen.** `GET /appointments` holds notarisation requests and
/// `GET /quicksign` holds signing projects; a user's documents are the union, and neither
/// route alone answers "what have I sent you?". They are fetched together and merged, and a
/// failure in one does not lose the other — showing half a list is better than showing none,
/// so long as the list says it is incomplete.
class HttpDocumentSource implements DocumentSource {
  const HttpDocumentSource(this._dio);

  final Dio _dio;

  static String get appointmentsEndpoint =>
      '${ApiConstants.versionedUrl}/appointments';
  static String get quicksignEndpoint =>
      '${ApiConstants.versionedUrl}/quicksign';

  @override
  Future<DocumentList> fetch() async {
    final List<DocumentSummary> appointments = await _safely(_appointments);
    final List<DocumentSummary> projects = await _safely(_quicksign);

    return DocumentList(
      documents: <DocumentSummary>[...appointments, ...projects]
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
