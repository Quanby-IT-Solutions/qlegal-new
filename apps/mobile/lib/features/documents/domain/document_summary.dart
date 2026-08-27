import 'package:mobile/features/documents/domain/document_status.dart';

/// One row of the list (DOC-2, FR-DOC-06).
class DocumentSummary {
  const DocumentSummary({
    required this.id,
    required this.title,
    required this.status,
    this.reference,
    this.updatedAt,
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
    );
  }

  @override
  bool operator ==(Object other) =>
      other is DocumentSummary &&
      other.id == id &&
      other.title == title &&
      other.status == status &&
      other.reference == reference;

  @override
  int get hashCode => Object.hash(id, title, status, reference);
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
