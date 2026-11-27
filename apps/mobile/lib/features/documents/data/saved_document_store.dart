import 'dart:convert';
import 'dart:io';

import 'package:mobile/core/shell/draft_store.dart';
import 'package:path_provider/path_provider.dart';

/// The folder every read or downloaded document is written to.
///
/// Not a `Documents` subfolder: `getApplicationDocumentsDirectory()` already *is*
/// `<container>/Documents` on iOS, so that nested one inside the other and read as
/// "NotarioPH → Documents → Documents" in Files. Named for what is in it instead.
Future<Directory> notarizedDocumentsFolder() async {
  final Directory root = await getApplicationDocumentsDirectory();
  // l10n-exempt-start: a folder name on disk, not display copy. The user does read it
  // in Files, but translating it would orphan every file already saved under the old
  // name the moment they changed language.
  final Directory folder = Directory('${root.path}/Notarized documents');
  // l10n-exempt-end
  if (!folder.existsSync()) folder.createSync(recursive: true);
  return folder;
}

/// A document already written to this phone, and what it takes to open it.
class SavedDocument {
  const SavedDocument({
    required this.fileName,
    required this.sealed,
    this.password,
    this.downloaded = false,
  });

  /// The file's name inside [notarizedDocumentsFolder]. A name rather than a path because
  /// iOS moves the app container on update, so a stored absolute path goes stale.
  final String fileName;

  /// The sealed PDF rather than the file as uploaded. Only a sealed copy is final, so only
  /// a sealed copy is opened without asking the server first.
  final bool sealed;

  /// What opens the sealed PDF, kept so it opens with no connection.
  final String? password;

  /// Saved by Download, not only read. Read writes the same file, but only Download
  /// publishes it to the phone's Downloads, so only Download may say "Saved to this phone".
  final bool downloaded;

  Map<String, Object?> toJson() => <String, Object?>{
    'fileName': fileName,
    'sealed': sealed,
    'password': password,
    'downloaded': downloaded,
  };

  static SavedDocument? fromJson(Object? json) {
    if (json is! Map<String, Object?>) return null;
    final Object? fileName = json['fileName'];
    if (fileName is! String || fileName.isEmpty) return null;
    return SavedDocument(
      fileName: fileName,
      sealed: json['sealed'] == true,
      password: json['password'] as String?,
      downloaded: json['downloaded'] == true,
    );
  }
}

/// Which documents are on this phone, so a downloaded notarized document opens with no
/// connection (MQA-6 F1, NFR-OFF-04).
///
/// **In the encrypted vault, beside the list it belongs to.** A record holds the sealed
/// PDF's password, which is a credential to a notarial instrument, so it sits in the same
/// Keychain/Keystore drawer as DOC-2's cached list (`documents_`, SEC-02) rather than in
/// preferences. The account purge clears the records and deletes the files, as DEL-1's
/// store does, because a notarized deed left on a shared handset is the most sensitive
/// thing this app produces (SEC-05).
///
/// Best-effort throughout: a vault that cannot be read means "nothing saved", never a
/// failed read of a document the server can still send.
class SavedDocumentStore {
  const SavedDocumentStore(
    this._storage, {
    Future<Directory> Function() folder = notarizedDocumentsFolder,
  }) : _folder = folder;

  final SecureKeyValueStore _storage;
  final Future<Directory> Function() _folder;

  static const String prefix = 'documents_saved_';

  /// One record per document of an appointment. [documentFileId] is null where the caller
  /// means the appointment's first document, and stays null on every call for that row.
  static String keyFor(String documentId, String? documentFileId) =>
      '$prefix$documentId/${documentFileId ?? ''}';

  Future<SavedDocument?> recall(
    String documentId,
    String? documentFileId,
  ) async {
    try {
      final String? raw = await _storage.read(
        keyFor(documentId, documentFileId),
      );
      if (raw == null || raw.isEmpty) return null;
      return SavedDocument.fromJson(jsonDecode(raw));
    } on Object {
      return null;
    }
  }

  /// The saved sealed copy and its password, when one is on the phone; null otherwise.
  Future<({File file, String? password})?> openable(
    String documentId,
    String? documentFileId,
  ) async {
    final SavedDocument? saved = await recall(documentId, documentFileId);
    if (saved == null || !saved.sealed) return null;
    final File? file = await _existing(saved.fileName);
    return file == null ? null : (file: file, password: saved.password);
  }

  /// The saved original, when the copy on the phone is the file as uploaded (MQA-6 F3).
  ///
  /// **Only for when the server cannot be reached.** An original may have been notarized
  /// since it was saved, so [openable] never offers it; but a user offline who saved it is
  /// better served by the file, plainly labelled, than by "try again once you're online".
  Future<File?> original(String documentId, String? documentFileId) async {
    final SavedDocument? saved = await recall(documentId, documentFileId);
    if (saved == null || saved.sealed) return null;
    return _existing(saved.fileName);
  }

  /// Whether Download already kept this document, and the file is still there.
  Future<bool> isDownloaded(String documentId, String? documentFileId) async {
    final SavedDocument? saved = await recall(documentId, documentFileId);
    if (saved == null || !saved.downloaded) return false;
    return await _existing(saved.fileName) != null;
  }

  /// Records a file just written. `downloaded` is kept once set: reading a downloaded
  /// document again does not take its "Saved" back.
  Future<void> remember(
    String documentId,
    String? documentFileId,
    SavedDocument document,
  ) async {
    try {
      final SavedDocument? before = await recall(documentId, documentFileId);
      await _storage.write(
        keyFor(documentId, documentFileId),
        jsonEncode(
          SavedDocument(
            fileName: document.fileName,
            sealed: document.sealed,
            password: document.password,
            downloaded: document.downloaded || (before?.downloaded ?? false),
          ).toJson(),
        ),
      );
    } on Object {
      // Not fatal: the document is on screen either way, it simply will not open offline.
    }
  }

  /// Deletes every saved file and its record. Part of the account purge.
  Future<void> clearAll() async {
    final Map<String, String> all = await _storage.readAll();
    for (final MapEntry<String, String> entry in all.entries) {
      if (!entry.key.startsWith(prefix)) continue;
      try {
        final SavedDocument? saved = SavedDocument.fromJson(
          jsonDecode(entry.value),
        );
        if (saved != null) await (await _existing(saved.fileName))?.delete();
      } on Object {
        // A file we cannot delete must not leave the other records behind.
      }
      await _storage.delete(entry.key);
    }
  }

  Future<File?> _existing(String fileName) async {
    try {
      final File file = File('${(await _folder()).path}/$fileName');
      return file.existsSync() ? file : null;
    } on Object {
      return null;
    }
  }
}
