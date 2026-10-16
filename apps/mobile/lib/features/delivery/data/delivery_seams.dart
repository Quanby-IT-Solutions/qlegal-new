import 'dart:typed_data';

import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/delivery/domain/notarized_document.dart';

/// The seal exists, but DocOnChain has not published it yet (`WN-262`).
///
/// **A [QFailure] now, and that is the point.** This used to be its own bare type, on the
/// grounds that every kind in [FailureKind] said something had gone wrong while this says
/// nothing has — the notarial act finished and the vault is still writing. The reasoning
/// was right and the conclusion stopped being so once [FailureKind.notReady] existed:
/// outside the one screen that caught the type by name, an exception the shell does not
/// recognise becomes `unknown`, and "we're not sure what went wrong. Our team can help you
/// from here" is exactly the alarming, false reading the old note was trying to avoid.
///
/// Being a `QFailure` means every screen gets the right words for free, and the screens
/// that catch it by name — the delivery screen, which has its own fuller copy — still do.
class NotarizedPdfNotReady extends QFailure {
  const NotarizedPdfNotReady()
    : super(
        kind: FailureKind.notReady,
        recovery: FailureRecovery.retry,
        // `FailureMapper.supportCodes[notReady]`, which a const constructor cannot read.
        // `delivery_seams_test` asserts the two agree.
        supportCode: 'QL43',
      );
}

/// Saves the sealed PDF onto the device (DEL-1, FR-DEL-03, NFR-OFF-04).
abstract interface class NotarizedDocumentDownloader {
  /// Streams the notarized file and returns the document with its local path set.
  Future<NotarizedDocument> download(NotarizedDocument document);

  /// The sealed bytes for a QuickSign project, for callers that write their own file.
  ///
  /// **On the seam rather than private to the downloader**, because the documents list
  /// needs exactly this and must not reimplement it (`WN-263`). Writing a second fetch
  /// would mean a second place that has to know about the `425` wait and the `%PDF` check,
  /// and the one that forgot would put an error page on a user's phone called `.pdf`.
  Future<Uint8List> sealedBytes(String projectId);
}

/// A downloader for builds that genuinely have no transport: **refuses**.
///
/// **No longer the shipped implementation** (`WN-262`). This existed because `R-01` read
/// the notarized routes as cookie-authenticated, and a native client cannot hold a session
/// cookie. That premise was wrong about this app: the shell sends
/// `Authorization: Bearer <accessToken>` and deliberately keeps no cookie jar at all, and
/// `GET /quicksign/{projectId}/notarized-pdf` sits behind the same `QlegalSessionGuard` as
/// the upload routes the app has been using all along. `HttpNotarizedDocumentDownloader`
/// is wired instead.
///
/// Kept as the seam's null object — a test that wants "this device cannot fetch" needs one
/// — and it still throws rather than writing a placeholder. A zero-byte "notarized
/// document" on a user's phone is worse than no document: it is the one they would take to
/// a bank.
class UnavailableNotarizedDocumentDownloader
    implements NotarizedDocumentDownloader {
  const UnavailableNotarizedDocumentDownloader();

  @override
  Future<NotarizedDocument> download(NotarizedDocument document) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<Uint8List> sealedBytes(String projectId) async =>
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
