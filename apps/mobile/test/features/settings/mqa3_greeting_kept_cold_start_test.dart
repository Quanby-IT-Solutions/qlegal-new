// MQA-3 (PAL-178), 2026-10-30: a cold start without a connection greeted "Welcome back!"
// with no name and a blank avatar. The profile lived only in memory, so a fresh process
// with no network had nothing to greet with. Home now falls back to the names kept from
// the last profile, and only those: never a fabricated profile (WN-057).
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/features/settings/data/greeting_name_cache.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

import '../../core/shell/in_memory_secure_store.dart';

void main() {
  late InMemorySecureStore vault;

  setUp(() => vault = InMemorySecureStore());

  ProviderContainer launch({required _Profile client, bool signedIn = true}) {
    final ProviderContainer container = ProviderContainer(
      overrides: [
        hasValidSessionProvider.overrideWithValue(signedIn),
        profileClientProvider.overrideWithValue(client),
        greetingNameCacheProvider.overrideWithValue(GreetingNameCache(vault)),
      ],
    );
    addTearDown(container.dispose);
    return container;
  }

  DioException offline() => DioException(
    requestOptions: RequestOptions(path: '/profile/me'),
    type: DioExceptionType.connectionError,
  );

  test('a cold start offline greets with the name the last launch kept', () async {
    // First launch, online: the profile arrives and its names are kept.
    final ProviderContainer first = launch(client: _Profile());
    expect(
      (await first.read(currentProfileProvider.future))?.greetingName,
      'Maria',
    );
    await pumpEventQueue();

    // A new process, no connection: no profile, but the kept names.
    final ProviderContainer cold = launch(client: _Profile()..failure = offline());
    expect(await cold.read(currentProfileProvider.future), isNull);
    final CachedGreeting? kept = await cold.read(cachedGreetingProvider.future);
    expect(kept?.first, 'Maria');
    expect(kept?.name, 'Maria Santos');
  });

  test('signed out, nobody is named even with a name kept', () async {
    await GreetingNameCache(vault).save(_Profile.maria);
    final ProviderContainer out = launch(client: _Profile(), signedIn: false);
    expect(await out.read(cachedGreetingProvider.future), isNull);
  });

  test('only the two names are written', () async {
    await GreetingNameCache(vault).save(_Profile.maria);
    final Map<String, String> all = await vault.readAll();
    expect(all.keys, <String>[GreetingNameCache.key]);
    expect(all.values.single, isNot(contains('maria@example.test')));
  });

  test('a profile with no usable name clears what was kept', () async {
    final GreetingNameCache cache = GreetingNameCache(vault);
    await cache.save(_Profile.maria);
    await cache.save(
      const UserProfile(id: 'u-1', name: '  ', email: 'maria@example.test'),
    );
    expect(await cache.read(), isNull);
  });

  test('clear forgets it, and a corrupt entry reads as nothing', () async {
    final GreetingNameCache cache = GreetingNameCache(vault);
    await cache.save(_Profile.maria);
    await cache.clear();
    expect(await cache.read(), isNull);

    await vault.write(GreetingNameCache.key, '{not json');
    expect(await cache.read(), isNull);
  });
}

class _Profile implements ProfileClient {
  Object? failure;

  static const UserProfile maria = UserProfile(
    id: 'u-1',
    name: 'Maria Santos',
    email: 'maria@example.test',
    firstName: 'Maria',
  );

  @override
  Future<UserProfile> me() async {
    if (failure != null) throw failure!;
    return maria;
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}
