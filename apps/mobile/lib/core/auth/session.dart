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
    this.sessionCookie = '',
  }) : assert(
         accessToken != '',
         'A session without an access token is not a session.',
       );

  /// Short-lived. Attached to requests as `Authorization: Bearer`.
  final String accessToken;

  /// The session cookie, as a ready-to-send `name=value` pair, or `''`.
  ///
  /// **Present only when the backend does not speak bearer** (`WN-301`). BEN-1 registered
  /// Better Auth's `bearer()` plugin so a phone would never need this, and against a
  /// deployment that has it this field stays empty and nothing below changes. The
  /// deployed staging backend does **not** have it: `POST /sign-in/email` answers `200`
  /// with a `set-cookie` and no `set-auth-token`, and every bearer form of the token it
  /// does return — body `token`, signed cookie value — is refused with a `401`. Verified
  /// against stg-qlegal on 2026-10-22.
  ///
  /// So the cookie is the only credential such a server will accept, and an app that
  /// refuses to hold one cannot sign in at all. It is kept in the same Keychain/Keystore
  /// record as the tokens and travels as a `Cookie` header — never a disk jar, which is
  /// what SEC-04 actually prohibits.
  final String sessionCookie;

  /// Whether this session carries a cookie credential.
  bool get hasSessionCookie => sessionCookie.isNotEmpty;

  /// Every credential header this session can present, for HTTP and Socket.IO alike.
  ///
  /// **One answer for both transports** (MQA-5 F1). `67c1e8c64` taught the HTTP client to
  /// send the cookie, but the three sockets kept building `Authorization: Bearer` by hand,
  /// and the deployed backend drops a bearer-only handshake: the session room never heard
  /// the notary plot or sign. Sending both is safe on either backend (measured against
  /// stg-qlegal-docusign on 2026-10-27: bearer alone is disconnected, cookie alone and
  /// bearer plus cookie both authenticate). Empty when there is nothing to send.
  Map<String, String> get authHeaders => <String, String>{
    if (accessToken.isNotEmpty) 'Authorization': 'Bearer $accessToken',
    // l10n-exempt-start: an HTTP header name, never shown (FR-GEN-05)
    if (hasSessionCookie) 'Cookie': sessionCookie,
    // l10n-exempt-end
  };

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
    String? sessionCookie,
  }) => Session(
    accessToken: accessToken ?? this.accessToken,
    refreshToken: refreshToken ?? this.refreshToken,
    expiresAt: expiresAt ?? this.expiresAt,
    accountReference: accountReference ?? this.accountReference,
    sessionCookie: sessionCookie ?? this.sessionCookie,
  );

  Map<String, String> toJson() => <String, String>{
    'accessToken': accessToken,
    'refreshToken': refreshToken,
    'expiresAt': expiresAt.toIso8601String(),
    'accountReference': accountReference,
    'sessionCookie': sessionCookie,
  };

  static Session? fromJson(Map<String, Object?> json) {
    final Object? access = json['accessToken'];
    final Object? refresh = json['refreshToken'];
    final Object? expires = json['expiresAt'];
    final Object? reference = json['accountReference'];
    // Absent in records written before `WN-301`. Those sessions were issued by a bearer
    // backend and need no cookie, so an older record reads as "no cookie" rather than
    // being discarded — a migration that signed everybody out would be a worse bug than
    // the one it migrates past.
    final Object? cookie = json['sessionCookie'];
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
      sessionCookie: cookie is String ? cookie : '',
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
      other.accountReference == accountReference &&
      other.sessionCookie == sessionCookie;

  @override
  int get hashCode => Object.hash(
    accessToken,
    refreshToken,
    expiresAt,
    accountReference,
    sessionCookie,
  );
}
