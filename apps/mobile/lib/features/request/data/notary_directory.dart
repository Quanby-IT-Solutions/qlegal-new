import 'dart:convert';

import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/draft_store.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';

/// The certified notaries a user may choose from (WIR-1, FR-REQ-03, FR-REQ-04).
abstract interface class NotaryDirectory {
  /// Notaries who perform [act], optionally narrowed to [mode].
  ///
  /// Filtering is asked of the **server**, not done here. The route takes `notarizationType`
  /// and `sessionMode` as query parameters, and a client that fetched everything and
  /// filtered locally would download a national directory to show five rows.
  Future<List<NotaryOption>> search({NotarialAct? act, SessionMode? mode});
}

/// The shipped implementation — **a real one**.
///
/// `GET /appointments/directory` carries `@AllowAnonymous()` on its handler, so `R-01` does
/// not reach it: no session cookie is involved. This is the third genuinely reachable route
/// wired into the app, after AUTH-3's password reset and DEL-1's document verifier.
class HttpNotaryDirectory implements NotaryDirectory {
  const HttpNotaryDirectory(this._dio);

  final Dio _dio;

  static String get endpoint =>
      '${ApiConstants.versionedUrl}/appointments/directory';

  @override
  Future<List<NotaryOption>> search({
    NotarialAct? act,
    SessionMode? mode,
  }) async {
    final Response<Object?> response = await _dio.get<Object?>(
      endpoint,
      queryParameters: <String, Object?>{
        // `AppointmentNotarizationTypeEnum`, which is what the route takes — **not**
        // `ActTypeEnum`, which mixes documents with acts (`WN-045`).
        if (act != null) 'notarizationType': act.wireName,
        if (mode != null) 'sessionMode': mode.wireName,
      },
    );
    final Object? body = response.data;
    if (body is! List) return const <NotaryOption>[];
    return body
        .whereType<Map<String, Object?>>()
        .map(parseEntry)
        .nonNulls
        .toList();
  }

  /// Reads one directory entry, or `null` when it cannot be trusted.
  ///
  /// A row missing its id, its name or its fee is dropped rather than rendered with a blank
  /// where the price should be — on a screen whose whole purpose is letting someone compare
  /// notaries by price, a missing fee is worse than a missing notary.
  static NotaryOption? parseEntry(Map<String, Object?> json) {
    final Object? id = json['id'];
    final Object? first = json['firstName'];
    final Object? last = json['lastName'];
    final Object? fee = json['baseFee'];
    if (id is! String || id.isEmpty) return null;
    if (first is! String || last is! String) return null;
    if (fee is! num) return null;
    return NotaryOption(
      id: id,
      firstName: first,
      lastName: last,
      city: json['city'] as String? ?? '',
      province: json['province'] as String? ?? '',
      baseFeePhp: fee.round(),
      specializations: _strings(json['specializations']),
      availableModes: _strings(json['availableModes']),
      rating: (json['rating'] as num?)?.toDouble(),
      reviewCount: (json['reviewCount'] as num?)?.toInt(),
      legalSpecializations: _strings(json['legalSpecializations']),
      avatarUrl: _stringOrNull(json['avatarUrl']),
      isOnline: json['isOnline'] == true,
      kind: _stringOrNull(json['kind']),
      bionote: _stringOrNull(json['bionote']),
    );
  }

  /// `whereType<String>()`, not a cast: a cast throws on a number, and one malformed entry
  /// in a list must not take the whole directory with it — the defect found at OPS-1 and
  /// shared with NOT-1 (`WN-064`).
  static String? _stringOrNull(Object? value) =>
      value is String && value.trim().isNotEmpty ? value : null;

  static List<String> _strings(Object? value) =>
      value is List ? value.whereType<String>().toList() : const <String>[];
}

/// Used in tests and wherever a real fetch must not happen.
///
/// Returns an empty list rather than throwing. An empty directory is a **state REQ-1
/// already draws** — "a commissioned notary will be assigned to you", which FR-REQ-01
/// permits — so refusing here would replace a designed screen with an error.
class UnavailableNotaryDirectory implements NotaryDirectory {
  const UnavailableNotaryDirectory();

  @override
  Future<List<NotaryOption>> search({
    NotarialAct? act,
    SessionMode? mode,
  }) async => const <NotaryOption>[];
}

/// The last directory the server gave us, so the step still offers a choice offline
/// (FR-DOC-09's pattern, reused).
///
/// In plain storage, not the vault: a public directory of commissioned notaries is public
/// information and says nothing about the person holding the phone. SEC-05's encrypted store
/// is for material that identifies someone, and adding a door for this would make the
/// storage audit's list longer without making anything safer.
class NotaryDirectoryCache {
  const NotaryDirectoryCache(this._storage);

  final SecureKeyValueStore _storage;

  static const String prefix = 'directory_';

  /// Cached per act, because the list differs per act and one shared key would show a user
  /// the notaries for the act they picked last time.
  static String keyFor(NotarialAct? act) => '$prefix${act?.wireName ?? 'any'}';

  Future<void> save(NotarialAct? act, List<NotaryOption> notaries) =>
      _storage.write(
        keyFor(act),
        jsonEncode(<String, Object?>{
          'retrievedAt': DateTime.now().toUtc().toIso8601String(),
          'notaries': notaries.map(_toJson).toList(),
        }),
      );

  /// The cached list and when it was taken, or `null` when nothing is cached.
  ///
  /// `null` rather than an empty list, because the two mean different things: nothing cached
  /// is "we have never asked", and an empty list is "the server said none".
  Future<({List<NotaryOption> notaries, DateTime? retrievedAt})?> read(
    NotarialAct? act,
  ) async {
    final String? raw = await _storage.read(keyFor(act));
    if (raw == null || raw.isEmpty) return null;
    try {
      final Object? decoded = jsonDecode(raw);
      if (decoded is! Map<String, Object?>) return null;
      final Object? list = decoded['notaries'];
      if (list is! List) return null;
      return (
        notaries: list
            .whereType<Map<String, Object?>>()
            .map(HttpNotaryDirectory.parseEntry)
            .nonNulls
            .toList(),
        retrievedAt: DateTime.tryParse(decoded['retrievedAt'] as String? ?? ''),
      );
    } on FormatException {
      return null;
    }
  }

  Future<void> clear(NotarialAct? act) => _storage.delete(keyFor(act));

  static Map<String, Object?> _toJson(NotaryOption n) => <String, Object?>{
    'id': n.id,
    'firstName': n.firstName,
    'lastName': n.lastName,
    'city': n.city,
    'province': n.province,
    'baseFee': n.baseFeePhp,
    'specializations': n.specializations,
    'availableModes': n.availableModes,
    if (n.rating != null) 'rating': n.rating,
    if (n.reviewCount != null) 'reviewCount': n.reviewCount,
    'legalSpecializations': n.legalSpecializations,
    if (n.avatarUrl != null) 'avatarUrl': n.avatarUrl,
    if (n.kind != null) 'kind': n.kind,
    if (n.bionote != null) 'bionote': n.bionote,
  };
}

/// What the notary step should render right now.
///
/// One value rather than three parallel fields, so a screen cannot show a stale list while
/// claiming it is fresh — the states are mutually exclusive and the type says so.
class NotaryDirectoryState {
  const NotaryDirectoryState({
    required this.notaries,
    this.retrievedAt,
    this.isStale = false,
  });

  static const NotaryDirectoryState empty = NotaryDirectoryState(
    notaries: <NotaryOption>[],
  );

  final List<NotaryOption> notaries;

  /// When the list was fetched. Null when the cache did not record it — the screen says "we
  /// don't know when" rather than inventing a time.
  final DateTime? retrievedAt;

  /// Whether this came from the cache because the server could not be reached.
  final bool isStale;
}

/// Loads the directory, falling back to the cache (FR-REQ-03, NFR-OFF-04).
class NotaryDirectoryLoader {
  const NotaryDirectoryLoader({required this.directory, required this.cache});

  final NotaryDirectory directory;
  final NotaryDirectoryCache cache;

  /// The list for [act], from the server when it answers and from the cache when it does not.
  ///
  /// **A failed fetch is never an error the user sees.** The step has a designed state for an
  /// empty directory — automatic assignment — so a network failure degrades to the cached
  /// list, and then to that designed state. At no point does the user meet a spinner that
  /// never resolves or a dialog about a directory they did not ask to see.
  Future<NotaryDirectoryState> load({
    NotarialAct? act,
    SessionMode? mode,
  }) async {
    try {
      final List<NotaryOption> fresh = await directory.search(
        act: act,
        mode: mode,
      );
      await cache.save(act, fresh);
      return NotaryDirectoryState(notaries: fresh, retrievedAt: DateTime.now());
    } on QFailure {
      return _fromCache(act);
    } on Object {
      return _fromCache(act);
    }
  }

  Future<NotaryDirectoryState> _fromCache(NotarialAct? act) async {
    final ({List<NotaryOption> notaries, DateTime? retrievedAt})? cached =
        await cache.read(act);
    if (cached == null) return NotaryDirectoryState.empty;
    return NotaryDirectoryState(
      notaries: cached.notaries,
      retrievedAt: cached.retrievedAt,
      isStale: true,
    );
  }
}
