import 'package:mobile/core/l10n/l10n.dart';

/// The Doc./Page/Book/Series block a Philippine notarial seal carries (DEL-1, FR-DEL-02).
///
/// Four fields that are meaningless separately and conclusive together: they are how an act
/// is located in the notary's physical register. Modelled as a value rather than four loose
/// strings so a partially-populated entry cannot be rendered as though it were complete —
/// the server returns each of them nullable.
class NotarialRegisterEntry {
  const NotarialRegisterEntry({
    this.documentNumber,
    this.pageNumber,
    this.bookNumber,
    this.seriesOf,
  });

  final String? documentNumber;
  final String? pageNumber;
  final String? bookNumber;
  final String? seriesOf;

  /// Whether anything at all is known. An entry with no fields is not rendered: an empty
  /// "Notarial register entry" heading invites the reader to look for something missing.
  bool get isEmpty =>
      documentNumber == null &&
      pageNumber == null &&
      bookNumber == null &&
      seriesOf == null;

  /// The label/value pairs to draw, omitting what is unknown.
  ///
  /// **Omitted, never dashed.** A dash beside "Book No." reads as a book numbered "—";
  /// a line that is not there reads as a line the registry did not give us.
  List<(String, String)> linesOf(AppL10n l10n) => <(String, String)>[
    if (documentNumber != null) (l10n.delRegisterDoc, documentNumber!),
    if (pageNumber != null) (l10n.delRegisterPage, pageNumber!),
    if (bookNumber != null) (l10n.delRegisterBook, bookNumber!),
    if (seriesOf != null) (l10n.delRegisterSeries, seriesOf!),
  ];

  Map<String, Object?> toJson() => <String, Object?>{
    if (documentNumber != null) 'documentNumber': documentNumber,
    if (pageNumber != null) 'pageNumber': pageNumber,
    if (bookNumber != null) 'bookNumber': bookNumber,
    if (seriesOf != null) 'seriesOf': seriesOf,
  };

  static NotarialRegisterEntry fromJson(Map<String, Object?> json) =>
      NotarialRegisterEntry(
        documentNumber: json['documentNumber'] as String?,
        pageNumber: json['pageNumber'] as String?,
        bookNumber: json['bookNumber'] as String?,
        seriesOf: json['seriesOf'] as String?,
      );
}

/// A finished notarized document, as the delivery surface presents it (DEL-1).
class NotarizedDocument {
  const NotarizedDocument({
    required this.id,
    required this.title,
    this.notaryName,
    this.notarizedAt,
    this.actNumber,
    this.verificationCode,
    this.register = const NotarialRegisterEntry(),
    this.localPath,
    this.downloadedAt,
    this.fileObjectId,
  });

  final String id;
  final String title;

  /// The Electronic Notary Public who performed the act.
  final String? notaryName;
  final DateTime? notarizedAt;
  final String? actNumber;

  /// The DocOnChain vault code, which is what `POST /verify/document` takes.
  ///
  /// This is the thing FR-DEL-04 calls the verification reference, and the thing a user
  /// hands to a bank. It is *not* the document password — that opens the file itself and
  /// must never appear on a shareable surface.
  final String? verificationCode;

  final NotarialRegisterEntry register;

  /// Where the downloaded copy lives, if one has been saved (NFR-OFF-04).
  final String? localPath;
  final DateTime? downloadedAt;

  /// The sealed PDF's object id — `quicksignProjects.notarizedFileObjectId` (WIR-20).
  ///
  /// Null until the server names one, and a document without it **cannot be downloaded**:
  /// there is nothing to ask `GET /files/{id}` for. Deliberately separate from [id], which
  /// is the project's, because asking for the wrong one returns somebody else's file or
  /// none at all.
  ///
  /// **There is still no field for the document password**, and there must not be. The
  /// password opens the sealed PDF; a field that could carry it onto a shareable surface
  /// eventually will.
  final String? fileObjectId;

  /// Whether the sealed file can be fetched at all.
  bool get isDownloadable => (fileObjectId ?? '').trim().isNotEmpty;

  /// Whether a saved copy exists, and therefore whether this document reads offline.
  bool get isDownloaded => localPath != null;

  /// Whether there is anything to verify with. A document with no code cannot offer the
  /// FR-DEL-04 affordance, and drawing a disabled one would be a promise we cannot keep.
  bool get isVerifiable => (verificationCode ?? '').trim().isNotEmpty;

  NotarizedDocument copyWith({String? localPath, DateTime? downloadedAt}) =>
      NotarizedDocument(
        id: id,
        title: title,
        notaryName: notaryName,
        notarizedAt: notarizedAt,
        actNumber: actNumber,
        verificationCode: verificationCode,
        register: register,
        localPath: localPath ?? this.localPath,
        downloadedAt: downloadedAt ?? this.downloadedAt,
        fileObjectId: fileObjectId,
      );

  Map<String, Object?> toJson() => <String, Object?>{
    'id': id,
    'title': title,
    if (notaryName != null) 'notaryName': notaryName,
    if (notarizedAt != null)
      'notarizedAt': notarizedAt!.toUtc().toIso8601String(),
    if (actNumber != null) 'actNumber': actNumber,
    if (verificationCode != null) 'verificationCode': verificationCode,
    'register': register.toJson(),
    if (fileObjectId != null) 'fileObjectId': fileObjectId,
    if (localPath != null) 'localPath': localPath,
    if (downloadedAt != null)
      'downloadedAt': downloadedAt!.toUtc().toIso8601String(),
  };

  static NotarizedDocument? fromJson(Map<String, Object?> json) {
    final Object? id = json['id'];
    final Object? title = json['title'];
    if (id is! String || title is! String) return null;
    final Object? register = json['register'];
    return NotarizedDocument(
      id: id,
      title: title,
      notaryName: json['notaryName'] as String?,
      notarizedAt: DateTime.tryParse(json['notarizedAt'] as String? ?? ''),
      actNumber: json['actNumber'] as String?,
      verificationCode: json['verificationCode'] as String?,
      register: register is Map<String, Object?>
          ? NotarialRegisterEntry.fromJson(register)
          : const NotarialRegisterEntry(),
      localPath: json['localPath'] as String?,
      downloadedAt: DateTime.tryParse(json['downloadedAt'] as String? ?? ''),
      fileObjectId:
          json['fileObjectId'] as String? ??
          json['notarizedFileObjectId'] as String?,
    );
  }
}
