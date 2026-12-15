import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/session_entry.dart';
import 'package:mobile/features/session/domain/session_path.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/signing_plan.dart';

/// Where a row came from, and so what its [DocumentSummary.id] identifies.
///
/// **The list is three lists.** Appointments, document review requests and quicksign
/// projects all arrive as rows, and their ids are not interchangeable — an appointment id
/// asked of the quicksign endpoint is a 404, not a document. Nothing needed to tell them
/// apart until something wanted the file behind the row (`WN-241`).
enum DocumentRowKind {
  /// A booked notarisation. Its file is reachable through the appointment's attachments.
  appointment,

  /// A request put to a firm, before any appointment exists.
  reviewRequest,

  /// An ENP's own quicksign project.
  quicksign,

  /// Built by a caller that did not say — every row a test makes, and any row from a
  /// mapper written before this existed. Offers nothing, which is the safe answer.
  unknown,
}

/// One row of the list (DOC-2, FR-DOC-06).
class DocumentSummary {
  const DocumentSummary({
    required this.id,
    required this.title,
    required this.status,
    this.reference,
    this.updatedAt,
    this.kind = DocumentRowKind.unknown,
    this.offerCount = 0,
    this.sessionMode,
    this.clientAppearance,
    this.clientId,
    this.plan = const SigningPlan.unstated(),
    this.parentAppointmentId,
    this.childAppointmentIds = const <String>[],
    this.selfAppointmentId,
    this.cancelReasonCode,
    this.cancelledBy,
    this.purpose = AppointmentPurpose.notarization,
    this.enpId,
    this.enpName,
    this.scheduledAt,
    this.durationMinutes,
    this.meetingEndsAt,
    this.proofAwaitingNotary = false,
    this.notaryStatus,
  });

  final String id;

  /// The client has sent proof of a direct payment and the notary has not confirmed it
  /// (MQA-13 AB). The request stays `quote_sent` on the server until they do, so without
  /// this the row kept asking the client to accept or decline a quote already paid.
  final bool proofAwaitingNotary;

  /// Set only where the viewer is this row's notary (or lawyer) rather than its client.
  /// Null on every client row.
  final NotaryRowStatus? notaryStatus;

  /// The document's name, as the user or the notary named it.
  final String title;

  final PlainStatus status;

  /// `QL-2026-0826-001`, as Annex A-2 shows it.
  ///
  /// Nullable: a document uploaded but not yet submitted has no reference, and inventing
  /// one would put a number in front of the user that support cannot find.
  final String? reference;

  final DateTime? updatedAt;

  /// What [id] identifies. See [DocumentRowKind].
  final DocumentRowKind kind;

  /// How many notaries have a standing offer on this request.
  ///
  /// **Zero for every row that is not an open-pool request**, which is most of them. It is
  /// carried on the row rather than derived at render time because the offers themselves
  /// are not in the list payload the cache stores, and a row that lost its count on a cold
  /// start would say "Notaries have quoted" without saying how many.
  final int offerCount;

  /// How the session happens (NPR-3).
  ///
  /// **Dropped until now, and it is the field that decides where a live row goes.** Every
  /// `sessionLive` row opened the LiveKit lobby, including a pure in-person notarisation
  /// that has no room — the client stood in an empty video call while their notary waited
  /// in an office. Null where the row is not an appointment, or where an older server sent
  /// none, which resolves to [SessionEntry.unknown] rather than to a guess.
  final SessionMode? sessionMode;

  /// Hybrid only: the booking client's `clientAppearanceMode`, and the client it belongs
  /// to (IEN-1). Whose appearance it is matters: it is the viewer's only when the viewer
  /// is that client.
  final SignerAppearance? clientAppearance;
  final String? clientId;

  /// The signing arrangement, which decides shared-versus-split REN (NPR-3).
  final SigningPlan plan;

  /// Set when this appointment is a **child** of a split multi-signer booking.
  final String? parentAppointmentId;

  /// The children, when this row is the split parent shell.
  final List<String> childAppointmentIds;

  /// The child meeting that belongs to this client, on a split REN.
  ///
  /// **Not a field the server sends.** `GET /appointments` returns the caller's *own*
  /// appointments, so on a split booking the client's child meeting is already in the list
  /// as a row of its own — there is nothing to resolve and nothing to ask for. Left on the
  /// value for the one caller that does know better than the list (a deep link that names a
  /// child directly); null everywhere else, which is what makes a split parent a shell.
  final String? selfAppointmentId;

  /// The server's stable cancel reason code, where the appointment was cancelled.
  ///
  /// **Preserved rather than flattened** (NPR-3). A client-no-show cancellation has its own
  /// recovery, and collapsing it into a generic "cancelled" loses the one thing that tells
  /// the client what to do next.
  final String? cancelReasonCode;

  /// `client` or `enp` — who cancelled it.
  final String? cancelledBy;

  /// Notarisation or consultation (CON-15). Unknown reads as a notarisation, as everywhere.
  ///
  /// **Changes the row's words and two of its statuses, never its structure**: a
  /// consultation is still a row in this list, and for the client it is the only handle on
  /// the booking there is (no client appointment screen exists).
  final AppointmentPurpose purpose;

  bool get isConsultation => purpose == AppointmentPurpose.consultation;

  /// The lawyer or notary on the booking, as the server names them. Null in the pool.
  final String? enpName;

  /// That lawyer or notary's user id (`enpId`). Null in the pool.
  ///
  /// **What QChat starts a conversation with** (QC-1). The people a client may message are
  /// the ones on their own requests (D-1), and this is the id `conversations/open` takes.
  final String? enpId;

  /// When the session is booked for.
  final DateTime? scheduledAt;

  /// The booked length. A consultation's is the client's choice; null where none was sent.
  final int? durationMinutes;

  /// The live meeting's end as the server last moved it (`meetingEndsAt`): REN extensions
  /// push it past the booked end. Null where no session room recorded one.
  final DateTime? meetingEndsAt;

  /// Whether this was cancelled because the client never joined (NPR-3).
  ///
  /// **Its own state, because it has its own recovery.** Every other cancellation tells the
  /// client something happened to their booking; this one tells them what *they* need to do
  /// differently, and a generic "cancelled" throws that away. The code is the server's —
  /// `CLIENT_NO_SHOW_CANCEL_REASON` is recorded by the auto-cancel, distinct from a manual
  /// ENP cancel with `client_unresponsive`.
  bool get wasCancelledForNoShow =>
      status == PlainStatus.cancelled &&
      (cancelReasonCode ?? '').toLowerCase().contains('no_show');

  /// Whether the notary, rather than the client, ended the booking.
  ///
  /// Decides which consequence is worth showing: an ENP cancellation releases any payment
  /// as saved credit, a client cancellation may carry a fee on the next quote.
  bool get wasCancelledByEnp => cancelledBy == 'enp';

  /// Where a live row actually takes the client (NPR-3).
  ///
  /// One rule, resolved once, so the list and the lobby cannot disagree about which room
  /// this client belongs in.
  AppointmentEntry get sessionEntry => sessionEntryFor(null);

  /// [sessionEntry] for a known viewer: a hybrid row takes the in-person path when this
  /// viewer is the booking client and chose to appear in person (IEN-1).
  AppointmentEntry sessionEntryFor(String? viewerUserId) =>
      AppointmentEntry.resolve(
        appointmentId: id,
        sessionMode: sessionMode,
        appearance: viewerUserId != null && viewerUserId == clientId
            ? clientAppearance
            : null,
        plan: plan,
        childAppointmentIds: childAppointmentIds,
        selfAppointmentId: selfAppointmentId,
      );

  /// Whether this is a notarisation the viewer attends in person (IEN-5, PAL-137).
  ///
  /// The same decision as the tap (`sessionEntryFor`), so the words on the row and the place
  /// it opens cannot disagree. A consultation is never in person here, and only a booked or
  /// live row says so: finished, cancelled or quoted rows keep their own words.
  bool isInPersonFor(String? viewerUserId) =>
      !isConsultation &&
      (status == PlainStatus.waitingForNotary ||
          status == PlainStatus.sessionLive) &&
      sessionEntryFor(viewerUserId).entry == SessionEntry.inPersonSigning;

  /// How long after a session's booked end the phone still offers "Join now" (Miguel,
  /// 2026-10-14). Staging runs no cron to end sessions, so the server keeps saying
  /// `in_session` for rows days old.
  static const int joinGraceMinutes = 120;

  /// Length assumed where the row carries none: `CreateAppointmentSchema`'s default.
  static const int defaultSessionMinutes = 60;

  /// When the join window closes, or null where the row has no booked time and no live end
  /// (then it is never judged late: no time means no evidence).
  ///
  /// **The grace counts from the later end** (Miguel, 2026-10-30): an extended session's
  /// `meetingEndsAt` moves past the booked end, and Join closing at the booked end + grace
  /// locked a client out of a meeting still running after four or more extensions.
  DateTime? get joinDeadline {
    final DateTime? at = scheduledAt;
    final int minutes = (durationMinutes ?? 0) > 0
        ? durationMinutes!
        : defaultSessionMinutes;
    final DateTime? bookedEnd = at?.add(Duration(minutes: minutes));
    final DateTime? liveEnd = meetingEndsAt;
    final DateTime? end = switch ((bookedEnd, liveEnd)) {
      (null, null) => null,
      (final DateTime b, null) => b,
      (null, final DateTime l) => l,
      (final DateTime b, final DateTime l) => l.isAfter(b) ? l : b,
    };
    return end?.add(const Duration(minutes: joinGraceMinutes));
  }

  /// The one rule for "Join now": the server says the session is running and the join
  /// window has not closed. The deadline itself is still joinable.
  bool isJoinableAt(DateTime now) =>
      status == PlainStatus.sessionLive &&
      !(joinDeadline?.isBefore(now) ?? false);

  /// This row as the client should see it at [now]: a `sessionLive` row past its window
  /// becomes [PlainStatus.sessionEnded]. Every screen that offers Join applies this.
  DocumentSummary settledAt(DateTime now) =>
      status == PlainStatus.sessionLive && !isJoinableAt(now)
      ? DocumentSummary(
          id: id,
          title: title,
          status: PlainStatus.sessionEnded,
          reference: reference,
          updatedAt: updatedAt,
          kind: kind,
          offerCount: offerCount,
          sessionMode: sessionMode,
          clientAppearance: clientAppearance,
          clientId: clientId,
          plan: plan,
          parentAppointmentId: parentAppointmentId,
          childAppointmentIds: childAppointmentIds,
          selfAppointmentId: selfAppointmentId,
          cancelReasonCode: cancelReasonCode,
          cancelledBy: cancelledBy,
          purpose: purpose,
          enpId: enpId,
          enpName: enpName,
          scheduledAt: scheduledAt,
          durationMinutes: durationMinutes,
          meetingEndsAt: meetingEndsAt,
          notaryStatus: notaryStatus,
        )
      : this;

  /// Built from the server's three vocabularies in one place (`DocumentStatusMapper`).
  factory DocumentSummary.fromWire({
    required String id,
    required String title,
    required String? scanStatus,
    required String? lifecycle,
    String? notarisationStage,
    String? reference,
    DateTime? updatedAt,
    bool isInvitation = false,
  }) => DocumentSummary(
    id: id,
    title: title,
    reference: reference,
    updatedAt: updatedAt,
    status: DocumentStatusMapper.map(
      scanStatus: scanStatus,
      lifecycle: lifecycle,
      notarisationStage: notarisationStage,
      isInvitation: isInvitation,
    ),
  );

  Map<String, Object?> toJson() => <String, Object?>{
    'id': id,
    'title': title,
    'status': status.name,
    'reference': reference,
    'updatedAt': updatedAt?.toUtc().toIso8601String(),
    // MQA-6: dropped until now, so every row read back on a cold start was `unknown` and
    // its preview offered no file controls, not even the copy already saved on the phone.
    'kind': kind.name,
    'offerCount': offerCount,
    // CON-15 — cached so a cold start still words a consultation as one and keeps its
    // lawyer, time and length.
    'purpose': purpose.wireName,
    'enpId': enpId,
    'enpName': enpName,
    'scheduledAt': scheduledAt?.toUtc().toIso8601String(),
    'durationMinutes': durationMinutes,
    'meetingEndsAt': meetingEndsAt?.toUtc().toIso8601String(),
    // MQA-6: the routing NPR-3 relies on, dropped until now. Under the server's own keys,
    // so the readers below are the same ones the server row goes through.
    'sessionMode': sessionMode?.wireName,
    'clientAppearanceMode': clientAppearance?.wireName,
    'clientId': clientId,
    ...plan.toJson(),
    'parentAppointmentId': parentAppointmentId,
    'childAppointmentIds': childAppointmentIds,
    'cancelReasonCode': cancelReasonCode,
    'cancelledBy': cancelledBy,
    'notaryStatus': notaryStatus?.name,
  };

  /// Rebuilds a cached row.
  ///
  /// **An unrecognised stored status becomes `unknown`, not a guess.** A cache written by
  /// a build that knew a status this one does not is exactly when guessing would show a
  /// stale, confident, wrong answer — and `unknown` renders as "being checked" with
  /// support, which is safe whatever the truth turns out to be.
  static DocumentSummary? fromJson(Map<String, Object?> json) {
    final Object? id = json['id'];
    final Object? title = json['title'];
    if (id is! String || id.isEmpty || title is! String) return null;
    return DocumentSummary(
      id: id,
      // A cache written before ids were refused can still hold one.
      title: displayRequestTitle(title, unnamedDocumentRequestTitle),
      status: PlainStatus.values.firstWhere(
        (PlainStatus status) => status.name == json['status'],
        orElse: () => PlainStatus.unknown,
      ),
      reference: json['reference'] as String?,
      updatedAt: DateTime.tryParse(json['updatedAt'] as String? ?? ''),
      // Absent in anything cached before MQA-6, which reads as unknown: the safe answer
      // the row had before, and the next refresh replaces it.
      kind: DocumentRowKind.values.firstWhere(
        (DocumentRowKind kind) => kind.name == json['kind'],
        orElse: () => DocumentRowKind.unknown,
      ),
      // Absent in anything written before offers existed, which reads as zero and renders
      // the countless label rather than "0 notaries have quoted".
      offerCount: json['offerCount'] is int ? json['offerCount']! as int : 0,
      // Absent in anything cached before CON-15, which reads as a notarisation: the words
      // it was cached with.
      purpose: AppointmentPurpose.fromWire(json['purpose'] as String?),
      enpId: json['enpId'] as String?,
      enpName: json['enpName'] as String?,
      scheduledAt: DateTime.tryParse(json['scheduledAt'] as String? ?? ''),
      durationMinutes: json['durationMinutes'] is int
          ? json['durationMinutes']! as int
          : null,
      meetingEndsAt: DateTime.tryParse(json['meetingEndsAt'] as String? ?? ''),
      // Absent in anything cached before MQA-6, which reads as unstated: what the row
      // carried before, until the next refresh.
      sessionMode: SessionMode.fromWire(json['sessionMode'] as String?),
      clientAppearance: SignerAppearance.fromWire(json['clientAppearanceMode']),
      clientId: json['clientId'] as String?,
      plan: SigningPlan.fromJson(json),
      parentAppointmentId: json['parentAppointmentId'] as String?,
      childAppointmentIds: <String>[
        if (json['childAppointmentIds'] case final List<Object?> children)
          for (final Object? child in children)
            if (child is String && child.isNotEmpty) child,
      ],
      cancelReasonCode: json['cancelReasonCode'] as String?,
      cancelledBy: json['cancelledBy'] as String?,
      notaryStatus: NotaryRowStatus.values.asNameMap()[json['notaryStatus']],
    );
  }

  @override
  bool operator ==(Object other) =>
      other is DocumentSummary &&
      other.id == id &&
      other.title == title &&
      other.status == status &&
      other.reference == reference &&
      other.offerCount == offerCount &&
      other.purpose == purpose &&
      other.enpId == enpId &&
      other.enpName == enpName &&
      other.scheduledAt == scheduledAt &&
      other.durationMinutes == durationMinutes &&
      other.meetingEndsAt == meetingEndsAt &&
      other.notaryStatus == notaryStatus;

  @override
  int get hashCode => Object.hash(
    id,
    title,
    status,
    reference,
    offerCount,
    purpose,
    enpId,
    enpName,
    scheduledAt,
    durationMinutes,
    meetingEndsAt,
    notaryStatus,
  );
}

/// The list, and how much to trust it (FR-DOC-09, NFR-OFF-04).
class DocumentList {
  const DocumentList({
    required this.documents,
    this.retrievedAt,
    this.isStale = false,
    this.withheldIds = const <String>{},
  });

  const DocumentList.empty()
    : documents = const <DocumentSummary>[],
      retrievedAt = null,
      isStale = false,
      withheldIds = const <String>{};

  /// Ids the server sent that are not this viewer's rows (a notary's view of another
  /// client's open-pool upload). Not cached: they only tell a refresh which held rows to
  /// drop, where an empty answer alone would have kept them.
  final Set<String> withheldIds;

  /// This list with each stale live session shown as past (see
  /// [DocumentSummary.settledAt]). Returns `this` when nothing changes.
  DocumentList settledAt(DateTime now) {
    final List<DocumentSummary> rows = <DocumentSummary>[
      for (final DocumentSummary d in documents) d.settledAt(now),
    ];
    final bool changed = <bool>[
      for (int i = 0; i < rows.length; i++) !identical(rows[i], documents[i]),
    ].contains(true);
    return changed
        ? DocumentList(
            documents: rows,
            retrievedAt: retrievedAt,
            isStale: isStale,
          )
        : this;
  }

  /// Every row the server sent, including a split REN's child meetings.
  ///
  /// Use [visible] for anything a person reads — see why there.
  final List<DocumentSummary> documents;

  /// The rows a person should actually see (NPR-3).
  ///
  /// **A shared-schedule REN is one meeting, however many signers it has.** The server
  /// sends the parent and its children; listing them all shows the same room once per
  /// signer, which is the duplicate web suppresses and mobile did not. A *split* REN is the
  /// opposite case — those children are genuinely separate meetings — so only the shared
  /// ones collapse.
  ///
  /// Filtering by parentage rather than by title: two documents a client happened to name
  /// the same are two documents, and `parentAppointmentId` is the only thing that says
  /// "this row is part of that booking".
  List<DocumentSummary> get visible {
    final Set<String> sharedParents = <String>{};
    final Set<String> splitParents = <String>{};
    for (final DocumentSummary d in documents) {
      if (d.childAppointmentIds.isEmpty) continue;
      (d.plan.hasSplitSchedules ? splitParents : sharedParents).add(d.id);
    }
    if (sharedParents.isEmpty && splitParents.isEmpty) return documents;

    return documents.where((DocumentSummary d) {
      // A shared parent is the room: keep it, drop its duplicate children.
      if (sharedParents.contains(d.parentAppointmentId)) return false;
      // A split parent is a billing shell with no room behind it. Its children are the
      // real meetings and they are already in this list, so the shell is what goes —
      // leaving it visible offers a row whose only outcome is a refusal.
      if (splitParents.contains(d.id)) return false;
      return true;
    }).toList();
  }

  /// When the server last answered. `null` for a list that has never been fetched.
  final DateTime? retrievedAt;

  /// Whether this came from the cache rather than the server.
  ///
  /// **Carried on the list, not inferred from connectivity.** A device can be online and
  /// still be showing a cached list — the request may have failed, or not have been made
  /// yet — and a banner driven by the radio would be absent exactly then.
  final bool isStale;

  /// Which section a row belongs in. [PlainStatus.sessionEnded] is not finished on the
  /// server, but nothing is in progress for the person reading a row that says "Session
  /// time has passed", so this list files it with the other sessions that are over.
  static bool _inFinishedSection(DocumentSummary d) =>
      d.status.isFinished || d.status == PlainStatus.sessionEnded;

  /// The two sections Annex A-2 draws, in that order.
  List<DocumentSummary> get inProgress =>
      documents.where((DocumentSummary d) => !_inFinishedSection(d)).toList();

  /// The rows with a session to be at — one running now, or one booked for later —
  /// soonest first (`WN-285`).
  ///
  /// **An appointment is not a document, and this list sorted them as one.** Every row is
  /// ordered by `updatedAt`, so a consultation booked for Thursday sat below a document
  /// somebody touched an hour ago, with its time in a grey line under the title. The one
  /// thing a booking needs from a list is to be impossible to miss, and the one question
  /// it has to answer — *when* — was the one the ordering ignored.
  ///
  /// A running session comes first whatever the clock says: it is not upcoming, it is
  /// happening, and the row's action is Join.
  ///
  /// Past its time and still not finished, a row falls back into [inProgress]: a session
  /// nobody started is no longer something to be at, and leaving it at the top of the
  /// screen for days would teach the user to ignore the section.
  List<DocumentSummary> upcomingSessions(DateTime now) {
    final List<DocumentSummary> rows = documents
        .where(
          (DocumentSummary d) =>
              !d.status.isFinished &&
              (d.status == PlainStatus.sessionLive ||
                  (d.scheduledAt?.isAfter(now) ?? false)),
        )
        .toList();
    rows.sort((DocumentSummary a, DocumentSummary b) {
      final bool aLive = a.status == PlainStatus.sessionLive;
      final bool bLive = b.status == PlainStatus.sessionLive;
      if (aLive != bLive) return aLive ? -1 : 1;
      final DateTime? x = a.scheduledAt;
      final DateTime? y = b.scheduledAt;
      if (x == null && y == null) return 0;
      // Soonest first — the opposite of the rest of this list, and the point of it.
      if (x == null) return 1;
      if (y == null) return -1;
      return x.compareTo(y);
    });
    return rows;
  }

  /// In progress, minus the rows [upcomingSessions] has already drawn.
  List<DocumentSummary> inProgressWithoutSession(DateTime now) {
    final Set<String> booked = <String>{
      for (final DocumentSummary d in upcomingSessions(now)) d.id,
    };
    return inProgress
        .where((DocumentSummary d) => !booked.contains(d.id))
        .toList();
  }

  List<DocumentSummary> get completed =>
      documents.where(_inFinishedSection).toList();

  bool get isEmpty => documents.isEmpty;

  /// How many documents sit under each status, in the enum's own lifecycle order.
  ///
  /// **Only statuses that are actually present.** A filter row is built from this, and a
  /// chip for a pile the user does not have is a control whose only outcome is an empty
  /// screen. Order comes from [PlainStatus]'s declaration, which already runs from
  /// "being checked" through to "cancelled" — the order a document travels in.
  Map<PlainStatus, int> get countsByStatus {
    final Map<PlainStatus, int> counts = <PlainStatus, int>{};
    for (final PlainStatus status in PlainStatus.values) {
      final PlainStatus group = status.filterGroup;
      if (group != status) continue;
      final int count = documents
          .where((DocumentSummary d) => d.status.filterGroup == group)
          .length;
      if (count > 0) counts[group] = count;
    }
    return counts;
  }

  /// How many rows each purpose has — notarisations and consultations (`WN-284`).
  ///
  /// **Only purposes that are actually present**, the same rule [countsByStatus] keeps and
  /// for the same reason: a chip for a pile the user does not have is a control whose only
  /// outcome is an empty list. A client who has never booked a consultation never sees the
  /// row at all.
  Map<AppointmentPurpose, int> get countsByPurpose {
    final Map<AppointmentPurpose, int> counts = <AppointmentPurpose, int>{};
    for (final AppointmentPurpose purpose in AppointmentPurpose.values) {
      final int count = documents
          .where((DocumentSummary d) => d.purpose == purpose)
          .length;
      if (count > 0) counts[purpose] = count;
    }
    return counts;
  }

  /// Only the rows of [purpose], or all of them when it is null (`WN-284`).
  ///
  /// **A second dimension, not a second status.** A consultation can be waiting for a
  /// quote, paid, booked, finished or cancelled exactly as a notarisation can, and only
  /// two of those states say which product they belong to — so without this, "where are
  /// my consultations?" has no answer on this screen for any of the others.
  DocumentList wherePurpose(AppointmentPurpose? purpose) {
    if (purpose == null) return this;
    return DocumentList(
      documents: documents
          .where((DocumentSummary d) => d.purpose == purpose)
          .toList(),
      retrievedAt: retrievedAt,
      isStale: isStale,
    );
  }

  /// The documents under one status, or all of them when [group] is null.
  ///
  /// Folded through [PlainStatus.filterGroup], so selecting "Being checked" also returns
  /// the documents whose server state this build does not recognise — which is what the
  /// row they are reading already says they are.
  DocumentList whereStatus(PlainStatus? group) {
    if (group == null) return this;
    return DocumentList(
      documents: documents
          .where(
            (DocumentSummary d) => d.status.filterGroup == group.filterGroup,
          )
          .toList(),
      retrievedAt: retrievedAt,
      isStale: isStale,
    );
  }

  /// Filters by title or reference.
  ///
  /// **Reference as well as title**, because the number is what a user reads off an email
  /// or hears from a support agent, and searching for it and finding nothing would be the
  /// one search that had to work.
  DocumentList search(String query) {
    final String needle = query.trim().toLowerCase();
    if (needle.isEmpty) return this;
    return DocumentList(
      documents: documents
          .where(
            (DocumentSummary d) =>
                d.title.toLowerCase().contains(needle) ||
                (d.reference?.toLowerCase().contains(needle) ?? false),
          )
          .toList(),
      retrievedAt: retrievedAt,
      isStale: isStale,
    );
  }
}
