import 'package:dio/dio.dart';
import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/features/auth/data/models/session_model.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/secure_storage_service.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'auth_repository.g.dart';

/// Repository that communicates with the Better Auth backend endpoints.
///
/// Better Auth uses cookie-based sessions. The Dio cookie interceptor
/// (in api_client.dart) automatically persists `set-cookie` headers.
/// We also store the session token in secure storage as a fallback.
class AuthRepository {
  AuthRepository(this._dio, this._storage);

  final Dio _dio;
  final SecureStorageService _storage;

  /// Safely extracts a JSON map from a Dio response.
  /// Returns null if the data cannot be parsed as `Map<String, dynamic>`.
  Map<String, dynamic>? _parseJsonBody(Response<dynamic> response) {
    final data = response.data;
    if (data is Map<String, dynamic>) return data;
    if (data is String && data.isNotEmpty) {
      // Dio didn't auto-decode — shouldn't happen with default settings
      // but guard against it.
      // HRD-1 / SEC-03: the body is logged through the redactor. It was logged raw, and
      // an auth response body carries the user's email and the session material — the two
      // things SEC-03 names first.
      QDiagnostics.log(
        'Auth response was a String, not decoded JSON: $data',
        name: 'AuthRepository',
      );
    }
    return null;
  }

  /// Signs in with email and password.
  ///
  /// Better Auth `/sign-in/email` returns:
  /// ```json
  /// { "session": { "id": "...", "token": "...", ... }, "user": { ... } }
  /// ```
  Future<SessionModel?> signIn({
    required String email,
    required String password,
  }) async {
    final response = await _dio.post(
      ApiConstants.signIn,
      data: {'email': email, 'password': password},
    );

    // HRD-1 / SEC-03. The response body was logged in full — for signIn that is the
    // user's email and their session token, in a log readable by tooling they did not
    // install.
    QDiagnostics.log(
      'signIn status=${response.statusCode} type=${response.data.runtimeType}',
      name: 'AuthRepository',
    );

    final body = _parseJsonBody(response);
    if (response.statusCode == 200 && body != null) {
      final session = SessionModel.fromAuthResponse(body);
      await _storage.setSessionToken(session.session.token);
      return session;
    }
    return null;
  }

  /// Signs up with email, password, and name.
  ///
  /// Better Auth `/sign-up/email` returns the same shape as sign-in.
  Future<SessionModel?> signUp({
    required String email,
    required String password,
    required String name,
  }) async {
    final response = await _dio.post(
      ApiConstants.signUp,
      data: {'email': email, 'password': password, 'name': name},
    );

    // HRD-1 / SEC-03. The response body was logged in full — for signUp that is the
    // user's email and their session token, in a log readable by tooling they did not
    // install.
    QDiagnostics.log(
      'signUp status=${response.statusCode} type=${response.data.runtimeType}',
      name: 'AuthRepository',
    );

    final body = _parseJsonBody(response);
    if (response.statusCode == 200 && body != null) {
      final session = SessionModel.fromAuthResponse(body);
      await _storage.setSessionToken(session.session.token);
      return session;
    }
    return null;
  }

  /// Signs out and clears stored credentials.
  ///
  /// **The server's half is best-effort.** This runs as one step of the sign-out purge, after
  /// the real session has already been revoked, and what the purge is for is what this
  /// device still holds: the two deletions below. merged-notarioph answers sign-out with a
  /// 502 even when it has revoked the session (proved 2026-10-14), and letting that escape
  /// told every user "some information couldn't be removed from this device" about a device
  /// that had been cleared.
  Future<void> signOut() async {
    try {
      await _dio.post<Object?>(ApiConstants.signOut);
    } on DioException {
      // Nothing local depends on the answer; the deletions below run either way.
    } finally {
      await _storage.deleteSessionToken();
      await _storage.deleteCookie();
    }
  }

  /// Fetches the current session from the backend.
  ///
  /// Better Auth `/get-session` returns the same shape as sign-in
  /// if the session cookie is valid.
  Future<SessionModel?> getSession() async {
    try {
      final response = await _dio.get(ApiConstants.getSession);

      // HRD-1 / SEC-03. The response body was logged in full — for getSession that is the
      // signed-in user's email and their session token in the device log.
      QDiagnostics.log(
        'getSession status=${response.statusCode} type=${response.data.runtimeType}',
        name: 'AuthRepository',
      );

      final body = _parseJsonBody(response);
      if (response.statusCode == 200 && body != null) {
        return SessionModel.fromAuthResponse(body);
      }
      return null;
    } on Object {
      // FND-6: any failure here means "no usable session", and this runs before a screen
      // exists to show anything on. Catching `Object` rather than `DioException` also
      // closes the gap the narrower catch left — a parse failure escaped it and became a
      // crash on launch.
      return null;
    }
  }
}

@Riverpod(keepAlive: true)
AuthRepository authRepository(Ref ref) {
  final dio = ref.watch(dioProvider);
  final storage = ref.watch(secureStorageProvider);
  return AuthRepository(dio, storage);
}
