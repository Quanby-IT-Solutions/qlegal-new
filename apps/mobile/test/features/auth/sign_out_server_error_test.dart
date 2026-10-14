import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/auth/data/auth_repository.dart';
import 'package:mobile/services/storage/secure_storage_service.dart';

/// Sign-out told the user data was left behind when none was (2026-10-14 re-walk).
///
/// merged-notarioph answers `POST /auth/sign-out` with a 502 even after it has revoked the
/// session. The template's `AuthRepository.signOut` is one step of the sign-out purge and let
/// that error escape, so the purge reported a partial clear and the app showed
/// "You're signed out, but some information couldn't be removed from this device" on every
/// sign-out, while the token and cookie it is responsible for had both been deleted.
void main() {
  test(
    'a server error on sign-out still clears the device and does not throw',
    () async {
      final _Storage storage = _Storage();
      final Dio dio = Dio()..httpClientAdapter = _Answers(502);

      await AuthRepository(dio, storage).signOut();

      expect(storage.deleted, <String>['token', 'cookie']);
    },
  );

  test('a successful sign-out clears the device too', () async {
    final _Storage storage = _Storage();
    final Dio dio = Dio()..httpClientAdapter = _Answers(200);

    await AuthRepository(dio, storage).signOut();

    expect(storage.deleted, <String>['token', 'cookie']);
  });
}

class _Storage extends SecureStorageService {
  final List<String> deleted = <String>[];

  @override
  Future<void> deleteSessionToken() async => deleted.add('token');

  @override
  Future<void> deleteCookie() async => deleted.add('cookie');
}

class _Answers implements HttpClientAdapter {
  _Answers(this.status);

  final int status;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async => ResponseBody.fromString(
    status == 200 ? '{"success":true}' : '<html>502 Bad Gateway</html>',
    status,
    headers: <String, List<String>>{
      Headers.contentTypeHeader: <String>[
        status == 200 ? Headers.jsonContentType : 'text/html',
      ],
    },
  );
}
