import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/session/domain/session_path.dart';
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
  const HttpDocumentSource(this._dio, {String? Function()? viewerId})
    : _viewerId = viewerId;

  final Dio _dio;

  /// The signed-in user's id, which decides the side of each row: client or notary.
  final String? Function()? _viewerId;

  static String get appointmentsEndpoint =>
      '${ApiConstants.versionedUrl}/appointments';
  static String get quicksignEndpoint =>
      '${ApiConstants.versionedUrl}/quicksign';
  static String get reviewRequestsEndpoint =>
      '${ApiConstants.versionedUrl}/document-review-requests';

  @override
  Future<DocumentList> fetch() async {
    // **The three run together** (`WN-283`). They were awaited one after another, so the
    // tab waited for the sum of three round trips — and the first of them is itself
    // paged, which on a busy account meant the user watched a spinner for the length of
    // every request this class makes end to end. Nothing here depends on anything else
    // here: they are three independent lists that get merged.
    final String? viewer = _viewerId?.call();
    // Filled by the review rows: what the notary is not to be shown.
    final Set<String> withheld = <String>{};
    final Set<String> quoteAppointments = <String>{};
    final List<(List<DocumentSummary>, bool)> results =
        await Future.wait<(List<DocumentSummary>, bool)>(
          <Future<(List<DocumentSummary>, bool)>>[
            _safely(() => _appointments(viewer)),
            _safely(_quicksign),
            _safely(() => _reviewRequests(viewer, withheld, quoteAppointments)),
          ],
        );
    final (List<DocumentSummary> booked, bool appointmentsFailed) = results[0];
    // A notary's sent quote has an appointment of its own. The upload row already is
    // that document, as web's Uploads list shows it, so it is not listed twice.
    final List<DocumentSummary> appointments = <DocumentSummary>[];
    for (final DocumentSummary row in booked) {
      if (row.notaryStatus != null && quoteAppointments.contains(row.id)) {
        withheld.add(row.id);
      } else {
        appointments.add(row);
      }
    }
    final (List<DocumentSummary> projects, bool projectsFailed) = results[1];
    final (List<DocumentSummary> waiting, bool waitingFailed) = results[2];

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
      withheldIds: withheld,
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

  Future<List<DocumentSummary>> _appointments(String? viewer) async {
    final List<Map<String, Object?>> rows = await _paged(appointmentsEndpoint);
    return rows
        .map(
          (Map<String, Object?> row) =>
              _fromAppointment(row, asNotary: _isNotaryOf(row, viewer)),
        )
        .nonNulls
        .toList();
  }

  /// Whether the viewer is this row's notary (or lawyer) and not its client. A client's
  /// own rows always name them as `clientId`, so theirs never change.
  static bool _isNotaryOf(Map<String, Object?> row, String? viewer) =>
      viewer != null &&
      row['enpId'] == viewer &&
      _nonEmpty(row['clientId']) != viewer;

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

  /// How many pages are asked for at once after the first (`WN-283`).
  ///
  /// **Four, not all of them.** Fetching every page named by `meta.totalPages` in one
  /// fan-out is faster still, and it gives up the one guard the sequential loop had: a
  /// server that overstates `totalPages` would be sent nineteen requests for pages that
  /// do not exist. A batch keeps the early stop — an empty page ends the read — while
  /// turning the realistic case, three or four pages, into a single extra round trip.
  static const int _pageBatch = 4;

  /// Reads every page of a paginated route rather than only the first (`WN-189`).
  ///
  /// Follows `meta.totalPages`, in batches, and stops on the first page that comes back
  /// empty so a server disagreeing with its own `meta` ends the read instead of being
  /// asked for pages it has already said it has no rows for.
  Future<List<Map<String, Object?>>> _paged(String url) async {
    final Object? first = await _page(url, 1);
    final List<Map<String, Object?>> all = _rowsOf(first);
    if (all.isEmpty) return all;

    final Object? meta = first is Map<String, Object?> ? first['meta'] : null;
    final Object? totalPages = meta is Map<String, Object?>
        ? meta['totalPages']
        : null;
    if (totalPages is! num || totalPages <= 1) return all;

    // Capped as it always was: a malformed `meta` must not turn paging into an unbounded
    // read, whether the reads are in series or in parallel.
    final int last = totalPages.toInt() < _maxPages
        ? totalPages.toInt()
        : _maxPages;

    int next = 2;
    while (next <= last) {
      final int end = next + _pageBatch - 1 < last
          ? next + _pageBatch - 1
          : last;
      final List<Object?> batch = await Future.wait<Object?>(<Future<Object?>>[
        for (int page = next; page <= end; page++) _page(url, page),
      ]);
      bool ended = false;
      for (final Object? body in batch) {
        final List<Map<String, Object?>> rows = _rowsOf(body);
        if (rows.isEmpty) {
          ended = true;
          break;
        }
        all.addAll(rows);
      }
      if (ended) break;
      next = end + 1;
    }
    return all;
  }

  Future<Object?> _page(String url, int page) async {
    final Response<Object?> response = await _dio.get<Object?>(
      url,
      queryParameters: <String, Object?>{'page': page, 'limit': _pageSize},
    );
    return response.data;
  }

  Future<List<DocumentSummary>> _quicksign() async {
    final List<Map<String, Object?>> rows = await _list(quicksignEndpoint);
    return rows.map(_fromQuicksign).nonNulls.toList();
  }

  /// **A notary's list is not the client's** (the web's `bothSides` upload list). The
  /// route also answers a certified notary with the whole open pool, which web keeps to
  /// Available Documents: those are other clients' uploads until one is claimed.
  Future<List<DocumentSummary>> _reviewRequests(
    String? viewer,
    Set<String> withheld,
    Set<String> quoteAppointments,
  ) async {
    final List<Map<String, Object?>> rows = <Map<String, Object?>>[];
    // The viewer's rows as a client: the only ones the client's payment read is for.
    final List<Map<String, Object?>> own = <Map<String, Object?>>[];
    final Set<Object?> asNotary = <Object?>{};
    for (final Map<String, Object?> row in await _list(
      reviewRequestsEndpoint,
    )) {
      final String? client = _nonEmpty(row['clientId']);
      if (viewer == null || client == null || client == viewer) {
        rows.add(row);
        own.add(row);
        continue;
      }
      if (row['status'] == 'open' && _nonEmpty(row['enpId']) == null) {
        if (row['id'] case final String id) withheld.add(id);
        continue;
      }
      rows.add(row);
      asNotary.add(row['id']);
      if (_nonEmpty(row['quoteAppointmentId']) case final String quote) {
        quoteAppointments.add(quote);
      }
    }
    final Set<String> proofSent = await _proofAwaitingNotary(own);
    return rows
        .map(
          (Map<String, Object?> row) => _fromReviewRequest(
            row,
            proofAwaitingNotary: proofSent.contains(row['id']),
            asNotary: asNotary.contains(row['id']),
          ),
        )
        .nonNulls
        .toList();
  }

  /// The review requests whose direct-payment proof is in and waiting for the notary
  /// (MQA-13 AB).
  ///
  /// **The list rows carry no payment fields**, so this reads what the payment screen
  /// reads, `GET /appointments/{quoteAppointmentId}/booking-quote/payment`, the way the
  /// notary's list already does (`EnpProofWaitingBadge`). Only for a quote the client pays
  /// the notary directly, which is a handful of rows at most, and all at once. A row that
  /// cannot be read keeps its quote wording: one stale line beats a list that fails.
  Future<Set<String>> _proofAwaitingNotary(
    List<Map<String, Object?>> rows,
  ) async {
    final List<(String, String)> asks = <(String, String)>[
      for (final Map<String, Object?> row in rows)
        if (row['status'] == 'quote_sent' &&
            row['quotePaymentChannel'] == 'external' &&
            row['id'] is String &&
            _nonEmpty(row['quoteAppointmentId']) != null)
          (row['id']! as String, _nonEmpty(row['quoteAppointmentId'])!),
    ];
    if (asks.isEmpty) return const <String>{};
    final List<String?> waiting = await Future.wait<String?>(<Future<String?>>[
      for (final (String id, String appointmentId) in asks)
        _dio
            .get<Object?>(
              '$appointmentsEndpoint/${Uri.encodeComponent(appointmentId)}'
              '/booking-quote/payment',
            )
            .then<String?>((Response<Object?> response) {
              final Object? body = response.data;
              if (body is! Map<String, Object?> || body['paid'] == true) {
                return null;
              }
              final Object? direct = body['externalPayment'];
              return direct is Map<String, Object?> &&
                      direct['proofStatus'] == 'submitted'
                  ? id
                  : null;
            })
            .catchError((Object _) => null),
    ]);
    return waiting.nonNulls.toSet();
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

  /// "Notarized" waits for the notarial book (MQA-6).
  ///
  /// An `ended` appointment used to read "Notarized" however it ended: by the session
  /// time limit, or with the client gone before the book. On staging 9 of 13 such rows had
  /// no sealed copy, and `enbSigningStatus` told them apart exactly. A server that sends no
  /// book status keeps the old word rather than losing it.
  static PlainStatus _untilBookSigned(PlainStatus status, Object? book) =>
      status == PlainStatus.notarized && book is String && book != 'completed'
      ? PlainStatus.sessionEndedUnnotarized
      : status;

  /// An appointment as a document row.
  ///
  /// `AppointmentStatusEnum` is the **notarisation stage**, not a file scan state — DOC-2's
  /// mapper takes them as separate arguments for exactly this reason (`WN-043`).
  static DocumentSummary? _fromAppointment(
    Map<String, Object?> json, {
    bool asNotary = false,
  }) {
    final Object? id = json['id'];
    final Object? title = json['title'];
    if (id is! String || id.isEmpty) return null;
    final AppointmentPurpose purpose = AppointmentPurpose.fromWire(
      json['appointmentPurpose'] as String?,
    );
    final Object? minutes = json['durationMinutes'];
    final PlainStatus status = _untilBookSigned(
      DocumentStatusMapper.map(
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
      json['enbSigningStatus'],
    );
    final NotaryRowStatus? notary = asNotary
        ? switch (json['status']) {
            'pending' => NotaryRowStatus.pending,
            'quote_sent' => NotaryRowStatus.quoteSent,
            'confirmed' => NotaryRowStatus.scheduled,
            'in_session' => NotaryRowStatus.inSession,
            'ended' =>
              status == PlainStatus.sessionEndedUnnotarized
                  ? NotaryRowStatus.sessionEndedUnnotarized
                  : NotaryRowStatus.completed,
            'declined' => NotaryRowStatus.declined,
            'cancelled' => NotaryRowStatus.cancelled,
            _ => NotaryRowStatus.unknown,
          }
        : null;
    return DocumentSummary(
      kind: DocumentRowKind.appointment,
      id: id,
      // A row with no title is still the user's document; hiding it would lose it.
      // DOC-2's empty-title fallback is the reference number, and never the id
      // (CON-DEV-20); a title that is itself an id is treated as blank.
      title: displayRequestTitle(
        title is String ? title : null,
        json['referenceNumber'] as String? ?? untitledRequestTitle(purpose),
      ),
      // A sent quote is the client's to answer, never the notary's.
      status: asNotary && status == PlainStatus.quoteReady
          ? PlainStatus.waitingForNotary
          : status,
      notaryStatus: notary,
      // CON-15 — what makes a consultation legible on the row: who, when, how long.
      purpose: purpose,
      enpId: asNotary ? null : _nonEmpty(json['enpId']),
      enpName: asNotary ? null : json['enpName'] as String?,
      scheduledAt: _time(json['scheduledAt']),
      durationMinutes: minutes is num ? minutes.toInt() : null,
      meetingEndsAt: _time(json['meetingEndsAt']),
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
      clientAppearance: SignerAppearance.fromWire(json['clientAppearanceMode']),
      clientId: _nonEmpty(json['clientId']),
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
  static DocumentSummary? _fromReviewRequest(
    Map<String, Object?> json, {
    bool proofAwaitingNotary = false,
    bool asNotary = false,
  }) {
    final Object? id = json['id'];
    if (id is! String || id.isEmpty) return null;
    if (json['approvedAppointmentId'] is String) return null;

    final String? status = json['status'] as String?;
    // **An in-person request is approved down the quicksign path, with no appointment
    // until the signing ends** (flow pass 2026-10-14). It then fell to `unknown` and read
    // "Being checked" for days. Once notarised, the ended appointment carries it; before
    // that it waits for its session exactly as a confirmed appointment does.
    if (status == 'approved' && json['notarizationComplete'] == true) {
      return null;
    }
    // **The request stays `open` while notaries bid on it**, so the status alone cannot
    // tell "nobody has looked at this" from "three notaries have quoted and you have to
    // choose". The offers are the difference, and they have been on this payload all along.
    final int offers = asNotary
        ? 0
        : MarketplaceOffer.activeCount(json['offers']);
    final PlainStatus plain = switch (status) {
      // Nothing here is the notary's to accept: their quote is waiting on the client.
      'quote_sent' when asNotary => PlainStatus.waitingForNotary,
      // Web's CTC states are the ENP's to decide; the review screen holds them.
      'awaiting_enp_approval' when asNotary => PlainStatus.waitingForNotary,
      // Open with offers standing is the user's move, not ours.
      'open' || 'pending' when offers > 0 => PlainStatus.offersReady,
      // The server needs three words for "nobody has picked this up yet"; the user needs
      // one, and it is the same one an appointment awaiting its notary already shows.
      'open' || 'pending' => PlainStatus.waitingForNotary,
      // An in-person request approved without an appointment yet (see above).
      'approved' => PlainStatus.waitingForNotary,
      // **Not "waiting for a notary"** (`WN-179`). `WN-176` mapped this alongside the other
      // two, following the appointment mapper's rule that the server needs three words for
      // waiting and the user needs one. That rule does not hold here: a quote hands the
      // decision back, so the row was telling the user to wait for something that was
      // waiting for them.
      'quote_sent' => PlainStatus.quoteReady,
      'rejected' || 'declined' || 'cancelled' => PlainStatus.cancelled,
      // Anything else is a status this build does not know, which is exactly what
      // `unknown` is for.
      _ => PlainStatus.unknown,
    };

    final Object? title = json['title'];
    final AppointmentPurpose purpose = AppointmentPurpose.fromWire(
      json['appointmentPurpose'] as String?,
    );
    return DocumentSummary(
      kind: DocumentRowKind.reviewRequest,
      id: id,
      // Never the id (CON-DEV-20): a row named "2727e59c..." is one nobody recognises.
      title: displayRequestTitle(
        title is String ? title : null,
        untitledRequestTitle(purpose),
      ),
      status: plain,
      updatedAt: _time(json['updatedAt']) ?? _time(json['createdAt']),
      offerCount: offers,
      // CON-15 — a consultation in the pool waits for a lawyer, not a notary.
      purpose: purpose,
      // QC-1 — the notary already reviewing it is someone the client may message. Null
      // in the pool, where nobody has taken it on.
      enpId: asNotary ? null : _nonEmpty(json['enpId']),
      enpName: asNotary ? null : json['enpName'] as String?,
      notaryStatus: asNotary
          ? switch (status) {
              'open' => NotaryRowStatus.awaitingNotary,
              'pending' => NotaryRowStatus.awaitingReview,
              'awaiting_enp_approval' => NotaryRowStatus.awaitingReview,
              'quote_sent' => NotaryRowStatus.quoteSent,
              'approved' when json['approvedPath'] == 'meeting' =>
                NotaryRowStatus.scheduled,
              'approved' => NotaryRowStatus.approved,
              'rejected' || 'declined' => NotaryRowStatus.declined,
              'cancelled' => NotaryRowStatus.cancelled,
              _ => NotaryRowStatus.unknown,
            }
          : null,
      proofAwaitingNotary:
          plain == PlainStatus.quoteReady && proofAwaitingNotary,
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
      // Never the id (CON-DEV-20).
      title: displayRequestTitle(
        title is String ? title : null,
        unnamedDocumentRequestTitle,
      ),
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

  static String? _nonEmpty(Object? raw) =>
      raw is String && raw.trim().isNotEmpty ? raw.trim() : null;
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
