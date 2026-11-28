import 'dart:io';

import 'package:dio/dio.dart';

import 'package:mobile/core/auth/session.dart';
import 'package:mobile/core/auth/token_store.dart';
import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/shell/connectivity.dart';
import 'package:dio/io.dart';
import 'package:mobile/core/security/certificate_pinning.dart';
import 'package:mobile/core/auth/mfa_challenge.dart';
import 'package:mobile/core/shell/network_policy.dart';
import 'package:mobile/services/storage/secure_storage_service.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'api_client.g.dart';

/// Creates a configured [Dio] client.
///
/// - Sets the base URL from [ApiConstants].
/// - Attaches an interceptor that reads the session cookie from
///   [SecureStorageService] — Keychain/Keystore-backed — and injects it as a header,
///   which is what actually carries the session across launches (SEC-02).
/// - Attaches FND-6's [ShellInterceptor], so nothing above this function ever sees a
///   protocol-level error (FR-GEN-05).
/// - Applies HRD-1's certificate pinning at the adapter, when pins are configured
///   (SEC-01). Unconfigured is the shipped state — see [PinnedCertificates].
Future<Dio> createDio(
  SecureStorageService storage, {
  required ConnectivityMonitor connectivity,
  NetworkPolicy policy = const NetworkPolicy(),
  PinnedCertificates? pinning,

  /// WIR-7 — notices an MFA challenge on any request. Optional so a client built for a
  /// narrow purpose (a test, a probe) need not carry the whole auth layer.
  MfaChallengeInterceptor? mfaChallenge,

  /// Reads the session so it can travel as a bearer token (`WN-109`).
  ///
  /// Required and injected: `api_client.dart` must not reach the vault itself, because
  /// SEC-02's audit is only meaningful while the doors to it stay few and declared.
  required TokenStore tokenStore,
}) async {
  // **Origin is not a default header.** Dio on Android/iOS (`dart:io` `HttpClient`) does
  // not send `Origin`, nor `Sec-Fetch-Site`/`Sec-Fetch-Mode`, unless we set them. The auth
  // plugin only emits `set-auth-token` when the request has `X-Qlegal-Client: mobile`,
  // **no** `Origin` and **no** `Sec-Fetch-*`: a browser sends `Origin` on CORS and
  // non-GET requests and `Sec-Fetch-*` on every request, which is how a spoofed
  // mobile header (even on a same-origin GET) is rejected. Never add either here.
  //
  // When a cookie *is* attached (`WN-301`, a backend that does not speak bearer),
  // Better Auth's CSRF check requires an Origin (`WN-108`: cookie and no Origin
  // answers `403 MISSING_OR_NULL_ORIGIN`). The interceptor below adds the API's
  // own origin only on those cookie requests. Bearer sign-in and session refresh
  // send no cookie and therefore no Origin, so they still receive `set-auth-token`.
  final backendOrigin = Uri.parse(ApiConstants.baseUrl).origin;

  // D-02 keeps session material in its own namespace; this reads it, and writes nothing.
  final TokenStore tokens = tokenStore;

  final dio = Dio(
    BaseOptions(
      baseUrl: ApiConstants.baseUrl,
      connectTimeout: const Duration(seconds: 10),
      receiveTimeout: const Duration(seconds: 10),
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-Qlegal-Platform-Id': ApiConstants.platformId,
        // PAL-111: tells the server this is the phone app. Sent on every request, read
        // by one: `POST /auth/sign-up/email`, where it makes the account start with its
        // email address unconfirmed (the user then enters a code, or defers it). Web
        // sends nothing, so web sign-up is unchanged. Combined with the absence of
        // `Origin`, this is also what makes sign-in return `set-auth-token`.
        'X-Qlegal-Client': 'mobile',
      },
    ),
  );

  // **The session, as a bearer token** (`WN-109`).
  //
  // BEN-1 registered Better Auth's `bearer()` plugin precisely so a native client need not
  // hold a browser cookie — and nothing was attaching the token. Only `HttpAuthClient`'s
  // three calls set an `Authorization` header explicitly; every other authenticated request
  // relied on the cookie below, which is why the backend logged
  // `EmailVerifiedGuard: Session context missing` for ordinary routes.
  //
  // Set only when the caller has not set one. `HttpAuthClient` passes a *refresh* token to
  // refresh and revoke, and the access token must not overwrite it.
  dio.interceptors.add(
    InterceptorsWrapper(
      onRequest: (RequestOptions options, RequestInterceptorHandler handler) async {
        final bool needsBearer = !options.headers.containsKey('Authorization');
        final bool needsCookie = !options.headers.containsKey('Cookie');
        if (needsBearer || needsCookie) {
          final Session? session = await tokens.read();
          // **The cookie, for a backend that speaks nothing else** (`WN-301`).
          //
          // Empty against a BEN-1 deployment, so that path is byte-for-byte what it
          // was. Against the deployed staging backend it is the only credential the
          // server accepts, and attaching it here — rather than in each caller — is
          // what makes `refresh` and `revoke` work without widening `AuthClient`.
          // A header the caller set wins: refresh and revoke pass a refresh token.
          session?.authHeaders.forEach(
            (String name, String value) =>
                options.headers.putIfAbsent(name, () => value),
          );
        }
        // CSRF for a cookie credential only (`WN-108`). Must not run on the
        // bearer path: an Origin would make the server strip `set-auth-token`.
        final bool hasCookie =
            options.headers.containsKey('Cookie') ||
            options.headers.containsKey('cookie');
        if (hasCookie) {
          options.headers.putIfAbsent('Origin', () => backendOrigin);
        }
        handler.next(options);
      },
    ),
  );

  // **Still no cookie jar** — the cookie above is a stored credential, not a jar
  // (`WN-301`).
  //
  // `WN-102` removed a `CookieJar` and its `set-cookie` round-trip because Better Auth's
  // CSRF check fires on any request carrying a cookie and then rejected the origin a
  // native app offered. The first half holds; the second no longer does. Re-verified
  // against stg-qlegal on 2026-10-22:
  //
  //     cookie, no Origin                 ->  403 MISSING_OR_NULL_ORIGIN
  //     cookie + Origin (the API's own)   ->  200
  //
  // The interceptor adds Origin only when a cookie is present, which is what
  // keeps the WN-301 cookie fallback viable without breaking bearer issuance.
  //
  // What stays retired is the **jar**: nothing is persisted to disk, nothing is replayed
  // automatically, and the one cookie the app holds lives in the Keychain/Keystore record
  // `TokenStore` owns and is cleared by the same purge (SEC-02, SEC-04). So the cookie
  // `WN-106` found surviving sign-out still cannot survive one.

  // HRD-1 / SEC-01 — pinning, applied at the adapter rather than as an interceptor.
  //
  // An interceptor runs after the handshake has already completed, by which point a
  // man-in-the-middle has the request. The certificate callback is the only place the
  // decision happens before anything is sent.
  final PinnedCertificates pinned = pinning ?? PinnedCertificates.none();
  if (!pinned.isValid) {
    // Refuses to start rather than running unpinned. A build configured with a single pin
    // is one key rotation away from an outage only a store release can end, and silently
    // downgrading to no pinning would hide exactly that.
    throw StateError(
      'SEC-01: a pin set needs a backup pin — see docs/security/hrd-1-tls-pinning.md',
    );
  }
  if (pinned.isEnforcing) {
    final IOHttpClientAdapter adapter = IOHttpClientAdapter();
    adapter.createHttpClient = () => HttpClient()
      ..badCertificateCallback = (X509Certificate cert, String host, int port) {
        // Reached only when the platform has already **rejected** the chain. Returning
        // false keeps that rejection: pinning adds a constraint, it never removes one.
        return false;
      };
    adapter.validateCertificate =
        (X509Certificate? cert, String host, int port) =>
            cert != null && pinned.accepts(cert, host);
    dio.httpClientAdapter = adapter;
  }

  // FND-6 last, so it sees the final outcome of every other interceptor. Everything it
  // rejects is a typed QFailure: above this line the app deals in statuses and provider
  // bodies, below it nothing does, which is what makes FR-GEN-05 a property of the
  // architecture rather than of each screen's catch block.
  dio.interceptors.add(
    ShellInterceptor(policy: policy, connectivity: connectivity, client: dio),
  );

  // WIR-7, **after** the shell so it reads a mapped failure rather than a raw status.
  // `EmailVerifiedGuard` is global, so an MFA challenge can arrive on any request — during
  // an upload, a payment, a session join — and the app has to remember where the user was.
  // This only observes; the mapping stays FND-6's (FR-GEN-05).
  final MfaChallengeInterceptor? mfa = mfaChallenge;
  if (mfa != null) dio.interceptors.add(mfa);

  return dio;
}

/// Provider for [Dio].
///
/// Overridden in main.dart with an eagerly created instance so the client
/// is available synchronously via `ref.read`.
@Riverpod(keepAlive: true)
Dio dio(Ref ref) {
  throw UnimplementedError('dioProvider must be overridden in ProviderScope');
}
