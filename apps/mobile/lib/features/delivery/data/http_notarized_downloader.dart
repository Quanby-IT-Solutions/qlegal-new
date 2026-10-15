import 'dart:io';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:share_plus/share_plus.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/delivery/data/delivery_seams.dart';
import 'package:mobile/features/delivery/domain/notarized_document.dart';
import 'package:mobile/features/delivery/data/sealed_pdf_fetch.dart';

/// Where downloaded files live, injected so a test needs no plugin.
typedef PrivateDirectory = Future<Directory> Function();

/// Saves the sealed PDF onto the device (WIR-20, FR-DEL-03, NFR-OFF-04).
///
/// **The same route and the same waiting rule as web** (`WN-262`). Both clients read the
/// sealed instrument from `GET /quicksign/{projectId}/notarized-pdf`, which resolves the
/// PDF from the DocOnChain vault rather than handing back whatever object id the row
/// happened to carry. That difference is the feature: the vault publishes the seal a short
/// while *after* the act finishes, and until it does the route answers `425`, not a file.
///
/// A client that treated `425` as an error would tell a user their notarized document had
/// failed seconds before it existed. Web waits — twenty-four attempts, a second growing to
/// four — and so does this, because the two clients are reading the same vault through the
/// same race.
class HttpNotarizedDocumentDownloader implements NotarizedDocumentDownloader {
  const HttpNotarizedDocumentDownloader(
    this._dio,
    this._directory, {
    Future<void> Function(Duration)? sleep,
  }) : _sleep = sleep ?? Future<void>.delayed;

  final Dio _dio;
  final PrivateDirectory _directory;

  /// Injected so a test does not wait out a real backoff.
  final Future<void> Function(Duration) _sleep;

  /// The sealed PDF for a QuickSign project — the route `apps/web` reads.
  ///
  /// Takes the **project** id, not the file object id. The server owns the mapping from one
  /// to the other, and it is the only party that can tell "the vault has not published yet"
  /// apart from "there is no such document" — a client guessing at an object id cannot.
  static String endpoint(String projectId) =>
      '${ApiConstants.versionedUrl}/quicksign/$projectId/notarized-pdf';

  /// The subdirectory the sealed PDFs live in.
  ///
  /// **App-private, never the shared Documents or Downloads folder.** A notarised
  /// instrument in a world-readable directory is readable by every app on the device, and
  /// on Android it would also survive the sign-out purge in the media store.
  static const String folderName = 'notarized';

  /// The retry policy, shared with `HttpIenSigningClient` — see [SealedPdfFetch].
  ///
  /// Re-exported rather than re-declared: the tests and the ENP screens name these, and a
  /// second set of numbers is how two clients come to disagree about how long "not yet"
  /// lasts.
  static const Set<int> retryableStatuses = SealedPdfFetch.retryableStatuses;
  static const int maxAttempts = SealedPdfFetch.maxAttempts;
  static const Duration initialRetryDelay = SealedPdfFetch.initialRetryDelay;
  static const Duration maxRetryDelay = SealedPdfFetch.maxRetryDelay;
  static const double retryBackoff = SealedPdfFetch.retryBackoff;

  @override
  Future<NotarizedDocument> download(NotarizedDocument document) async {
    final String projectId = document.id.trim();
    if (projectId.isEmpty) {
      // Nothing to ask for. Refusing here means the screen can say "not available yet"
      // rather than showing a failed request the user cannot act on.
      throw FailureMapper.of(FailureKind.notFound);
    }

    final Uint8List bytes = await _fetchSealedPdf(projectId);

    final Directory root = await _directory();
    final Directory folder = Directory('${root.path}/$folderName');
    if (!folder.existsSync()) folder.createSync(recursive: true);

    // Named by the project id, not the title: two documents called "Deed of Sale" would
    // otherwise overwrite each other, and the second download would silently replace the
    // first user's copy.
    final File file = File('${folder.path}/$projectId.pdf');
    await file.writeAsBytes(bytes, flush: true);

    return document.copyWith(
      localPath: file.path,
      downloadedAt: DateTime.now(),
    );
  }

  @override
  Future<Uint8List> sealedBytes(String projectId) => _fetchSealedPdf(projectId);

  /// Asks until the vault answers with a PDF, or until waiting stops being reasonable.
  ///
  /// The policy itself lives in [SealedPdfFetch], because `HttpIenSigningClient` fetches
  /// the same kind of file from a different route and has to treat `425` the same way.
  Future<Uint8List> _fetchSealedPdf(String projectId) => SealedPdfFetch.fetch(
    dio: _dio,
    endpoint: endpoint(projectId),
    sleep: _sleep,
    maxAttempts: maxAttempts,
  );
}

/// The OS share sheet (WIR-20, FR-DEL-03).
///
/// **Reports what happened, never what was asked.** `share_plus` returns a status, and a
/// user who dismissed the sheet has not shared anything — telling them they did would be
/// the app claiming an outcome it did not observe.
class PlatformShareSheet implements ShareSheet {
  const PlatformShareSheet();

  @override
  Future<bool> shareFile(String path, {required String title}) async {
    final File file = File(path);
    // A share of a file that is no longer there opens an empty sheet. Reporting false
    // keeps the screen as it was, which is the caller's correct response.
    if (!file.existsSync()) return false;
    try {
      final ShareResult result = await SharePlus.instance.share(
        ShareParams(
          files: <XFile>[XFile(path, mimeType: 'application/pdf')],
          title: title,
        ),
      );
      return result.status == ShareResultStatus.success;
    } on Object {
      // Sharing is a courtesy on top of a document the user can already read. A platform
      // that declined is not an error surface (`WN-055`).
      return false;
    }
  }

  @override
  Future<bool> shareText(String text) async {
    try {
      final ShareResult result = await SharePlus.instance.share(
        ShareParams(text: text),
      );
      return result.status == ShareResultStatus.success;
    } on Object {
      return false;
    }
  }
}
