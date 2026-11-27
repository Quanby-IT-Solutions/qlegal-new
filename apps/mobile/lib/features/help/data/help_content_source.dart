import 'dart:convert';

import 'package:mobile/core/shell/draft_store.dart';
import 'package:mobile/features/help/domain/help_entry.dart';

/// Server-supplied help copy, overlaid on the bundled text (SUP-1, FR-SUP-07).
///
/// **An overlay, never the floor.** The bundled catalogue always answers; this can only
/// replace an entry, never remove one. A source that could leave a topic empty would put
/// the app one bad fetch away from a help screen with nothing on it.
abstract interface class HelpContentSource {
  /// The latest copy the server has, by registry topic.
  Future<Map<String, HelpEntry>> fetch();
}

/// The shipped implementation: reports nothing new.
///
/// **Does not throw**, unlike most unavailable seams. The correct behaviour with no server
/// is "the bundled copy stands", and that is what an empty overlay means — no caller can
/// mistake it for an error, and no screen shows a failure for content it already has.
/// DES-32 puts the authored copy in the Client-approved Copy Deck; until that arrives there
/// is nothing for a server to serve.
class UnavailableHelpContentSource implements HelpContentSource {
  const UnavailableHelpContentSource();

  @override
  Future<Map<String, HelpEntry>> fetch() async => const <String, HelpEntry>{};
}

/// Keeps the last overlay the server sent, so it survives going offline (FR-SUP-07).
///
/// In plain shared preferences rather than the vault: help copy is public content that says
/// nothing about the person reading it, and SEC-05's encrypted store is for material that
/// identifies someone. Putting public text there would blur the line the audit relies on.
class HelpOverlayCache {
  const HelpOverlayCache(this._storage);

  final SecureKeyValueStore _storage;

  static const String key = 'help_overlay';

  Future<void> save(Map<String, HelpEntry> entries) => _storage.write(
    key,
    jsonEncode(<String, Object?>{
      for (final MapEntry<String, HelpEntry> e in entries.entries)
        e.key: <String, Object?>{'title': e.value.title, 'body': e.value.body},
    }),
  );

  /// The cached overlay, or empty. Never throws and never returns a partial entry: an
  /// entry missing its body would render a help screen with a heading and nothing under it.
  Future<Map<String, HelpEntry>> read() async {
    final String? raw = await _storage.read(key);
    if (raw == null || raw.isEmpty) return const <String, HelpEntry>{};
    try {
      final Object? decoded = jsonDecode(raw);
      if (decoded is! Map<String, Object?>) return const <String, HelpEntry>{};
      final Map<String, HelpEntry> entries = <String, HelpEntry>{};
      for (final MapEntry<String, Object?> e in decoded.entries) {
        final Object? value = e.value;
        if (value is! Map<String, Object?>) continue;
        final Object? title = value['title'];
        final Object? body = value['body'];
        if (title is! String || body is! String) continue;
        if (title.trim().isEmpty || body.trim().isEmpty) continue;
        entries[e.key] = HelpEntry(topic: e.key, title: title, body: body);
      }
      return entries;
    } on FormatException {
      return const <String, HelpEntry>{};
    }
  }

  Future<void> clear() => _storage.delete(key);
}
