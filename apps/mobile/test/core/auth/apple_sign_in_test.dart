import 'dart:convert';
import 'dart:io';
import 'dart:math';
import 'dart:typed_data';

import 'package:crypto/crypto.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:xml/xml.dart';

import 'package:mobile/core/auth/apple_identity.dart';
import 'package:mobile/core/auth/apple_sign_in.dart';
import 'package:mobile/core/auth/auth_client.dart';
import 'package:mobile/core/auth/http_auth_client.dart';
import 'package:mobile/core/auth/session.dart';
import 'package:mobile/core/auth/session_controller.dart';
import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/shell/shell.dart';

class _Adapter implements HttpClientAdapter {
  final List<RequestOptions> sent = <RequestOptions>[];

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    sent.add(options);
    return ResponseBody.fromString(
      '{"session":{"expiresAt":"2099-01-01T00:00:00.000Z"},'
      '"user":{"id":"usr_1"}}',
      200,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
        HttpAuthClient.tokenHeader: <String>['issued'],
      },
    );
  }
}

class _AlwaysOnline implements ConnectivityProbe {
  const _AlwaysOnline();
  @override
  Future<bool> isReachable() async => true;
  @override
  Future<Reachability> probe() async => Reachability.reachable;
}

Dio _shellLike(HttpClientAdapter adapter) {
  final Dio dio = Dio()..httpClientAdapter = adapter;
  dio.interceptors.add(
    ShellInterceptor(
      policy: const NetworkPolicy(),
      connectivity: ConnectivityMonitor(probe: const _AlwaysOnline()),
      client: dio,
      sleep: (Duration _) async {},
    ),
  );
  return dio;
}

class _Identity implements AppleIdentityProvider {
  _Identity(this.result);
  final AppleIdentity result;
  @override
  Future<AppleIdentity> identify() async => result;
}

class _Session extends Fake implements SessionController {
  final List<Session> adopted = <Session>[];
  @override
  Future<void> adopt(Session session) async => adopted.add(session);
}

class _Exchange extends Fake implements AuthClient, AppleTokenExchange {
  _Exchange({this.fail = false, this.codeFails = false});
  final bool fail;
  final bool codeFails;
  final List<String> codesSent = <String>[];
  String? idToken;
  String? nonce;

  @override
  Future<Session> exchangeAppleIdToken(
    String idToken, {
    required String nonce,
  }) async {
    this.idToken = idToken;
    this.nonce = nonce;
    if (fail) throw StateError('server said no');
    return Session(
      accessToken: 'a',
      refreshToken: 'a',
      expiresAt: DateTime.utc(2099),
      accountReference: 'usr_1',
    );
  }

  @override
  Future<void> sendAppleAuthorizationCode(
    Session session,
    String authorizationCode,
  ) async {
    codesSent.add(authorizationCode);
    if (codeFails) throw StateError('network down');
  }
}

/// A client with no Apple exchange at all — what every older fake is.
class _PlainClient extends Fake implements AuthClient {}

void main() {
  group('Apple button visibility rule (Guideline 4.8)', () {
    test('offered on iOS exactly when Google is offered', () {
      bool offered({required bool ios, required bool google}) =>
          AppConfig.isAppleSignInOfferedFor(
            isIos: ios,
            googleSignInOffered: google,
          );
      expect(offered(ios: true, google: true), isTrue);
      expect(offered(ios: true, google: false), isFalse);
      expect(offered(ios: false, google: true), isFalse);
      expect(offered(ios: false, google: false), isFalse);
    });

    test('a test host is not iOS, so nothing here draws the control', () {
      expect(AppConfig.isAppleSignInOffered, isFalse);
    });
  });

  group('the nonce', () {
    test('Apple gets the SHA-256 of what the server gets', () {
      final ({String raw, String hashed}) nonce = newAppleNonce(Random(7));
      expect(nonce.hashed, sha256.convert(utf8.encode(nonce.raw)).toString());
      expect(nonce.raw, isNot(contains('=')));
      expect(nonce.raw.length, greaterThanOrEqualTo(32));
    });

    test('is fresh per attempt', () {
      expect(newAppleNonce().raw, isNot(newAppleNonce().raw));
    });
  });

  group('the exchange request shape', () {
    test('posts provider apple with a nested token and the raw nonce', () async {
      final _Adapter adapter = _Adapter();
      await HttpAuthClient(
        _shellLike(adapter),
      ).exchangeAppleIdToken('apple.jwt.token', nonce: 'raw-nonce');

      final RequestOptions sent = adapter.sent.first;
      expect(sent.method, 'POST');
      expect(sent.path, endsWith('/auth/sign-in/social'));
      expect(sent.data, containsPair('provider', 'apple'));
      // Nested: a bare string would ask Better Auth to start the browser redirect flow.
      expect(
        sent.data,
        containsPair('idToken', <String, String>{
          'token': 'apple.jwt.token',
          'nonce': 'raw-nonce',
        }),
      );
      expect(adapter.sent.last.path, endsWith('/auth/get-session'));
    });

    test('the refusing client refuses', () async {
      await expectLater(
        const UnavailableAuthClient().exchangeAppleIdToken('t', nonce: 'n'),
        throwsA(anything),
      );
    });
  });

  group('AppleSignIn', () {
    AppleSignIn flow(AppleIdentity id, AuthClient client, _Session session) =>
        AppleSignIn(
          identity: _Identity(id),
          authClient: client,
          session: session,
        );

    test(
      'exchanges the token with the raw nonce and adopts the session',
      () async {
        final _Exchange client = _Exchange();
        final _Session session = _Session();
        final AppleSignInOutcome outcome = await flow(
          const AppleIdentityToken('jwt', rawNonce: 'raw'),
          client,
          session,
        ).run();

        expect(outcome, isA<AppleSignedIn>());
        expect(client.idToken, 'jwt');
        expect(client.nonce, 'raw');
        expect(session.adopted, hasLength(1));
      },
    );

    test('a cancelled sheet is silent and adopts nothing', () async {
      final _Session session = _Session();
      final AppleSignInOutcome outcome = await flow(
        const AppleIdentityCancelled(),
        _Exchange(),
        session,
      ).run();
      expect(outcome, isA<AppleSignInCancelled>());
      expect(session.adopted, isEmpty);
    });

    test('Apple unavailable, a server rejection and a client with no Apple '
        'exchange all fail the same fixed way', () async {
      final _Session session = _Session();
      expect(
        await flow(
          const AppleIdentityUnavailable(),
          _Exchange(),
          session,
        ).run(),
        isA<AppleSignInFailed>(),
      );
      expect(
        await flow(
          const AppleIdentityToken('jwt', rawNonce: 'raw'),
          _Exchange(fail: true),
          session,
        ).run(),
        isA<AppleSignInFailed>(),
      );
      expect(
        await flow(
          const AppleIdentityToken('jwt', rawNonce: 'raw'),
          _PlainClient(),
          session,
        ).run(),
        isA<AppleSignInFailed>(),
      );
      expect(session.adopted, isEmpty);
    });
  });

  group('the authorization code (account deletion)', () {
    AppleSignIn flow(AuthClient client, _Session session, {String? code}) =>
        AppleSignIn(
          identity: _Identity(
            AppleIdentityToken('jwt', rawNonce: 'raw', authorizationCode: code),
          ),
          authClient: client,
          session: session,
        );

    test('is sent exactly once, after the session is adopted', () async {
      final _Exchange client = _Exchange();
      final _Session session = _Session();
      final AppleSignInOutcome outcome = await flow(
        client,
        session,
        code: 'one-time-code',
      ).run();
      await Future<void>.delayed(Duration.zero);

      expect(outcome, isA<AppleSignedIn>());
      expect(session.adopted, hasLength(1));
      expect(client.codesSent, <String>['one-time-code']);
    });

    test('a failed send does not fail or undo the sign-in', () async {
      final _Exchange client = _Exchange(codeFails: true);
      final _Session session = _Session();
      final AppleSignInOutcome outcome = await flow(
        client,
        session,
        code: 'one-time-code',
      ).run();
      await Future<void>.delayed(Duration.zero);

      expect(outcome, isA<AppleSignedIn>());
      expect(session.adopted, hasLength(1));
      expect(client.codesSent, hasLength(1), reason: 'one attempt, no retry');
    });

    test('nothing is sent when Apple supplied no code', () async {
      final _Exchange client = _Exchange();
      await flow(client, _Session()).run();
      await Future<void>.delayed(Duration.zero);
      expect(client.codesSent, isEmpty);
    });

    test('the request is authenticated and carries only the code', () async {
      final _Adapter adapter = _Adapter();
      final Session session = Session(
        accessToken: 'bearer-token',
        refreshToken: 'bearer-token',
        expiresAt: DateTime.utc(2099),
        accountReference: 'usr_1',
      );
      await HttpAuthClient(
        _shellLike(adapter),
      ).sendAppleAuthorizationCode(session, 'one-time-code');

      final RequestOptions sent = adapter.sent.single;
      expect(sent.method, 'POST');
      expect(sent.path, endsWith('/auth-apple/authorization'));
      expect(sent.headers['Authorization'], 'Bearer bearer-token');
      expect(sent.data, <String, Object?>{
        'authorizationCode': 'one-time-code',
      });
    });
  });

  group('Runner entitlements and privacy manifest', () {
    test('the Sign in with Apple entitlement is present', () {
      final String entitlements = File(
        'ios/Runner/Runner.entitlements',
      ).readAsStringSync();
      expect(entitlements, contains('com.apple.developer.applesignin'));
    });

    test('PrivacyInfo.xcprivacy exists, parses and declares UserDefaults', () {
      final File file = File('ios/Runner/PrivacyInfo.xcprivacy');
      expect(file.existsSync(), isTrue);

      final XmlDocument doc = XmlDocument.parse(file.readAsStringSync());
      final List<String> keys = doc
          .findAllElements('key')
          .map((XmlElement key) => key.innerText)
          .toList();
      expect(keys, contains('NSPrivacyTracking'));
      expect(keys, contains('NSPrivacyAccessedAPITypes'));
      expect(keys, contains('NSPrivacyCollectedDataTypes'));
      expect(
        doc.findAllElements('string').map((XmlElement s) => s.innerText),
        contains('NSPrivacyAccessedAPICategoryUserDefaults'),
      );
      // The app does not track.
      final XmlElement tracking = doc
          .findAllElements('key')
          .firstWhere((XmlElement k) => k.innerText == 'NSPrivacyTracking');
      expect(tracking.nextElementSibling?.name.local, 'false');
    });
  });
}
