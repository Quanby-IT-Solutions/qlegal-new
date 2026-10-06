import 'dart:convert';

import 'package:mobile/core/shell/draft_store.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';

/// Keeps the last list the server gave us (FR-DOC-09, NFR-OFF-04).
///
/// **In the encrypted vault, not in shared preferences.** The list holds document titles
/// and reference numbers — "Deed of Sale — 14 Mabini St" tells a reader who is selling
/// what, and SEC-05 puts cached artefacts in app-private encrypted storage. Its own
/// namespace, following the `DraftStore` and `OnboardingProgressStore` precedent, so a
/// purge finds it by prefix and D-02's rule about AUTH-1's keys still holds.
class DocumentListCache {
  const DocumentListCache(this._storage);

  final SecureKeyValueStore _storage;

  static const String prefix = 'documents_';
  static const String listKey = '${prefix}list';

  /// The most documents the cache keeps (`WN-283`).
  ///
  /// **The whole list was written on every fetch, and this is encrypted storage.** Each
  /// save serialises every document and hands one string to the platform vault —
  /// EncryptedSharedPreferences on Android, the Keychain on iOS — which encrypts it in
  /// full. At a few dozen documents that is free; at two thousand it is a few hundred
  /// kilobytes encrypted on every pull-to-refresh, on the main isolate, for rows nobody
  /// reads offline.
  ///
  /// Two hundred, newest first, because the list arrives sorted that way and because the
  /// cache exists for NFR-OFF-04 — *seeing your documents without a connection* — not as
  /// a second copy of the account. What is dropped is the oldest, which is the part a
  /// user offline is least likely to be looking for, and nothing is lost: the next
  /// successful fetch holds everything again.
  static const int maxCachedDocuments = 200;

  /// Replaces the cache with what the server just said.
  Future<void> save(DocumentList list) => _storage.write(
    listKey,
    jsonEncode(<String, Object?>{
      'retrievedAt': (list.retrievedAt ?? DateTime.now())
          .toUtc()
          .toIso8601String(),
      'documents': list.documents
          .take(maxCachedDocuments)
          .map((DocumentSummary d) => d.toJson())
          .toList(),
    }),
  );

  /// The cached list, marked stale.
  ///
  /// Returns `null` when there is nothing cached — distinct from an empty list, which
  /// means the server said the user has no documents. Showing "No documents yet" to
  /// someone who has simply never been online would be a confident lie.
  Future<DocumentList?> read() async {
    final String? raw = await _storage.read(listKey);
    if (raw == null || raw.isEmpty) return null;

    try {
      final Object? decoded = jsonDecode(raw);
      if (decoded is! Map<String, Object?>) return null;
      final Object? rows = decoded['documents'];
      if (rows is! List) return null;

      return DocumentList(
        documents: <DocumentSummary>[
          for (final Object? row in rows)
            if (row is Map<String, Object?>)
              // A row that will not parse is dropped, not fatal. One corrupt entry must
              // not cost the user the other eleven.
              if (DocumentSummary.fromJson(row) case final DocumentSummary d) d,
        ],
        retrievedAt: DateTime.tryParse(decoded['retrievedAt'] as String? ?? ''),
        isStale: true,
      );
    } on FormatException {
      return null;
    }
  }

  /// Removes the cache. Called by the sign-out purge (FR-AU-05, SEC-05).
  Future<void> clearAll() async {
    final Map<String, String> all = await _storage.readAll();
    for (final String key in all.keys) {
      if (key.startsWith(prefix)) await _storage.delete(key);
    }
  }
}
