import 'dart:convert';

import 'package:mobile/core/shell/draft_store.dart';
import 'package:mobile/features/settings/data/profile_client.dart';

/// The name Home greets with, kept so a cold start without a connection still says it
/// (MQA-3, 2026-10-30).
///
/// **Two strings, never a profile.** [currentProfile] answers null rather than a
/// fabricated profile (`WN-057`), so this is not a cached `UserProfile`: it holds only the
/// greeting's first name and the full name the avatar's initials are read from. Nothing
/// else about the account is written.
///
/// It sits in the same encrypted vault as DOC-2's cached list and is cleared with it by
/// the account-data purge, on sign-out and when a different account signs in (SEC-05).
class GreetingNameCache {
  const GreetingNameCache(this._storage);

  final SecureKeyValueStore _storage;

  static const String key = 'profile_greeting';

  /// Keeps what Home needs from [profile]. A profile with no usable name clears the entry,
  /// so an old name never outlives the server dropping it.
  Future<void> save(UserProfile profile) async {
    final String? first = profile.greetingName;
    if (first == null) return clear();
    await _storage.write(
      key,
      jsonEncode(<String, String>{'first': first, 'name': profile.name.trim()}),
    );
  }

  /// The kept names, or null when there are none or the entry will not parse.
  Future<CachedGreeting?> read() async {
    final String? raw = await _storage.read(key);
    if (raw == null) return null;
    try {
      final Object? decoded = jsonDecode(raw);
      if (decoded is! Map<String, Object?>) return null;
      final Object? first = decoded['first'];
      if (first is! String || first.trim().isEmpty) return null;
      final Object? name = decoded['name'];
      return CachedGreeting(first: first, name: name is String ? name : first);
    } on FormatException {
      return null;
    }
  }

  Future<void> clear() => _storage.delete(key);
}

/// What [GreetingNameCache] keeps: the first name and the full name for initials.
class CachedGreeting {
  const CachedGreeting({required this.first, required this.name});

  final String first;
  final String name;
}
