import 'dart:math' as math;
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/connectivity.dart';
import 'package:mobile/core/shell/network_policy.dart';
import 'package:mobile/features/notifications/data/http_push_devices.dart';
import 'package:mobile/features/notifications/data/push_registrar.dart';

import '../../core/shell/in_memory_secure_store.dart';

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
      '{"ok":true}',
      200,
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

/// A token source that can actually produce one — the half INT-08 still owes.
class _FakeSource implements PushTokenSource {
  _FakeSource(this._token);
  final String _token;
  int calls = 0;

  @override
  Future<String> token() async {
    calls++;
    return _token;
  }

  @override
  String get platform => 'ios';

  @override
  Stream<String> get rotations => const Stream<String>.empty();
}

/// BEN-2 — FR-NOT-01, FR-NOT-03, FR-NOT-06, INT-08.
void main() {
  late _Adapter adapter;
  late InMemorySecureStore store;
  late DeviceIdentity identity;

  setUp(() {
    adapter = _Adapter();
    store = InMemorySecureStore();
    identity = DeviceIdentity(store);
  });

  HttpPushRegistrar registrarWith(PushTokenSource source) => HttpPushRegistrar(
    dio: shellLike(adapter),
    source: source,
    identity: identity,
  );

  group('BEN2-T01 — the device identity is stable', () {
    test('generated once, then kept', () async {
      // The server upserts on it. A device id that changed on each launch would add a row
      // per launch, and four rows is four copies of every notification.
      final String first = await identity.read();
      final String second = await identity.read();
      expect(first, second);
      expect(first, hasLength(32));
      expect(await store.read(DeviceIdentity.key), first);
    });

    test('two installations differ', () async {
      final math.Random rng = math.Random(7);
      final String a = await DeviceIdentity(
        InMemorySecureStore(),
      ).read(random: rng);
      final String b = await DeviceIdentity(
        InMemorySecureStore(),
      ).read(random: rng);
      expect(a, isNot(b));
    });

    test('it identifies an installation, not a person', () async {
      // It is created before anyone signs in, and says nothing about who they are.
      final String id = await identity.read();
      expect(id, matches(RegExp(r'^[0-9a-f]{32}$')));
    });
  });

  group('BEN2-T02 — registration sends what the schema requires', () {
    test('the routes are the published ones', () {
      expect(HttpPushRegistrar.registerEndpoint, endsWith('/push/devices'));
      expect(
        HttpPushRegistrar.retireEndpoint,
        endsWith('/push/devices/retire'),
      );
    });

    test('device, platform and token, and the token comes back', () async {
      final _FakeSource source = _FakeSource('fcm-token-1');
      final String token = await registrarWith(source).register();

      expect(token, 'fcm-token-1');
      expect(source.calls, 1);
      final Map<String, Object?> body =
          adapter.sent.single.data! as Map<String, Object?>;
      expect(body['platform'], 'ios');
      expect(body['token'], 'fcm-token-1');
      expect(body['deviceId'], await identity.read());
    });

    test(
      'a refresh reuses the same device id — it replaces, not accumulates',
      () async {
        final HttpPushRegistrar registrar = registrarWith(_FakeSource('t1'));
        await registrar.register();
        await registrar.refresh('t2');

        expect(adapter.sent, hasLength(2));
        final Map<String, Object?> first =
            adapter.sent.first.data! as Map<String, Object?>;
        final Map<String, Object?> second =
            adapter.sent.last.data! as Map<String, Object?>;
        // Same device, new token. That is what FR-NOT-01's "token lifecycle" needs.
        expect(second['deviceId'], first['deviceId']);
        expect(second['token'], 't2');
        expect(adapter.sent.last.path, endsWith('/push/devices'));
      },
    );

    test(
      'a refresh does not ask the plugin for a token it was given',
      () async {
        final _FakeSource source = _FakeSource('t1');
        await registrarWith(source).refresh('rotated');
        expect(source.calls, 0);
      },
    );
  });

  group('BEN2-T03 — sign-out retires by device, and carries no token', () {
    test('the retire call names the device only', () async {
      await registrarWith(_FakeSource('t1')).deregister('t1');
      final Map<String, Object?> body =
          adapter.sent.single.data! as Map<String, Object?>;
      expect(body['deviceId'], await identity.read());
      // A token is a capability. Putting it in a sign-out body is one more place it can be
      // logged, and the server retires by device anyway.
      expect(body.containsKey('token'), isFalse);
      expect(adapter.sent.single.path, endsWith('/push/devices/retire'));
    });

    test('retiring twice sends twice and fails neither time', () async {
      // A token already retired is a success, not a 404 — which is what makes sign-out
      // reliable when the app calls it more than once.
      final HttpPushRegistrar registrar = registrarWith(_FakeSource('t1'));
      await registrar.deregister('t1');
      await registrar.deregister('t1');
      expect(adapter.sent, hasLength(2));
    });
  });

  group('BEN2-T04 — the half INT-08 still owes', () {
    test(
      'no plugin means registration still fails, and says nothing false',
      () async {
        // The association is real now; the token is not. A no-op would make every caller
        // believe the device is registered, and the failure would surface months later as
        // "I never got the notification" (`R-24`).
        await expectLater(
          registrarWith(const UnavailablePushTokenSource()).register(),
          throwsA(isA<Object>()),
        );
        expect(
          adapter.sent,
          isEmpty,
          reason: 'nothing was claimed to the server',
        );
      },
    );

    test('but retiring still works, because it needs no token', () async {
      // Sign-out must clear the association even on a build that never got a token.
      await registrarWith(const UnavailablePushTokenSource()).deregister('x');
      expect(adapter.sent, hasLength(1));
    });

    test(
      'the old all-refusing registrar is still available and still refuses',
      () async {
        const UnavailablePushRegistrar old = UnavailablePushRegistrar();
        await expectLater(old.register(), throwsA(isA<Object>()));
        await expectLater(old.deregister('t'), throwsA(isA<Object>()));
        await expectLater(old.refresh('t'), throwsA(isA<Object>()));
      },
    );
  });
}
