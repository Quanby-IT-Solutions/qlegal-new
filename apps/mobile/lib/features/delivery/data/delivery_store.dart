import 'dart:convert';
import 'dart:io';

import 'package:mobile/core/security/retention.dart';
import 'package:mobile/core/shell/draft_store.dart';
import 'package:mobile/features/delivery/domain/notarized_document.dart';

/// Keeps delivered documents readable offline (DEL-1, FR-DEL-05, NFR-OFF-04, SEC-05).
///
/// **Its own drawer (`delivery_`), in the encrypted vault.** A notarized document's
/// metadata names the act, the parties and the notary — "Deed of Sale, notarized by Atty.
/// Reyes on 26 August" is a complete disclosure of a private transaction — so SEC-05 puts
/// it in app-private encrypted storage, and the sign-out purge clears it.
///
/// The **file** is a different matter and is deliberately not stored here: a sealed PDF
/// does not belong in a key-value vault. Its path is recorded, the file itself lives in the
/// app's private directory, and [purge] deletes both. Storing a path without owning the
/// deletion is how an "encrypted" store ends up pointing at a plaintext file nobody removes.
class DeliveryStore {
  const DeliveryStore(
    this._storage, {
    this.retention = const RetentionPolicy.undecided(),
  });

  final SecureKeyValueStore _storage;

  /// SEC-05's local-retention limit. Undecided while Annex E open item #14 is open — the
  /// mechanism is here, the number is the Client's.
  final RetentionPolicy retention;

  static const String prefix = 'delivery_';
  static const String documentsKey = '${prefix}documents';

  Future<void> save(List<NotarizedDocument> documents) => _storage.write(
    documentsKey,
    jsonEncode(documents.map((NotarizedDocument d) => d.toJson()).toList()),
  );

  /// The delivered documents, with anything past the retention limit removed.
  ///
  /// Expiry is applied **on read as well as by [purgeExpired]**, so a document that aged
  /// out while the app was closed is not served up by a cache that only prunes on write.
  Future<List<NotarizedDocument>> read({DateTime? now}) async {
    final String? raw = await _storage.read(documentsKey);
    if (raw == null || raw.isEmpty) return const <NotarizedDocument>[];
    try {
      final Object? decoded = jsonDecode(raw);
      if (decoded is! List) return const <NotarizedDocument>[];
      return decoded
          .whereType<Map<String, Object?>>()
          .map(NotarizedDocument.fromJson)
          .nonNulls
          .where((NotarizedDocument d) => !_hasExpired(d, now))
          .toList();
    } on FormatException {
      return const <NotarizedDocument>[];
    }
  }

  bool _hasExpired(NotarizedDocument document, DateTime? now) {
    final DateTime? at = document.downloadedAt;
    // A document that was never downloaded holds no file and no clock to age from. It is
    // metadata the server can re-send, and expiring it would silently empty the list.
    if (at == null) return false;
    return retention.hasExpired(at, now: now);
  }

  /// Deletes expired **files**, not just their records (SEC-05).
  ///
  /// Returns how many were removed, so a caller can log it. Runs to the end even if one
  /// deletion fails: a purge that stops halfway leaves some of a user's documents on disk
  /// and no indication of which — the same reasoning as `SignOutPurge.run`.
  Future<int> purgeExpired({DateTime? now}) async {
    final List<NotarizedDocument> all = await _readRaw();
    final List<NotarizedDocument> keep = <NotarizedDocument>[];
    int removed = 0;
    for (final NotarizedDocument document in all) {
      if (_hasExpired(document, now)) {
        await _deleteFile(document.localPath);
        removed++;
      } else {
        keep.add(document);
      }
    }
    if (removed > 0) await save(keep);
    return removed;
  }

  /// Clears the drawer **and every downloaded file** (FR-AU-05, SEC-05).
  Future<void> clear() async {
    for (final NotarizedDocument document in await _readRaw()) {
      await _deleteFile(document.localPath);
    }
    await _storage.delete(documentsKey);
  }

  Future<List<NotarizedDocument>> _readRaw() async {
    final String? raw = await _storage.read(documentsKey);
    if (raw == null || raw.isEmpty) return const <NotarizedDocument>[];
    try {
      final Object? decoded = jsonDecode(raw);
      if (decoded is! List) return const <NotarizedDocument>[];
      return decoded
          .whereType<Map<String, Object?>>()
          .map(NotarizedDocument.fromJson)
          .nonNulls
          .toList();
    } on FormatException {
      return const <NotarizedDocument>[];
    }
  }

  static Future<void> _deleteFile(String? path) async {
    if (path == null) return;
    try {
      final File file = File(path);
      if (file.existsSync()) await file.delete();
    } on FileSystemException {
      // Best-effort. A file we cannot delete is reported by nobody being able to open it
      // either; failing the purge over it would leave the *other* files behind too.
    }
  }
}
