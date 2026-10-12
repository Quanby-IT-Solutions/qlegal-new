import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/auth_client.dart';
import 'package:mobile/core/auth/local_data_owner.dart';
import 'package:mobile/core/auth/session.dart';
import 'package:mobile/core/auth/session_controller.dart';
import 'package:mobile/core/auth/session_expiry.dart';
import 'package:mobile/core/auth/sign_out_purge.dart';
import 'package:mobile/core/auth/token_store.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';

import '../shell/in_memory_secure_store.dart';

class _Client implements AuthClient {
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _AlwaysOnline implements ConnectivityProbe {
  const _AlwaysOnline();
  @override
  Future<bool> isReachable() async => true;
  @override
  Future<Reachability> probe() async => Reachability.reachable;
}

/// Answers with one status, and counts what it was asked.
class _Server implements HttpClientAdapter {
  _Server(this.status);
  final int status;
  int calls = 0;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    calls++;
    // The body the running backend actually sends on a revoked bearer token.
    return ResponseBody.fromString(
      '{"success":false,"error":{"code":"UnauthorizedException",'
      '"message":"Authentication required"}}',
      status,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

/// The body the backend sends when the credential was accepted and *its* platform
/// context was not: an oRPC envelope carrying the route's own reason in `data.code`.
class _PlatformContextMissing implements HttpClientAdapter {
  int calls = 0;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    calls++;
    return ResponseBody.fromString(
      '{"code":"UNAUTHORIZED","message":"Authentication required for this '
      'platform","data":{"code":"PLATFORM_CONTEXT_MISSING"}}',
      401,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

/// Refuses `PUT /profile/me` the way staging does — with the message the server raises
/// *after* accepting the credential — and answers every other request normally.
class _RefusesOneRoute implements HttpClientAdapter {
  final List<String> seen = <String>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    seen.add('${options.method} ${options.path}');
    final bool refuse = options.method == 'PUT';
    return ResponseBody.fromString(
      refuse
          ? '{"code":"UNAUTHORIZED","message":"Authentication required for this '
                'platform"}'
          : '{"id":"user-1","name":"Maria","email":"maria@example.ph"}',
      refuse ? 401 : 200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
      },
    );
  }
}

Session _live() => Session(
  accessToken: 'a',
  refreshToken: 'a',
  expiresAt: DateTime.now().add(const Duration(hours: 4)),
  accountReference: 'acct_1',
);

/// `WN-124` — the server's word on the session was not heard.
///
/// Every authenticated route answers `401` once a session is revoked; nothing in the app
/// reacted to any of them, and the router decides on the locally stored session. Verified
/// against the running backend: sign out, then present the same token to `/profile/me`,
/// `/appointments` and `/onboarding/progress` — three 401s, and the app stayed "signed in".
void main() {
  late InMemorySecureStore vault;
  late TokenStore tokens;
  late SessionController session;

  setUp(() {
    vault = InMemorySecureStore();
    tokens = TokenStore(vault);
    session = SessionController(
      store: tokens,
      client: _Client(),
      purge: SignOutPurge(tokens: tokens, drafts: DraftStore(vault)),
      owner: LocalDataOwner(vault),
    );
  });

  /// The real shell, then the interceptor — the order `main.dart` builds.
  Dio clientFor(_Server server) {
    final Dio dio = Dio()..httpClientAdapter = server;
    dio.interceptors.add(
      ShellInterceptor(
        policy: const NetworkPolicy(),
        connectivity: ConnectivityMonitor(probe: const _AlwaysOnline()),
        client: dio,
        sleep: (Duration _) async {},
      ),
    );
    dio.interceptors.add(SessionExpiryInterceptor(onExpired: session.expire));
    return dio;
  }

  Future<void> call(Dio dio, String path) async {
    try {
      await dio.get<Object?>(path);
    } on Object {
      // The request still fails; this is about what happens to the session.
    }
  }

  group('AUTH1-T25 — a session the server has ended is ended here too', () {
    test('a 401 from an ordinary route expires the session', () async {
      await session.adopt(_live());
      expect(session.isAuthenticated, isTrue);

      await call(
        clientFor(_Server(401)),
        'https://api.example.ph/v1/profile/me',
      );
      await Future<void>.delayed(Duration.zero);

      expect(session.status, SessionStatus.expired);
      expect(session.isAuthenticated, isFalse);
    });

    test('but a platform-context 401 leaves the session alone (SET-2)', () async {
      // Reported from staging: saving the profile answered
      // `401 Authentication required for this platform`, and the app signed the user out
      // mid-edit. That 401 is raised *after* Better Auth accepted the credential — the
      // handler reads `session.user.id` to reach it — so the session is demonstrably
      // alive, and ending it costs the user their place and their typing for a
      // server-side context miss.
      await session.adopt(_live());

      final Dio dio = Dio()..httpClientAdapter = _PlatformContextMissing();
      dio.interceptors.add(
        ShellInterceptor(
          policy: const NetworkPolicy(),
          connectivity: ConnectivityMonitor(probe: const _AlwaysOnline()),
          client: dio,
          sleep: (Duration _) async {},
        ),
      );
      dio.interceptors.add(SessionExpiryInterceptor(onExpired: session.expire));

      try {
        await dio.put<Object?>(
          'https://api.example.ph/v1/profile/me',
          data: <String, Object?>{'phone': '+639171234567'},
        );
      } on Object {
        // The save still fails, and the screen still says so. This is about the session.
      }
      await Future<void>.delayed(Duration.zero);

      expect(session.status, isNot(SessionStatus.expired));
      expect(session.isAuthenticated, isTrue);
      expect(await tokens.read(), isNotNull);
    });

    test('a 401 the session survives does not end it (SET-2)', () async {
      // Reported from staging three runs running: saving the profile answered
      // `401 Authentication required for this platform` — raised after Better Auth had
      // already accepted the credential — and the app signed the user out mid-edit. The
      // session is alive, which the server itself will say when asked.
      await session.adopt(_live());

      final _RefusesOneRoute server = _RefusesOneRoute();
      final Dio dio = Dio()..httpClientAdapter = server;
      dio.interceptors.add(
        ShellInterceptor(
          policy: const NetworkPolicy(),
          connectivity: ConnectivityMonitor(probe: const _AlwaysOnline()),
          client: dio,
          sleep: (Duration _) async {},
        ),
      );
      dio.interceptors.add(
        SessionExpiryInterceptor(
          onExpired: session.expire,
          confirmSessionIsOver: () async {
            try {
              await dio.get<Object?>(
                'https://api.example.ph/v1/profile/me',
                options: Options(
                  extra: <String, Object?>{
                    SessionExpiryInterceptor.probeFlag: true,
                  },
                ),
              );
              return false;
            } on DioException catch (error) {
              return failureOf(error)?.kind == FailureKind.unauthorized;
            }
          },
        ),
      );

      try {
        await dio.put<Object?>(
          'https://api.example.ph/v1/profile/me',
          data: <String, Object?>{'phone': '+639171234567'},
        );
      } on Object {
        // The save still fails, and the form still says so. This is about the session.
      }
      // The confirmation is a real round-trip: give it one.
      await Future<void>.delayed(const Duration(milliseconds: 50));

      expect(session.status, isNot(SessionStatus.expired));
      expect(session.isAuthenticated, isTrue);
      expect(await tokens.read(), isNotNull);
      expect(
        server.seen,
        contains('GET https://api.example.ph/v1/profile/me'),
        reason: 'the server was asked before anything was thrown away',
      );
    });

    test('a 401 the session does not survive still ends it', () async {
      // The other half: when asking again answers 401 too, the session really is over
      // and `WN-124`'s behaviour is unchanged.
      await session.adopt(_live());

      final _Server server = _Server(401);
      final Dio dio = Dio()..httpClientAdapter = server;
      dio.interceptors.add(
        ShellInterceptor(
          policy: const NetworkPolicy(),
          connectivity: ConnectivityMonitor(probe: const _AlwaysOnline()),
          client: dio,
          sleep: (Duration _) async {},
        ),
      );
      dio.interceptors.add(
        SessionExpiryInterceptor(
          onExpired: session.expire,
          confirmSessionIsOver: () async {
            try {
              await dio.get<Object?>(
                'https://api.example.ph/v1/profile/me',
                options: Options(
                  extra: <String, Object?>{
                    SessionExpiryInterceptor.probeFlag: true,
                  },
                ),
              );
              return false;
            } on DioException catch (error) {
              return failureOf(error)?.kind == FailureKind.unauthorized;
            }
          },
        ),
      );

      await call(dio, 'https://api.example.ph/v1/appointments');
      await Future<void>.delayed(const Duration(milliseconds: 50));

      expect(session.status, SessionStatus.expired);
      expect(await tokens.read(), isNull);
    });

    test('the token is cleared, so the next launch cannot resurrect it', () async {
      // `restore()` reads the vault and believes what it finds. A dead credential left
      // there puts the user back inside the signed-in shell on every launch, failing
      // every request, with no way to notice.
      await session.adopt(_live());
      expect(await tokens.read(), isNotNull);

      await call(
        clientFor(_Server(401)),
        'https://api.example.ph/v1/appointments',
      );
      await Future<void>.delayed(Duration.zero);

      expect(await tokens.read(), isNull);
    });

    test(
      'where the user was survives, because they did not ask for this',
      () async {
        // The difference from signing out. FR-AU-04's second half: after signing in again,
        // back to the prior context — which only works if the expiry kept it.
        await session.adopt(_live());
        session.markLocation(const ReturnPath(route: AppRoutes.documents));

        await call(
          clientFor(_Server(401)),
          'https://api.example.ph/v1/appointments',
        );
        await Future<void>.delayed(Duration.zero);

        expect(session.returnPath?.route, AppRoutes.documents);
      },
    );

    test('five parallel 401s end the session once', () async {
      await session.adopt(_live());
      int notifications = 0;
      session.addListener(() => notifications++);

      final Dio dio = clientFor(_Server(401));
      await Future.wait<void>(<Future<void>>[
        for (int i = 0; i < 5; i++)
          call(dio, 'https://api.example.ph/v1/appointments'),
      ]);
      await Future<void>.delayed(Duration.zero);

      expect(session.status, SessionStatus.expired);
      expect(
        notifications,
        1,
        reason: 'a screen firing five requests must not raise five expiries',
      );
    });
  });

  group('AUTH1-T26 — a wrong password is not an expiry', () {
    test('a 401 from sign-in leaves the session alone', () async {
      // The trap this guards: a signed-in user re-authenticating, mistyping once, and
      // being signed out by their own typo.
      await session.adopt(_live());

      await call(
        clientFor(_Server(401)),
        'https://api.example.ph/v1/auth/sign-in/email',
      );
      await Future<void>.delayed(Duration.zero);

      expect(session.status, SessionStatus.active);
      expect(await tokens.read(), isNotNull);
    });

    test(
      'every Better Auth route is a credential route, not a session one',
      () {
        for (final String path in <String>[
          '/api/v1/auth/sign-in/email',
          '/api/v1/auth/sign-up/email',
          '/api/v1/auth/sign-in/email-otp',
          '/api/v1/auth/sign-out',
          '/api/v1/auth/get-session',
        ]) {
          expect(
            SessionExpiryInterceptor.endsTheSession(path),
            isFalse,
            reason: path,
          );
        }
        for (final String path in <String>[
          '/api/v1/profile/me',
          '/api/v1/appointments',
          '/api/v1/onboarding/progress',
          '/api/v1/files/uploads',
        ]) {
          expect(
            SessionExpiryInterceptor.endsTheSession(path),
            isTrue,
            reason: path,
          );
        }
      },
    );

    test('a 403 is not permitted, not signed out', () async {
      // `/quicksign` answers 403 "Only ENPs can use QuickSign" to every ordinary client,
      // on a session that is perfectly valid.
      await session.adopt(_live());

      await call(
        clientFor(_Server(403)),
        'https://api.example.ph/v1/quicksign',
      );
      await Future<void>.delayed(Duration.zero);

      expect(session.status, SessionStatus.active);
    });
  });
}
