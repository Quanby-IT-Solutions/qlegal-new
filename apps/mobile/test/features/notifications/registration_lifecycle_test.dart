import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/features/notifications/data/http_push_devices.dart';
import 'package:mobile/features/notifications/data/notification_permission.dart';
import 'package:mobile/features/notifications/data/notification_store.dart';
import 'package:mobile/features/notifications/data/push_registrar.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// Records every request; answers 200 like the real `/push/devices` routes.
class _Adapter implements HttpClientAdapter {
  final List<RequestOptions> sent = <RequestOptions>[];

  List<Map<String, Object?>> get registrations => sent
      .where((RequestOptions o) => o.path.endsWith('/push/devices'))
      .map((RequestOptions o) => o.data! as Map<String, Object?>)
      .toList();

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

/// The half INT-08 still owes: a source that issues and rotates tokens.
class _RotatingSource implements PushTokenSource {
  final StreamController<String> _rotations = StreamController<String>();

  void rotateTo(String token) => _rotations.add(token);

  @override
  Future<String> token() async => 'token-1';

  @override
  String get platform => 'android';

  @override
  Stream<String> get rotations => _rotations.stream;
}

class _Permission implements NotificationPermission {
  _Permission(this.authorization);
  final NotificationAuthorization authorization;

  @override
  Future<NotificationAuthorization> status() async => authorization;

  @override
  Future<NotificationAuthorization> request() async => authorization;

  @override
  Future<bool> openSettings() async => false;
}

/// Stands in for the session controller: the test says when a session begins and ends.
class _Session extends Notifier<bool> {
  @override
  bool build() => false;

  // A setter would read better, but `Notifier` already owns `state`'s.
  // ignore: use_setters_to_change_properties
  void set(bool active) => state = active;
}

final NotifierProvider<_Session, bool> _sessionProvider =
    NotifierProvider<_Session, bool>(_Session.new);

/// Lets the unawaited registration started by the session listener finish.
Future<void> _settle() async {
  for (int i = 0; i < 20; i++) {
    await Future<void>.delayed(Duration.zero);
  }
}

/// NTF-2 — FR-NOT-01's token lifecycle: register on session start, refresh on rotation.
void main() {
  late _Adapter adapter;
  late _RotatingSource source;
  late InMemorySecureStore vault;
  late DeviceIdentity identity;
  late List<String> logged;
  late DebugPrintCallback originalDebugPrint;

  setUp(() {
    adapter = _Adapter();
    source = _RotatingSource();
    vault = InMemorySecureStore();
    identity = DeviceIdentity(InMemorySecureStore());
    logged = <String>[];
    originalDebugPrint = debugPrint;
    debugPrint = (String? message, {int? wrapWidth}) => logged.add('$message');
  });

  tearDown(() => debugPrint = originalDebugPrint);

  ProviderContainer containerWith(
    NotificationAuthorization authorization, {
    PushTokenSource? tokenSource,
  }) {
    final PushTokenSource src = tokenSource ?? source;
    final ProviderContainer container = ProviderContainer(
      overrides: [
        hasValidSessionProvider.overrideWith(
          (Ref ref) => ref.watch(_sessionProvider),
        ),
        notificationStorageProvider.overrideWithValue(vault),
        notificationPermissionProvider.overrideWithValue(
          _Permission(authorization),
        ),
        pushTokenSourceProvider.overrideWithValue(src),
        pushRegistrarProvider.overrideWithValue(
          HttpPushRegistrar(
            dio: Dio()..httpClientAdapter = adapter,
            source: src,
            identity: identity,
          ),
        ),
      ],
    );
    addTearDown(container.dispose);
    // `App` watches it in the running app; a provider nobody listens to is paused.
    container.listen(
      pushRegistrationFollowsSessionProvider,
      (void _, void _) {},
    );
    return container;
  }

  Future<void> startSession(ProviderContainer c) async {
    c.read(_sessionProvider.notifier).set(true);
    await _settle();
  }

  Future<void> endSession(ProviderContainer c) async {
    c.read(_sessionProvider.notifier).set(false);
    await _settle();
  }

  group('NTF2-T01 — a session start with permission registers', () {
    test('exactly once, and the token is kept for sign-out', () async {
      final ProviderContainer c = containerWith(
        NotificationAuthorization.granted,
      );
      await startSession(c);

      expect(adapter.registrations, hasLength(1));
      expect(adapter.registrations.single['token'], 'token-1');
      expect(await NotificationStore(vault).readToken(), 'token-1');
      expect(c.read(pushRegistrationProvider).value, 'token-1');
    });

    test('a session restored at launch counts as a session start', () async {
      // The cold-start case: the session is already valid when the listener attaches.
      final ProviderContainer c = ProviderContainer(
        overrides: [
          hasValidSessionProvider.overrideWith((Ref ref) => true),
          notificationStorageProvider.overrideWithValue(vault),
          notificationPermissionProvider.overrideWithValue(
            _Permission(NotificationAuthorization.granted),
          ),
          pushTokenSourceProvider.overrideWithValue(source),
          pushRegistrarProvider.overrideWithValue(
            HttpPushRegistrar(
              dio: Dio()..httpClientAdapter = adapter,
              source: source,
              identity: identity,
            ),
          ),
        ],
      );
      addTearDown(c.dispose);
      c.listen(pushRegistrationFollowsSessionProvider, (void _, void _) {});
      await _settle();

      expect(adapter.registrations, hasLength(1));
    });
  });

  group('NTF2-T02 — a session start without permission never registers', () {
    for (final NotificationAuthorization authorization
        in <NotificationAuthorization>[
          NotificationAuthorization.denied,
          NotificationAuthorization.notDetermined,
          NotificationAuthorization.unknown,
        ]) {
      test(
        '${authorization.name}: no request, no error, nothing logged',
        () async {
          final ProviderContainer c = containerWith(authorization);
          await startSession(c);

          expect(adapter.sent, isEmpty);
          expect(c.read(pushRegistrationProvider).hasError, isFalse);
          expect(await NotificationStore(vault).readToken(), isNull);
          // Not having permission is a state, not a failure.
          expect(logged.where((String l) => l.contains('[push]')), isEmpty);
        },
      );
    }
  });

  group('NTF2-T03 — each session start registers independently', () {
    test('two sessions, two POSTs, one device id', () async {
      final ProviderContainer c = containerWith(
        NotificationAuthorization.granted,
      );
      await startSession(c);
      await endSession(c);
      await startSession(c);

      final List<Map<String, Object?>> sent = adapter.registrations;
      expect(sent, hasLength(2));
      // The server upserts on (user, device), so the same id means one row, not two.
      expect(sent[0]['deviceId'], sent[1]['deviceId']);
      expect(sent[0]['deviceId'], await identity.read());
    });

    test('a session that stays valid does not register again', () async {
      final ProviderContainer c = containerWith(
        NotificationAuthorization.granted,
      );
      await startSession(c);
      await startSession(c);

      expect(adapter.registrations, hasLength(1));
    });
  });

  group('NTF2-T04 — a rotated token is re-sent and kept', () {
    test('one refresh call, and the new token in the vault', () async {
      final ProviderContainer c = containerWith(
        NotificationAuthorization.granted,
      );
      await startSession(c);
      adapter.sent.clear();

      source.rotateTo('token-2');
      await _settle();

      expect(adapter.registrations, hasLength(1));
      expect(adapter.registrations.single['token'], 'token-2');
      expect(adapter.registrations.single['deviceId'], await identity.read());
      expect(await NotificationStore(vault).readToken(), 'token-2');
      expect(c.read(pushRegistrationProvider).value, 'token-2');
    });

    test('a rotation on an unregistered device sends nothing', () async {
      // Nothing stored means never registered, or retired by the sign-out purge; the next
      // session start registers afresh. An authenticated refresh here would only fail.
      final ProviderContainer c = containerWith(
        NotificationAuthorization.denied,
      );
      await startSession(c);
      c.read(pushRegistrationProvider);
      await _settle();

      source.rotateTo('token-2');
      await _settle();

      expect(adapter.sent, isEmpty);
      expect(await NotificationStore(vault).readToken(), isNull);
    });
  });

  group('NTF2-T05 — a failing registration costs the user nothing', () {
    test('the session stands, the state says why, nothing escapes', () async {
      // The shipped source: no plugin, no credentials (NTF-1).
      final ProviderContainer c = containerWith(
        NotificationAuthorization.granted,
        tokenSource: const UnavailablePushTokenSource(),
      );
      await startSession(c);

      expect(c.read(hasValidSessionProvider), isTrue);
      expect(c.read(pushRegistrationProvider).hasError, isTrue);
      expect(adapter.sent, isEmpty);
      expect(await NotificationStore(vault).readToken(), isNull);
      expect(
        logged.where((String l) => l.contains('[push] registration failed')),
        hasLength(1),
      );
    });

    test('the shipped source still refuses rather than inventing a token', () {
      // R-24, kept from NOT1-T01: a fake token would make every caller believe the
      // device is registered.
      expect(const UnavailablePushTokenSource().token(), throwsA(anything));
      expect(const UnavailablePushRegistrar().register(), throwsA(anything));
    });
  });
}
