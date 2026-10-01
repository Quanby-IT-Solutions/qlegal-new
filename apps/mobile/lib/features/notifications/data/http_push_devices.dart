import 'dart:math' as math;

import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/core/shell/draft_store.dart';
import 'package:mobile/features/notifications/data/push_registrar.dart';

/// Where a push token comes from (BEN-2, INT-08).
///
/// **Separated from the server call on purpose.** BEN-2 delivers the association — which
/// user a token belongs to — and that half is real. Obtaining the token needs an FCM/APNs
/// plugin and the `FCM_*`/`APNS_*` credentials, which are INT-08's and still unset. Two
/// seams make it visible which half is missing; one would hide a working server behind a
/// missing plugin.
abstract interface class PushTokenSource {
  /// The platform's current token, or throws if it cannot produce one.
  Future<String> token();

  /// `ios` or `android`, as the server's `platform` field expects.
  String get platform;

  /// Each new token the platform issues when it rotates the old one (FR-NOT-01's "refresh
  /// on rotation"). `PushRegistration` listens and re-sends it under the same device id.
  Stream<String> get rotations;
}

/// The shipped implementation: refuses.
///
/// No messaging plugin is wired and no credentials exist. It throws rather than returning a
/// fake token — a no-op would make every caller believe the device is registered, and the
/// failure would surface months later as "I never got the notification" (`R-24`).
class UnavailablePushTokenSource implements PushTokenSource {
  const UnavailablePushTokenSource();

  @override
  Future<String> token() async => throw FailureMapper.of(FailureKind.unknown);

  @override
  String get platform => 'android';

  /// Nothing to rotate: no plugin has ever issued a token.
  @override
  Stream<String> get rotations => const Stream<String>.empty();
}

/// This installation's stable identifier.
///
/// **Generated once and kept**, because it is the server's upsert key: a device id that
/// changed on each launch would add a row per launch, and four rows is four copies of every
/// notification. It identifies an *installation*, not a person — it is created before
/// anyone signs in and says nothing about who they are.
class DeviceIdentity {
  const DeviceIdentity(this._store);

  final SecureKeyValueStore _store;

  static const String key = 'push_device_id';

  Future<String> read({math.Random? random}) async {
    final String? existing = await _store.read(key);
    if (existing != null && existing.isNotEmpty) return existing;
    final math.Random rng = random ?? math.Random.secure();
    final StringBuffer out = StringBuffer();
    for (int i = 0; i < 16; i++) {
      out.write(rng.nextInt(256).toRadixString(16).padLeft(2, '0'));
    }
    final String created = out.toString();
    await _store.write(key, created);
    return created;
  }
}

/// The server half of push registration (BEN-2, FR-NOT-01).
///
/// Reachable because of BEN-1: registration is authenticated, and it has to be — the whole
/// point is associating a token with a user, and an anonymous caller has nobody to
/// associate it with.
class HttpPushRegistrar implements PushRegistrar {
  const HttpPushRegistrar({
    required Dio dio,
    required PushTokenSource source,
    required DeviceIdentity identity,
  }) : _dio = dio,
       _source = source,
       _identity = identity;

  final Dio _dio;
  final PushTokenSource _source;
  final DeviceIdentity _identity;

  static String get registerEndpoint =>
      '${ApiConstants.versionedUrl}/push/devices';
  static String get retireEndpoint =>
      '${ApiConstants.versionedUrl}/push/devices/retire';

  @override
  Future<String> register() async {
    final String token = await _source.token();
    await _send(token);
    return token;
  }

  /// Re-registers under the same device id when the platform rotates the token.
  ///
  /// The server upserts on `(user, device)`, so this **replaces** rather than accumulates —
  /// which is the property FR-NOT-01's "token lifecycle" actually needs.
  @override
  Future<void> refresh(String token) => _send(token);

  /// Retires the device server-side.
  ///
  /// **The token is not sent.** The server retires by device, and a token is a capability:
  /// putting it in a sign-out request body is one more place it can be logged. The
  /// parameter stays because `PushRegistrar` promises it and AUTH-1's purge holds it.
  @override
  Future<void> deregister(String token) async {
    await _dio.post<Object?>(
      retireEndpoint,
      data: <String, Object?>{'deviceId': await _identity.read()},
    );
  }

  Future<void> _send(String token) async {
    await _dio.post<Object?>(
      registerEndpoint,
      data: <String, Object?>{
        'deviceId': await _identity.read(),
        'platform': _source.platform,
        'token': token,
      },
    );
  }
}
