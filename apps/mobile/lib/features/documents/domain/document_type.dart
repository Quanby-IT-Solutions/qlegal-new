import 'package:mobile/core/l10n/l10n.dart';

/// What the server actually stored, in the words the rest of the app already uses
/// (`WN-222`).
///
/// **The stored type, never the chosen one.** A Word document is converted to PDF on the
/// way in — `FilesService.asPdfIfWord`, `WN-172`/`WN-173` — so the type the picker reported
/// and the type the notary will open are different files for exactly the case a user is
/// most likely to worry about. The app therefore reads the mime the upload answered with
/// and never the one it sent, which is what makes this line a confirmation rather than an
/// echo.
///
/// The three cases are the ones `qlegal-documents` accepts: PDF, `.docx`, and any image
/// (`UploadConstraints.exactTypes`). Anything else maps to `null` rather than a fourth
/// label, because a type this build does not recognise is one it cannot name truthfully.
enum DocumentType {
  pdf,
  wordDocument,
  photo;

  static const String _pdfMime = 'application/pdf';
  static const String _docxMime =
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  static const String _imagePrefix = 'image/';

  /// Reads a server mime type. `null` for absent, empty or unrecognised.
  ///
  /// **`null` rather than a guess**, in both directions: a server that has not been
  /// deployed with `WN-222` yet sends no mime at all, and an unfamiliar one means the
  /// bucket rules changed underneath this build. Showing nothing is correct for both —
  /// a wrong type on a legal document is worse than no type.
  static DocumentType? fromMime(String? mimeType) {
    final String mime = (mimeType ?? '').trim().toLowerCase();
    if (mime.isEmpty) return null;
    if (mime == _pdfMime) return DocumentType.pdf;
    if (mime == _docxMime) return DocumentType.wordDocument;
    if (mime.startsWith(_imagePrefix)) return DocumentType.photo;
    return null;
  }

  String labelOf(AppL10n l10n) => switch (this) {
    DocumentType.pdf => l10n.docTypePdf,
    DocumentType.wordDocument => l10n.docTypeWord,
    DocumentType.photo => l10n.docTypePhoto,
  };
}
