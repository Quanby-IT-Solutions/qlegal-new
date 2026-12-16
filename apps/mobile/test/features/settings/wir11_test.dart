import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/network_policy.dart';
import 'package:mobile/features/settings/data/profile_client.dart';

class _Adapter implements HttpClientAdapter {
  _Adapter({this.body = '{}'});
  final String body;
  static const int status = 200;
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

/// WIR-11 — FR-SET-06, FR-NAV-04, WN-057.
void main() {
  const String profile =
      '{"id":"user-1","name":"Maria Clara Santos","email":"maria@example.ph",'
      '"firstName":"Maria","emailVerified":true}';

  group('WIR11-T01 — the app knows who the user is', () {
    test('the route is the published one', () {
      expect(HttpProfileClient.endpoint, endsWith('/profile/me'));
    });

    test('a profile is read from the contract\'s own field names', () async {
      final UserProfile p = await HttpProfileClient(
        shellLike(_Adapter(body: profile)),
      ).me();
      expect(p.id, 'user-1');
      expect(p.name, 'Maria Clara Santos');
      expect(p.email, 'maria@example.ph');
      expect(p.isEmailVerified, isTrue);
    });

    test(
      'the greeting uses the first name only, as NAV-1 already does',
      () async {
        final UserProfile p = await HttpProfileClient(
          shellLike(_Adapter(body: profile)),
        ).me();
        expect(p.greetingName, 'Maria');
      },
    );

    test(
      'firstName is optional, so it falls back to the first word of name',
      () async {
        final UserProfile p = await HttpProfileClient(
          shellLike(
            shellAdapter(
              '{"id":"u","name":"Jose Rizal","email":"j@example.ph"}',
            ),
          ),
        ).me();
        expect(p.greetingName, 'Jose');
      },
    );

    test('it never falls back to the email', () {
      // Greeting someone as "maria@example.ph" is worse than greeting them without a name.
      const UserProfile p = UserProfile(
        id: 'u',
        name: '  ',
        email: 'a@example.ph',
      );
      expect(p.greetingName, isNull);
    });

    test('a response missing what a profile *is* is refused', () async {
      // A card headed by a blank looks like a bug; the neutral fallback looks like a
      // decision. So an unusable response becomes the fallback rather than a blank card.
      expect(UserProfile.fromJson(<String, Object?>{}), isNull);
      expect(
        UserProfile.fromJson(<String, Object?>{'id': 'u', 'name': '   '}),
        isNull,
      );
      await expectLater(
        HttpProfileClient(shellLike(_Adapter(body: '{}'))).me(),
        throwsA(isA<Object>()),
      );
    });
  });

  group('WIR11-T02 — FR-SET-06: changing a legal name', () {
    test('only the changed field is sent', () async {
      // A PUT carrying every field would overwrite anything the user changed elsewhere in
      // between with whatever this screen last read.
      final _Adapter a = _Adapter(body: profile);
      await HttpProfileClient(shellLike(a)).updateName('Maria C. Santos');
      expect(a.sent.single.data, <String, String>{'name': 'Maria C. Santos'});
      expect(a.sent.single.method, 'PUT');
    });

    test('it returns the server\'s profile, not the name we sent', () async {
      // A screen that echoes its own request shows the new name after a refusal.
      final UserProfile p = await HttpProfileClient(
        shellLike(_Adapter(body: profile)),
      ).updateName('Something Else');
      expect(p.name, 'Maria Clara Santos');
    });
  });

  group('WIR11-T03 — WN-057: the fallback is honest, never invented', () {
    test(
      'the unavailable client throws rather than returning a placeholder',
      () async {
        // SET-1's card already draws "we do not know who you are". A fabricated profile
        // would replace that honest state with a confident wrong one.
        await expectLater(
          const UnavailableProfileClient().me(),
          throwsA(isA<Object>()),
        );
        await expectLater(
          const UnavailableProfileClient().updateName('x'),
          throwsA(isA<Object>()),
        );
      },
    );

    test('no invented name can be produced from an empty profile', () {
      for (final String invented in <String>[
        'User',
        'Guest',
        'Unknown',
        'null',
      ]) {
        expect(
          UserProfile.fromJson(<String, Object?>{'id': 'u', 'name': invented}),
          isNotNull,
          reason:
              'a real name that happens to read like a placeholder is still a name',
        );
      }
      // What cannot happen is a profile with no name at all being accepted.
      expect(UserProfile.fromJson(<String, Object?>{'id': 'u'}), isNull);
    });
  });

  group('Vencent follow-ups 2026-12-16', () {
    test(
      'greetingFullName: first plus last, else the display name, else the first name',
      () {
        const UserProfile both = UserProfile(
          id: 'u',
          name: 'Maria Clara Santos',
          email: 'm@example.ph',
          firstName: 'Maria Clara',
          lastName: 'Santos',
        );
        expect(both.greetingFullName, 'Maria Clara Santos');
        const UserProfile noLast = UserProfile(
          id: 'u',
          name: 'Jose Rizal',
          email: 'j@example.ph',
          firstName: 'Jose',
        );
        expect(noLast.greetingFullName, 'Jose Rizal');
        const UserProfile displayOnly = UserProfile(
          id: 'u',
          name: 'Ana Cruz',
          email: 'a@example.ph',
        );
        expect(displayOnly.greetingFullName, 'Ana Cruz');
        const UserProfile blank = UserProfile(
          id: 'u',
          name: '  ',
          email: 'a@example.ph',
        );
        expect(blank.greetingFullName, isNull);
      },
    );
  });
}

/// A 200 carrying [body].
HttpClientAdapter shellAdapter(String body) => _Adapter(body: body);
