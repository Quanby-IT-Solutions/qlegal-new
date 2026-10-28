// MQA-3 (PAL-178), 2026-10-29: pulling Home to refresh offline dropped the user's name.
//
// Walked on the emulator: signed in, Home read "Good morning, Client!" with the CT avatar.
// Airplane mode, pull to refresh: Home read "Welcome back!" and the avatar lost its
// initials. The refresh invalidates the profile, the fetch fails for want of a connection,
// and the provider answered null, so a name the app had a moment ago was thrown away.
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

void main() {
  late _Profile client;
  late ProviderContainer container;

  setUp(() {
    client = _Profile();
    container = ProviderContainer(
      overrides: [
        hasValidSessionProvider.overrideWithValue(true),
        profileClientProvider.overrideWithValue(client),
      ],
    );
    addTearDown(container.dispose);
  });

  test(
    'a refresh that cannot reach the server keeps the name it had',
    () async {
      expect(
        (await container.read(currentProfileProvider.future))?.name,
        'Client',
      );

      client.failure = DioException(
        requestOptions: RequestOptions(path: '/profile/me'),
        type: DioExceptionType.connectionError,
      );
      container.invalidate(currentProfileProvider);

      expect(
        (await container.read(currentProfileProvider.future))?.name,
        'Client',
      );
    },
  );

  test(
    'a refusal from the server is not papered over with the old name',
    () async {
      await container.read(currentProfileProvider.future);

      client.failure = DioException(
        requestOptions: RequestOptions(path: '/profile/me'),
        type: DioExceptionType.badResponse,
        response: Response<Object?>(
          requestOptions: RequestOptions(path: '/profile/me'),
          statusCode: 403,
        ),
      );
      container.invalidate(currentProfileProvider);

      expect(await container.read(currentProfileProvider.future), isNull);
    },
  );

  test('with nothing fetched yet, offline still answers null', () async {
    client.failure = DioException(
      requestOptions: RequestOptions(path: '/profile/me'),
      type: DioExceptionType.connectionError,
    );

    expect(await container.read(currentProfileProvider.future), isNull);
  });
}

class _Profile implements ProfileClient {
  Object? failure;

  @override
  Future<UserProfile> me() async {
    if (failure != null) throw failure!;
    return const UserProfile(
      id: 'u-1',
      name: 'Client',
      email: 'c@example.test',
    );
  }

  @override
  noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}
