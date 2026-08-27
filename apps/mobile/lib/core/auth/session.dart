import 'package:flutter/foundation.dart';

/// A signed-in session (FR-AU-01, FR-AU-04).
///
/// **Nothing here is a credential the user typed.** FR-AU-08 forbids passwords or raw
/// credentials on the device, and the way that requirement is broken is by storing them
/// "just to re-authenticate silently". A session holds tokens the server issued and can
/// revoke; it cannot be used to reconstruct what the user knows.
@immutable
class Session {
  const Session({
    required this.accessToken,
    required this.refreshToken,
    required this.expiresAt,
    required this.accountReference,
  }) : assert(
         accessToken != '',
         'A session without an access token is not a session.',
       );

  /// Short-lived. Attached to requests as `Authorization: Bearer`.
  final String accessToken;

  /// Long-lived, rotated on use. The one thing on the device worth stealing, which is
  /// why it lives only in Keychain/Keystore (SEC-02).
  final String refreshToken;

  /// When [accessToken] stops being accepted.
  ///
  /// Required rather than optional: FR-AU-04 and SF-23 need the app to warn *before*
  /// expiry, and an app that learns of expiry from a 401 cannot warn anyone.
  final DateTime expiresAt;

  /// An opaque server-side identifier for the account.
  ///
  /// Opaque on purpose. FND-4's support context carries it so an agent can find the
  /// account without the user reciting an email address, and OBS-1 must never see it —
  /// which its value vocabulary already makes impossible.
  final String accountReference;

  bool isExpiredAt(DateTime now) => !now.isBefore(expiresAt);

  /// Whether expiry falls within [window] of [now]. Drives the SF-23 warning.
  bool expiresWithin(Duration window, {required DateTime now}) =>
      expiresAt.difference(now) <= window;

  Duration remainingAt(DateTime now) {
    final Duration left = expiresAt.difference(now);
    return left.isNegative ? Duration.zero : left;
  }

  Session copyWith({
    String? accessToken,
    String? refreshToken,
    DateTime? expiresAt,
    String? accountReference,
  }) => Session(
    accessToken: accessToken ?? this.accessToken,
    refreshToken: refreshToken ?? this.refreshToken,
    expiresAt: expiresAt ?? this.expiresAt,
    accountReference: accountReference ?? this.accountReference,
  );

  Map<String, String> toJson() => <String, String>{
    'accessToken': accessToken,
    'refreshToken': refreshToken,
    'expiresAt': expiresAt.toIso8601String(),
    'accountReference': accountReference,
  };

  static Session? fromJson(Map<String, Object?> json) {
    final Object? access = json['accessToken'];
    final Object? refresh = json['refreshToken'];
    final Object? expires = json['expiresAt'];
    final Object? reference = json['accountReference'];
    if (access is! String || access.isEmpty) return null;
    if (refresh is! String) return null;
    if (expires is! String) return null;
    final DateTime? parsed = DateTime.tryParse(expires);
    if (parsed == null) return null;
    return Session(
      accessToken: access,
      refreshToken: refresh,
      expiresAt: parsed,
      accountReference: reference is String ? reference : '',
    );
  }

  /// **Deliberately reveals nothing.**
  ///
  /// SEC-03 and SEC-04 keep tokens out of logs, analytics and crash payloads, and the
  /// commonest way one reaches a log is a `toString()` somebody interpolated while
  /// debugging. There is nothing here to leak, so that debugging session cannot become an
  /// incident.
  @override
  String toString() => 'Session(expiresAt: $expiresAt)';

  @override
  bool operator ==(Object other) =>
      other is Session &&
      other.accessToken == accessToken &&
      other.refreshToken == refreshToken &&
      other.expiresAt == expiresAt &&
      other.accountReference == accountReference;

  @override
  int get hashCode =>
      Object.hash(accessToken, refreshToken, expiresAt, accountReference);
}
