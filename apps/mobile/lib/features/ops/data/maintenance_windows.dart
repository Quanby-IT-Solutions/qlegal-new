import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';

/// Who a notice is for — `MaintenanceAudienceEnum`.
///
/// The mobile app is the **client** audience. `enp` windows are for the notary web app and
/// are dropped rather than shown: a notice about a system this user never touches is noise
/// they will learn to scroll past.
enum MaintenanceAudience {
  all('all'),
  enp('enp'),
  client('client');

  const MaintenanceAudience(this.wireName);

  final String wireName;

  bool get reachesThisApp =>
      this == MaintenanceAudience.all || this == MaintenanceAudience.client;

  static MaintenanceAudience? fromWire(String? value) {
    for (final MaintenanceAudience audience in values) {
      if (audience.wireName == value) return audience;
    }
    return null;
  }
}

/// A scheduled maintenance window (`MaintenanceWindowSchema`).
class MaintenanceWindow {
  const MaintenanceWindow({
    required this.id,
    required this.title,
    required this.message,
    required this.audience,
    required this.startsAt,
    required this.endsAt,
  });

  final String id;
  final String title;

  /// The operator's own wording. Shown as written — this app does not paraphrase an
  /// operational notice it did not author.
  final String message;

  final MaintenanceAudience audience;

  /// In UTC. Rendered in Asia/Manila, 12-hour, by `PhFormats` (NFR-LOC-02).
  final DateTime startsAt;
  final DateTime endsAt;

  /// Whether the window is still ahead of, or around, [now].
  ///
  /// A window that has finished is **not** shown: a stale notice is worse than none,
  /// because it teaches the user that the banner does not mean anything.
  bool isCurrentOrUpcoming(DateTime now) => now.isBefore(endsAt);

  /// Whether [now] falls inside the window.
  bool isActive(DateTime now) =>
      !now.isBefore(startsAt) && now.isBefore(endsAt);

  static MaintenanceWindow? fromJson(Map<String, Object?> json) {
    final Object? id = json['id'];
    if (id is! String || id.isEmpty) return null;
    final DateTime? starts = DateTime.tryParse(
      json['startsAt'] as String? ?? '',
    );
    final DateTime? ends = DateTime.tryParse(json['endsAt'] as String? ?? '');
    // A window with no times cannot be stated in Manila time, and a banner that names no
    // hours is a warning the user cannot plan around.
    if (starts == null || ends == null) return null;
    final MaintenanceAudience? audience = MaintenanceAudience.fromWire(
      json['audience'] as String?,
    );
    // An unrecognised audience is dropped rather than shown to everyone: guessing wrong
    // here means telling clients about an ENP-only outage.
    if (audience == null) return null;
    final Object? title = json['title'];
    final Object? message = json['message'];
    return MaintenanceWindow(
      id: id,
      title: title is String ? title : '',
      message: message is String ? message : '',
      audience: audience,
      startsAt: starts.toUtc(),
      endsAt: ends.toUtc(),
    );
  }
}

/// Upcoming maintenance, for the advance notice (WIR-3, FR-GEN-10, NFR-REL-05).
abstract interface class MaintenanceWindows {
  Future<List<MaintenanceWindow>> upcoming();
}

/// The shipped implementation (WIR-3). Reachable because of BEN-1.
///
/// `GET /maintenance/notices` carries `@AllowAnonymous()` but its handler returns `[]`
/// without a session — it does not reject an anonymous caller, it simply tells them
/// nothing. That is why this ticket moved out of the no-dependency wave (`WN-069`).
class HttpMaintenanceWindows implements MaintenanceWindows {
  const HttpMaintenanceWindows(this._dio);

  final Dio _dio;

  static String get endpoint =>
      '${ApiConstants.versionedUrl}/maintenance/notices';

  /// Returns empty rather than throwing.
  ///
  /// **A notice nobody could fetch is not an incident.** The criterion is that a failed
  /// fetch leaves the app behaving exactly as before — no banner, and no error — so the
  /// failure is swallowed here rather than surfaced to a screen that would have to decide
  /// to ignore it.
  @override
  Future<List<MaintenanceWindow>> upcoming() async {
    try {
      final Response<Object?> response = await _dio.get<Object?>(
        endpoint,
        queryParameters: <String, Object?>{'includePast': false},
      );
      final Object? body = response.data;
      final Object? rows = body is Map<String, Object?> ? body['data'] : body;
      if (rows is! List) return const <MaintenanceWindow>[];
      return rows
          .whereType<Map<String, Object?>>()
          .map(MaintenanceWindow.fromJson)
          .nonNulls
          .where((MaintenanceWindow w) => w.audience.reachesThisApp)
          .toList()
        // Soonest first: the window a user needs to plan around is the next one.
        ..sort(
          (MaintenanceWindow a, MaintenanceWindow b) =>
              a.startsAt.compareTo(b.startsAt),
        );
    } on Object {
      return const <MaintenanceWindow>[];
    }
  }

  /// The one window worth showing at [now], or null.
  static MaintenanceWindow? nextOf(
    List<MaintenanceWindow> windows,
    DateTime now,
  ) {
    for (final MaintenanceWindow window in windows) {
      if (window.isCurrentOrUpcoming(now)) return window;
    }
    return null;
  }
}

/// Used where the notice list must not be fetched. Reports nothing, silently.
///
/// **Silent rather than refusing, unlike most seams here.** An absent advance notice is a
/// missing courtesy; an exception on app open would be an outage. OPS-1's live kill-switch
/// is the mechanism that actually stops anything.
class UnavailableMaintenanceWindows implements MaintenanceWindows {
  const UnavailableMaintenanceWindows();

  @override
  Future<List<MaintenanceWindow>> upcoming() async =>
      const <MaintenanceWindow>[];
}
