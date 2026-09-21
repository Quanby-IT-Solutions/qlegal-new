import 'package:mobile/features/documents/domain/document_status.dart';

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
  });

  final String id;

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
    'offerCount': offerCount,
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
      title: title,
      status: PlainStatus.values.firstWhere(
        (PlainStatus status) => status.name == json['status'],
        orElse: () => PlainStatus.unknown,
      ),
      reference: json['reference'] as String?,
      updatedAt: DateTime.tryParse(json['updatedAt'] as String? ?? ''),
      // Absent in anything written before offers existed, which reads as zero and renders
      // the countless label rather than "0 notaries have quoted".
      offerCount: json['offerCount'] is int ? json['offerCount']! as int : 0,
    );
  }

  @override
  bool operator ==(Object other) =>
      other is DocumentSummary &&
      other.id == id &&
      other.title == title &&
      other.status == status &&
      other.reference == reference &&
      other.offerCount == offerCount;

  @override
  int get hashCode => Object.hash(id, title, status, reference, offerCount);
}

/// The list, and how much to trust it (FR-DOC-09, NFR-OFF-04).
class DocumentList {
  const DocumentList({
    required this.documents,
    this.retrievedAt,
    this.isStale = false,
  });

  const DocumentList.empty()
    : documents = const <DocumentSummary>[],
      retrievedAt = null,
      isStale = false;

  final List<DocumentSummary> documents;

  /// When the server last answered. `null` for a list that has never been fetched.
  final DateTime? retrievedAt;

  /// Whether this came from the cache rather than the server.
  ///
  /// **Carried on the list, not inferred from connectivity.** A device can be online and
  /// still be showing a cached list — the request may have failed, or not have been made
  /// yet — and a banner driven by the radio would be absent exactly then.
  final bool isStale;

  /// The two sections Annex A-2 draws, in that order.
  List<DocumentSummary> get inProgress =>
      documents.where((DocumentSummary d) => !d.status.isFinished).toList();

  List<DocumentSummary> get completed =>
      documents.where((DocumentSummary d) => d.status.isFinished).toList();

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
