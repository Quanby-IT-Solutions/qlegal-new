import 'dart:io';

import 'package:cookie_jar/cookie_jar.dart';
import 'package:dio/dio.dart';
import 'package:dio_cookie_manager/dio_cookie_manager.dart';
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
/// - Attaches an in-memory cookie jar for the life of the process.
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
}) async {
  // **The `Origin` header is required, and the API's own origin is the right value**
  // (`WN-108`).
  //
  // Better Auth enforces its CSRF check on any request that carries a **cookie**, and this
  // client attaches a cookie jar. Verified against the running server: sign-in with a
  // cookie and no `Origin` answers `403 MISSING_OR_NULL_ORIGIN`; with this header it
  // answers `200`. The same holds for sign-up and password reset.
  //
  // `WN-102` removed this header, reasoning that a native client has no page origin and
  // that the API's address was not in `BETTER_AUTH_TRUSTED_ORIGINS`. The first half is true
  // of browsers and irrelevant here; the second was a misreading — Better Auth accepts a
  // request's **own** origin, which is why `:3080` works while the configured list names
  // only the web app. The `INVALID_ORIGIN` in the report that prompted the removal came
  // from a `redirectTo` built as an absolute URL, which `WN-101` had already fixed.
  final backendOrigin = Uri.parse(ApiConstants.baseUrl).origin;

  final dio = Dio(
    BaseOptions(
      baseUrl: ApiConstants.baseUrl,
      connectTimeout: const Duration(seconds: 10),
      receiveTimeout: const Duration(seconds: 10),
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Origin': backendOrigin,
      },
    ),
  );

  // AUTH-1 / R-17. This was a `PersistCookieJar` writing to
  // `<app documents>/.cookies/` — plaintext files in a directory iOS includes in device
  // and iCloud backups by default. Session material there breaches SEC-02 (Keychain and
  // Keystore **only**), SEC-03 and SEC-04.
  //
  // The jar is now in memory. Persistence across launches was never actually its job:
  // the interceptor below already reads the cookie back from Keychain/Keystore on every
  // request and writes each `set-cookie` there, so the file store was a second copy of
  // the same value in the one place it must not be.
  dio.interceptors.add(CookieManager(CookieJar()));

  // Inject persisted cookie header when available
  dio.interceptors.add(
    InterceptorsWrapper(
      onRequest: (options, handler) async {
        final cookie = await storage.getCookie();
        if (cookie != null && cookie.isNotEmpty) {
          options.headers['cookie'] = cookie;
        }
        handler.next(options);
      },
      onResponse: (response, handler) async {
        // Persist set-cookie header from the backend for subsequent requests
        final setCookie = response.headers['set-cookie'];
        if (setCookie != null && setCookie.isNotEmpty) {
          await storage.setCookie(setCookie.join('; '));
        }
        handler.next(response);
      },
    ),
  );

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
