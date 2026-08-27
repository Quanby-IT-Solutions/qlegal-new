import 'package:mobile/core/shell/shell.dart';

/// A [SecureKeyValueStore] that keeps everything in a map.
///
/// The real one is a platform channel, so exercising [DraftStore] against it would test
/// the plugin rather than the store. What matters here is the store's own behaviour —
/// namespacing, empty-means-delete, corrupt-value recovery and the purge.
class InMemorySecureStore implements SecureKeyValueStore {
  final Map<String, String> values = <String, String>{};

  @override
  Future<String?> read(String key) async => values[key];

  @override
  Future<void> write(String key, String value) async => values[key] = value;

  @override
  Future<void> delete(String key) async => values.remove(key);

  @override
  Future<Map<String, String>> readAll() async => Map<String, String>.of(values);
}
