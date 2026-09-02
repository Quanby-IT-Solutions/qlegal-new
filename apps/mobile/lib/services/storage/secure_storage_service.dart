import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'secure_storage_service.g.dart';

/// The one configured keychain every store in the app shares (`WN-196`).
///
/// **Eight files each constructed their own `FlutterSecureStorage()`**, so the keychain
/// policy was written eight times and could be changed in one. It had to be changed in all
/// eight, which is how this was found: setting the option in one place fixed nothing,
/// because the seven callers that actually run at startup were still using the default.
///
/// **`usesDataProtectionKeychain: false` on macOS.** That keychain requires an entitlement
/// macOS will not grant without a signing identity, and this project has no Apple Team ID
/// yet. Every read failed with `errSecMissingEntitlement` (-34018), and because the router
/// reads the session token inside a redirect, the app died before painting a screen. The
/// file-based keychain needs no entitlement.
///
/// **iOS and Android are untouched.** `mOptions` applies to macOS alone; the shipped
/// platforms keep the stronger keychain.
const FlutterSecureStorage qSecureStorage = FlutterSecureStorage(
  mOptions: MacOsOptions(usesDataProtectionKeychain: false),
);

/// Wrapper around [FlutterSecureStorage] for secure key-value storage.
///
/// Used for storing authentication tokens, sensitive user data, and session
/// cookies that must not be accessible to other apps.
class SecureStorageService {
  SecureStorageService([FlutterSecureStorage? storage])
    : _storage = storage ?? qSecureStorage;

  final FlutterSecureStorage _storage;

  // ── Keys ──────────────────────────────────────────────────────────────────

  static const _sessionTokenKey = 'session_token';
  static const _cookieKey = 'auth_cookie';

  // ── Token operations ──────────────────────────────────────────────────────

  Future<String?> getSessionToken() => _storage.read(key: _sessionTokenKey);

  Future<void> setSessionToken(String token) =>
      _storage.write(key: _sessionTokenKey, value: token);

  Future<void> deleteSessionToken() => _storage.delete(key: _sessionTokenKey);

  // ── Cookie operations ─────────────────────────────────────────────────────

  Future<String?> getCookie() => _storage.read(key: _cookieKey);

  Future<void> setCookie(String cookie) =>
      _storage.write(key: _cookieKey, value: cookie);

  Future<void> deleteCookie() => _storage.delete(key: _cookieKey);

  // ── Bulk operations ───────────────────────────────────────────────────────

  Future<void> clearAll() => _storage.deleteAll();
}

/// Provider for [SecureStorageService].
///
/// Overridden in main.dart with an eagerly created instance so the service
/// is available synchronously via `ref.read`.
@Riverpod(keepAlive: true)
SecureStorageService secureStorage(Ref ref) {
  return SecureStorageService();
}
