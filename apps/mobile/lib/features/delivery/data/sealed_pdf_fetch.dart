import 'dart:typed_data';

import 'package:dio/dio.dart';

import 'package:mobile/features/delivery/data/delivery_seams.dart';

/// Asks for a sealed PDF until the vault has one, or until waiting stops being reasonable.
///
/// **"Not yet" is not "no", and two clients have to agree about that.** DocOnChain
/// publishes the seal a short while *after* the act finishes, and until it does the route
/// answers `425`. The delivery downloader knew that; `HttpIenSigningClient` did not, and
/// did a plain `GET` — so opening a freshly notarised document from the Requests list
/// turned the wait into "something went wrong", with the vault's own sentence
/// ("DocOnChain has not published…") buried in the bytes of a failed response.
///
/// So the policy lives here and both call it, rather than one of them carrying a second
/// copy that drifts — which is what D-02 §2 calls a defect rather than a shortcut.
class SealedPdfFetch {
  const SealedPdfFetch._();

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

  /// Fetches [endpoint] until it answers with a PDF.
  ///
  /// Throws [NotarizedPdfNotReady] when the wait runs out — out of patience, not out of
  /// hope — so the screen can say the seal is still being prepared instead of reporting a
  /// failure. Any other status throws as it always did, and the shell maps it.
  static Future<Uint8List> fetch({
    required Dio dio,
    required String endpoint,
    required Future<void> Function(Duration) sleep,
    int maxAttempts = SealedPdfFetch.maxAttempts,
  }) async {
    Duration delay = initialRetryDelay;

    for (int attempt = 1; attempt <= maxAttempts; attempt++) {
      final Response<List<int>> response = await dio.get<List<int>>(
        endpoint,
        options: Options(
          responseType: ResponseType.bytes,
          // Resolved here rather than thrown, so the shell does not map "the seal is
          // still being published" onto a failure the screen would render as a refusal.
          validateStatus: (int? status) =>
              status == 200 ||
              (status != null && retryableStatuses.contains(status)),
        ),
      );

      if (response.statusCode == 200) {
        final List<int>? body = response.data;
        // **Checked for what it is, not for what was asked.** The server streams the
        // vault's bytes, and a vault that answered with an error page or an empty object
        // would otherwise be written to disk as a `.pdf` — the zero-byte "notarized
        // document" a user would take to a bank.
        if (isPdf(body)) return Uint8List.fromList(body!);
      }

      if (attempt == maxAttempts) break;
      await sleep(delay);
      delay = nextDelay(delay);
    }

    throw const NotarizedPdfNotReady();
  }

  static Duration nextDelay(Duration current) {
    final int next = (current.inMilliseconds * retryBackoff).round();
    return next >= maxRetryDelay.inMilliseconds
        ? maxRetryDelay
        : Duration(milliseconds: next);
  }

  /// Whether these bytes actually begin a PDF.
  static bool isPdf(List<int>? bytes) =>
      bytes != null &&
      bytes.length > 4 &&
      bytes[0] == 0x25 &&
      bytes[1] == 0x50 &&
      bytes[2] == 0x44 &&
      bytes[3] == 0x46;
}
