import 'dart:io';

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
/// `GET /files/{id}` streams the object behind `FileObjectTenancyGuard`, which is a
/// **tenancy** check, not a role one: the guard answers "is this file yours?". Reachable
/// because of BEN-1.
class HttpNotarizedDocumentDownloader implements NotarizedDocumentDownloader {
  const HttpNotarizedDocumentDownloader(this._dio, this._directory);

  final Dio _dio;
  final PrivateDirectory _directory;

  static String endpoint(String fileObjectId) =>
      '${ApiConstants.versionedUrl}/files/$fileObjectId';

  /// The subdirectory the sealed PDFs live in.
  ///
  /// **App-private, never the shared Documents or Downloads folder.** A notarised
  /// instrument in a world-readable directory is readable by every app on the device, and
  /// on Android it would also survive the sign-out purge in the media store.
  static const String folderName = 'notarized';

  @override
  Future<NotarizedDocument> download(NotarizedDocument document) async {
    final String? fileObjectId = document.fileObjectId;
    if (fileObjectId == null || fileObjectId.trim().isEmpty) {
      // Nothing to ask for. Refusing here means the screen can say "not available yet"
      // rather than showing a failed request the user cannot act on.
      throw FailureMapper.of(FailureKind.notFound);
    }

    final Response<List<int>> response = await _dio.get<List<int>>(
      endpoint(fileObjectId),
      options: Options(responseType: ResponseType.bytes),
    );
    final List<int>? bytes = response.data;
    if (bytes == null || bytes.isEmpty) {
      // **A zero-byte "notarized document" is worse than none** — it is the one a user
      // would take to a bank. Nothing is written unless there is something to write.
      throw FailureMapper.of(FailureKind.server);
    }

    final Directory root = await _directory();
    final Directory folder = Directory('${root.path}/$folderName');
    if (!folder.existsSync()) folder.createSync(recursive: true);

    // Named by the file object id, not the title: two documents called "Deed of Sale"
    // would otherwise overwrite each other, and the second download would silently
    // replace the first user's copy.
    final File file = File('${folder.path}/$fileObjectId.pdf');
    await file.writeAsBytes(bytes, flush: true);

    return document.copyWith(
      localPath: file.path,
      downloadedAt: DateTime.now(),
    );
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
