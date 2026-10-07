import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/google_identity.dart';
import 'package:mobile/core/auth/http_auth_client.dart';
import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/constants/api_constants.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/auth/presentation/screens/login_screen.dart';

class _Adapter implements HttpClientAdapter {
  _Adapter({
    this.body = '{}',
    this.responseHeaders = const <String, List<String>>{},
  });
  final String body;

  /// Always 200: every case here is a *successful* HTTP call whose body or headers are
  /// wrong, which is the failure mode a social sign-in actually has.
  static const int status = 200;
  final Map<String, List<String>> responseHeaders;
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
      body,
      status,
      headers: <String, List<String>>{
        Headers.contentTypeHeader: <String>[Headers.jsonContentType],
        ...responseHeaders,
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

Dio shellLike(HttpClientAdapter a) {
  final Dio dio = Dio()..httpClientAdapter = a;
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

/// WIR-26 — native Google sign-in (`WN-090`).
void main() {
  group('WIR26-T01 — the exchange speaks the native dialect', () {
    test('the id token is nested, not sent as a bare string', () async {
      final _Adapter a = _Adapter(
        // **The shape `get-session` returns, which is not what `/sign-in/social` returns**
        // (`WN-168`). The social route answers `{redirect, token, user}` — a token in the
        // header and no expiry anywhere — and the exchange now follows it with a
        // `get-session` call, which this body serves. Calling this "the shape Better Auth
        // actually returns" is what let the real shape go untested until it failed on a
        // device.
        body:
            '{"session":{"expiresAt":"2099-01-01T00:00:00.000Z"},'
            '"user":{"id":"usr_1"}}',
        responseHeaders: <String, List<String>>{
          HttpAuthClient.tokenHeader: <String>['issued'],
        },
      );
      await HttpAuthClient(shellLike(a)).exchangeGoogleIdToken('google-token');

      // `first`, not `single`: the exchange issues a token and then asks `get-session` for
      // the expiry, exactly as sign-in does (`WN-110`, `WN-168`).
      final RequestOptions sent = a.sent.first;
      expect(sent.path, endsWith('/auth/sign-in/social'));
      expect(
        a.sent.last.path,
        endsWith('/auth/get-session'),
        reason: 'the expiry is the server\'s, and only get-session carries it',
      );
      expect(sent.data, containsPair('provider', 'google'));
      // **Nested.** A bare `idToken` string is read by Better Auth as a request to start
      // the browser redirect flow, which a native client cannot finish.
      expect(
        sent.data,
        containsPair('idToken', <String, String>{'token': 'google-token'}),
      );
    });

    test('a 2xx with no token is refused, not treated as a session', () async {
      // Same rule as every other session source: advancing without a token would leave
      // the app believing it is signed in and every later request failing unexplained.
      await expectLater(
        HttpAuthClient(shellLike(_Adapter())).exchangeGoogleIdToken('t'),
        throwsA(isA<QFailure>()),
      );
    });

    test('the published route is the one the contract names', () {
      expect(ApiConstants.signInSocial, endsWith('/auth/sign-in/social'));
    });

    test('only JWT-shaped id tokens are sent to the backend', () {
      expect(isGoogleIdTokenJwt('header.payload.signature'), isTrue);
      expect(isGoogleIdTokenJwt('opaque-google-token'), isFalse);
      expect(isGoogleIdTokenJwt(''), isFalse);
    });
  });

  group('WIR26-T02 — an unconfigured build offers nothing', () {
    test('configuration is what the control is gated on', () {
      // The test binary carries no dart-defines, so this is the unconfigured case.
      expect(AppConfig.googleServerClientId, isEmpty);
      expect(AppConfig.isGoogleSignInConfigured, isFalse);
    });

    testWidgets('so the button is absent rather than present and broken', (
      WidgetTester tester,
    ) async {
      // `WN-089` removed a control from this screen that could not succeed. Adding one
      // back — visible in a build with no client id — would be the same defect returning
      // by a different door.
      await tester.pumpWidget(
        ProviderScope(
          child: MaterialApp(
            theme: AppTheme.light(),
            locale: AppLocale.english,
            localizationsDelegates: AppL10n.localizationsDelegates,
            supportedLocales: AppLocale.supported,
            home: const LoginScreen(),
          ),
        ),
      );
      await tester.pump();

      expect(find.text('Continue with Google'), findsNothing);
      // The ways in that do work are still offered. The code entry used to stand for this
      // and was removed by request (`WN-134`), so the assertion moves to the two that
      // remain — the password sign-in itself and AUTH-3's recovery.
      expect(find.text('Sign in'), findsOneWidget);
      expect(find.text('Forgot password?'), findsOneWidget);
    });

    test(
      'the seam bound in that build refuses rather than pretending',
      () async {
        const GoogleIdentityProvider shipped =
            UnavailableGoogleIdentityProvider();
        expect(await shipped.identify(), isA<GoogleIdentityUnavailable>());
      },
    );
  });

  group('WIR26-T03 — cancelling is not a failure', () {
    test('the three outcomes are distinct types, so they cannot be conflated', () {
      // Modelled as a sealed result rather than a nullable token precisely so that
      // "changed my mind" and "Google is broken" cannot collapse into the same branch and
      // show an error to someone who did nothing wrong.
      expect(
        const GoogleIdentityCancelled(),
        isNot(isA<GoogleIdentityUnavailable>()),
      );
      expect(
        const GoogleIdentityToken('t'),
        isNot(isA<GoogleIdentityCancelled>()),
      );
      expect(const GoogleIdentityToken('t').idToken, 't');
    });
  });
}
