import 'dart:io';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:share_plus/share_plus.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/delivery/data/delivery_seams.dart';
import 'package:mobile/features/delivery/domain/notarized_document.dart';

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

  /// The statuses that mean "not yet", not "no".
  ///
  /// `425 Too Early` is the archive service's own answer while DocOnChain is still
  /// publishing; `503` is the vault being briefly unreachable. Everything else is a real
  /// refusal and is left to the shell to map (FR-GEN-05).
  static const Set<int> retryableStatuses = <int>{425, 503};

  /// Web's numbers, deliberately: a user pressing View is patient, and the seal usually
  /// lands within seconds.
  static const int maxAttempts = 24;
  static const Duration initialRetryDelay = Duration(seconds: 1);
  static const Duration maxRetryDelay = Duration(seconds: 4);
  static const double retryBackoff = 1.25;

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
  Future<Uint8List> _fetchSealedPdf(String projectId) async {
    Duration delay = initialRetryDelay;

    for (int attempt = 1; attempt <= maxAttempts; attempt++) {
      final Response<List<int>> response = await _dio.get<List<int>>(
        endpoint(projectId),
        options: Options(
          responseType: ResponseType.bytes,
          // `425` and `503` are resolved here rather than thrown, so the shell does not map
          // "the seal is still being published" onto a failure the screen would render as a
          // refusal. Every other status still throws and is still mapped by FND-6.
          validateStatus: (int? status) =>
              status == 200 ||
              (status != null && retryableStatuses.contains(status)),
        ),
      );

      final int? status = response.statusCode;
      if (status == 200) {
        final List<int>? body = response.data;
        // **Checked for what it is, not for what was asked.** The server streams the vault's
        // bytes, and a vault that answered with an error page or an empty object would
        // otherwise be written to disk as a `.pdf` — the zero-byte "notarized document" a
        // user would take to a bank. `%PDF` is the same magic the backend validates on.
        if (_isPdf(body)) return Uint8List.fromList(body!);
      }

      if (attempt == maxAttempts) break;
      await _sleep(delay);
      delay = _nextDelay(delay);
    }

    // Out of patience, not out of hope: the document is not lost, the seal simply has not
    // been published yet, and the screen's copy says to try again shortly.
    throw const NotarizedPdfNotReady();
  }

  static Duration _nextDelay(Duration current) {
    final int next = (current.inMilliseconds * retryBackoff).round();
    return next >= maxRetryDelay.inMilliseconds
        ? maxRetryDelay
        : Duration(milliseconds: next);
  }

  /// Whether these bytes actually begin a PDF.
  static bool _isPdf(List<int>? bytes) {
    if (bytes == null || bytes.length < 5) return false;
    // "%PDF" — the same four bytes `NotarizedPdfArchiveService.isValidPdfBuffer` checks.
    return bytes[0] == 0x25 &&
        bytes[1] == 0x50 &&
        bytes[2] == 0x44 &&
        bytes[3] == 0x46;
  }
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
