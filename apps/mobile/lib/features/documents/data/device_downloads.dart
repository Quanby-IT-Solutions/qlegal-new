import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'device_downloads.g.dart';

/// Puts a saved document where the phone's own file browser lists it.
///
/// **Two platforms, two different kinds of nothing.** A download is written into the
/// app's own storage so it can be read offline (NFR-OFF-04) — and on both platforms that
/// folder is, by default, somewhere the person who downloaded it cannot look. iOS fixes
/// that with `UIFileSharingEnabled`, which makes the same folder browsable in Files.
/// Android has no such flag: app storage is private and stays private, so a second copy
/// has to be published into the system Downloads folder through `MediaStore`.
///
/// Reported twice before either existed: "i downloaded it says saved to the phone but i
/// dont see it", then "i dont see the downloaded file on my phone".
abstract interface class DeviceDownloads {
  /// Publishes [bytes] as [fileName] in the phone's Downloads folder.
  ///
  /// Answers where it went, or null where there is nowhere to put it — iOS, where the
  /// app's own folder is already the visible one, and an Android old enough to have no
  /// `MediaStore.Downloads`. Null is not a failure: the document is saved either way, and
  /// the copy in the app is the one the reader opens.
  Future<String?> publish({required String fileName, required List<int> bytes});
}

/// The platform channel the Android host answers (`MainActivity`).
class PlatformDeviceDownloads implements DeviceDownloads {
  const PlatformDeviceDownloads();

  static const MethodChannel _channel = MethodChannel(
    'ph.qlegal.mobile/device_downloads',
  );

  @override
  Future<String?> publish({
    required String fileName,
    required List<int> bytes,
  }) async {
    // iOS has no handler and needs none: `UIFileSharingEnabled` already puts the app's
    // folder in Files, so publishing a second copy would only duplicate it.
    if (defaultTargetPlatform != TargetPlatform.android) return null;
    try {
      return await _channel.invokeMethod<String>(
        'saveToDownloads',
        <String, Object>{
          'fileName': fileName,
          'bytes': Uint8List.fromList(bytes),
        },
      );
    } on PlatformException {
      // The app's copy is already written, so a failure to publish is not a failed
      // download — it is one the user will have to reach through the app.
      return null;
    } on MissingPluginException {
      return null;
    }
  }
}

@Riverpod(keepAlive: true)
DeviceDownloads deviceDownloads(Ref ref) => const PlatformDeviceDownloads();
