import 'dart:io';

import 'dart:convert';

import 'package:dio/dio.dart';

import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/draft_store.dart';
import 'package:mobile/features/ops/domain/operational_state.dart';

/// Reads the platform's operational state (OPS-1, FR-GEN-10, NFR-REL-05).
abstract interface class RemoteConfigClient {
  Future<OperationalState> fetch();
}

/// The shipped implementation — **real, for two of the three answers**.
///
/// `GET /maintenance/status` and `GET /platform-modules/*` are all declared public and
/// carry `@AllowAnonymous()` on the controller, so `R-01` does not reach them. The
/// kill-switch and the feature flags are therefore live today; a super-admin can pause
/// notarization or payments and this app will honour it without a store release, which is
/// exactly what NFR-REL-05 asks for.
///
/// **The minimum version is the gap.** No route publishes one — see `WN-063` — so
/// `minimumVersion` stays null and `UpdateRequirement` never becomes `forced` in
/// production. The screen and the version comparison are built and tested against injected
/// values, so answering the gap is a one-field change.
class HttpRemoteConfigClient implements RemoteConfigClient {
  const HttpRemoteConfigClient(this._dio);

  final Dio _dio;

  static String get maintenanceEndpoint =>
      '${ApiConstants.versionedUrl}/maintenance/status';

  static String moduleEndpoint(FeatureFlag flag) =>
      '${ApiConstants.versionedUrl}/platform-modules/${flag.moduleKey}';

  @override
  Future<OperationalState> fetch() async {
    final ({bool enabled, String? message, String? minimumVersion})?
    maintenance = await _maintenance();
    final Set<FeatureFlag> disabled = <FeatureFlag>{};
    for (final FeatureFlag flag in FeatureFlag.values) {
      // **A flag we could not read is treated as on.** Failing closed would let one
      // unreachable endpoint disable a working feature for everyone, which is a
      // self-inflicted outage; failing open leaves the app exactly as it was.
      if (await _isModuleEnabled(flag) == false) disabled.add(flag);
    }

    // Maintenance is the one answer that must not be guessed either way. If the switch
    // itself could not be read, the previous state stands — the caller falls back to
    // last-known-good rather than taking this reply as "all clear".
    if (maintenance == null) {
      throw const _ConfigUnavailable();
    }

    return OperationalState(
      isUnderMaintenance: maintenance.enabled,
      maintenanceMessage: maintenance.message,
      // BEN-4 — published on the same public reply, because a user below the minimum
      // cannot authenticate to find out they are below it.
      minimumVersion: maintenance.minimumVersion,
      disabledFlags: disabled,
      retrievedAt: DateTime.now(),
    );
  }

  /// The switch and the operator's message together — they arrive in one reply and are
  /// meaningless apart, so they are returned as one value rather than stashed in a field.
  Future<({bool enabled, String? message, String? minimumVersion})?>
  _maintenance() async {
    try {
      final Response<Object?> response = await _dio.get<Object?>(
        maintenanceEndpoint,
      );
      final Object? body = response.data;
      if (body is! Map<String, Object?>) return null;
      final Object? enabled = body['enabled'];
      if (enabled is! bool) return null;
      return (
        enabled: enabled,
        message: body['message'] as String?,
        minimumVersion: minimumVersionFor(body),
      );
    } on Object {
      return null;
    }
  }

  /// The minimum for **this** platform (BEN-4, NFR-REL-02).
  ///
  /// The two platforms have separate floors because they ship separately: an iOS review
  /// that takes a week must not force an Android build off the store, and one shared
  /// number would make every release the slower platform's release.
  ///
  /// Anything that is not a non-empty string is read as **no minimum**, and the app runs.
  /// Refusing over a formatting mistake in our own version string would be a total outage
  /// for every user at once, caused by us.
  static String? minimumVersionFor(Map<String, Object?> body, {bool? isIos}) {
    final bool ios = isIos ?? Platform.isIOS;
    final Object? value =
        body[ios ? 'minimumIosVersion' : 'minimumAndroidVersion'];
    if (value is! String) return null;
    final String trimmed = value.trim();
    return trimmed.isEmpty ? null : trimmed;
  }

  Future<bool?> _isModuleEnabled(FeatureFlag flag) async {
    try {
      final Response<Object?> response = await _dio.get<Object?>(
        moduleEndpoint(flag),
      );
      final Object? body = response.data;
      if (body is! Map<String, Object?>) return null;
      final Object? enabled = body['enabled'];
      return enabled is bool ? enabled : null;
    } on Object {
      return null;
    }
  }
}

class _ConfigUnavailable implements Exception {
  const _ConfigUnavailable();
}

/// Used in tests and wherever a real fetch must not happen.
///
/// Throws, so the caller exercises its last-known-good path rather than silently reading a
/// permissive answer as though the server had given one.
class UnavailableRemoteConfigClient implements RemoteConfigClient {
  const UnavailableRemoteConfigClient();

  @override
  Future<OperationalState> fetch() async => throw const _ConfigUnavailable();
}

/// The last state the server actually gave us (NFR-REL-05).
///
/// *"Given a flag/config fetch failure, when it occurs, then the app falls back safely to
/// last-known-good."* This is that store. In plain storage, not the vault: it holds no
/// personal data — a maintenance flag and three booleans say nothing about who is holding
/// the phone — and SEC-05's encrypted store is for material that identifies someone.
class OperationalStateCache {
  const OperationalStateCache(this._storage);

  final SecureKeyValueStore _storage;

  static const String key = 'ops_last_known_good';

  Future<void> save(OperationalState state) =>
      _storage.write(key, jsonEncode(state.toJson()));

  /// The cached state, or **null** when there is none.
  ///
  /// Null rather than a permissive default, so the caller can tell "the platform said
  /// everything is fine" from "nobody has ever told us anything". Only the second is a
  /// reason to assume.
  Future<OperationalState?> read() async {
    final String? raw = await _storage.read(key);
    if (raw == null || raw.isEmpty) return null;
    try {
      final Object? decoded = jsonDecode(raw);
      if (decoded is! Map<String, Object?>) return null;
      return OperationalState.fromJson(decoded);
    } on FormatException {
      return null;
    }
  }

  Future<void> clear() => _storage.delete(key);
}
