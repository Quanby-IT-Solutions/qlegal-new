import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:path_provider/path_provider.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/documents/data/device_downloads.dart';
import 'package:mobile/features/documents/data/saved_document_store.dart';

/// Saves a file into the app's notarized-documents folder and, on Android, also into
/// the system Downloads folder via the existing `DeviceDownloads` MethodChannel
/// (`ph.qlegal.mobile/device_downloads`). No new packages.
///
/// Returns a short message naming where the file landed, for a snackbar or notice.
Future<EnpSavedDownload> enpSaveToSystemDownloads({
  required List<int> bytes,
  required String fileName,
  required AppL10n l10n,
  DeviceDownloads? deviceDownloads,
}) async {
  final String safe = _safeFileName(fileName);
  final Directory folder = await notarizedDocumentsFolder();
  final File local = File('${folder.path}/$safe');
  await local.writeAsBytes(bytes, flush: true);

  String? publicPath;
  if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
    publicPath = await (deviceDownloads ?? const PlatformDeviceDownloads())
        .publish(fileName: safe, bytes: bytes);
  }

  if (publicPath != null && publicPath.isNotEmpty) {
    return EnpSavedDownload(
      localFile: local,
      publicPath: publicPath,
      message: l10n.enpUpSavedToDownloads(publicPath),
    );
  }

  // iOS (and Android without MediaStore): the app Documents / Files folder is the
  // visible place; say so with the local path.
  final String where = !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS
      ? l10n.enpUpIosFilesPath
      : local.path;
  return EnpSavedDownload(
    localFile: local,
    publicPath: null,
    message: l10n.enpUpSavedToPhone(where),
  );
}

/// Result of [enpSaveToSystemDownloads].
class EnpSavedDownload {
  const EnpSavedDownload({
    required this.localFile,
    required this.publicPath,
    required this.message,
  });

  /// App-private (or Files-shared) copy the in-app reader can open.
  final File localFile;

  /// Android MediaStore Downloads path when publish succeeded; otherwise null.
  final String? publicPath;

  /// User-facing "where it went" line.
  final String message;
}

String _safeFileName(String name) {
  final String trimmed = name.trim().isEmpty ? 'document.pdf' : name.trim();
  final String cleaned = trimmed.replaceAll(RegExp(r'[\\/:*?"<>|]'), '_');
  return cleaned.toLowerCase().endsWith('.pdf') ? cleaned : '$cleaned.pdf';
}

/// Temp-dir write for a one-off viewer open (not a Downloads publish).
Future<File> enpWriteTempPdf({
  required List<int> bytes,
  String prefix = 'enp-download-',
}) async {
  final Directory dir = await (await getTemporaryDirectory()).createTemp(
    prefix,
  );
  final File local = File('${dir.path}/document.pdf');
  await local.writeAsBytes(bytes, flush: true);
  return local;
}
