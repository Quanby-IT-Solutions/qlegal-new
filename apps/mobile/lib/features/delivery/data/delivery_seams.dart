import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/delivery/domain/notarized_document.dart';

/// Saves the sealed PDF onto the device (DEL-1, FR-DEL-03, NFR-OFF-04).
abstract interface class NotarizedDocumentDownloader {
  /// Streams the notarized file and returns the document with its local path set.
  Future<NotarizedDocument> download(NotarizedDocument document);
}

/// The shipped implementation: **refuses**.
///
/// The sealed PDF lives behind `notarizedFileObjectId` in the user's own object storage,
/// which is an authenticated route — and `R-01` still stands: a native client cannot hold
/// the session cookie those routes authenticate by. Downloading is therefore unreachable,
/// and the screen says so and names email delivery instead, which FR-DEL-01 already
/// requires of the server.
///
/// It throws rather than writing a placeholder file. A zero-byte "notarized document" on a
/// user's phone is worse than no document: it is the one they would take to a bank.
class UnavailableNotarizedDocumentDownloader
    implements NotarizedDocumentDownloader {
  const UnavailableNotarizedDocumentDownloader();

  @override
  Future<NotarizedDocument> download(NotarizedDocument document) async =>
      throw FailureMapper.of(FailureKind.unknown);
}

/// Hands a saved file to the OS share sheet (FR-DEL-03).
abstract interface class ShareSheet {
  /// Shares the file at [path]. Returns false if the platform declined to open the sheet.
  Future<bool> shareFile(String path, {required String title});

  /// Shares plain text — the verification code, which needs no file (FR-DEL-04).
  Future<bool> shareText(String text);
}

/// The shipped implementation: reports that it could not open the sheet.
///
/// **Does not throw**, unlike the downloader. Sharing is an optional courtesy on top of a
/// document the user can already read, and the caller's correct response to "the sheet did
/// not open" is to keep the screen as it was — not to show an error. Nothing succeeds
/// silently: `false` is never mistaken for "shared".
class UnavailableShareSheet implements ShareSheet {
  const UnavailableShareSheet();

  @override
  Future<bool> shareFile(String path, {required String title}) async => false;

  @override
  Future<bool> shareText(String text) async => false;
}

/// Puts text on the system clipboard (FR-DEL-04).
///
/// A seam rather than a direct `Clipboard.setData` call so the copy can be asserted without
/// a platform channel, and so the one place that copies a legal reference is visible.
abstract interface class ClipboardWriter {
  Future<void> copy(String text);
}
