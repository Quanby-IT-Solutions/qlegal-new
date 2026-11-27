import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// `WN-207` — the realtime channel authenticates with the token the app actually has.
///
/// The socket read `SecureStorageService.getSessionToken`, a **second** token store written
/// only by `AuthRepository` — which nothing constructs. Every real sign-in, Google included,
/// writes to `TokenStore`, which is also what the HTTP client reads. So the socket got an
/// empty string, threw `unauthorized` before its first log line, and the exception was
/// swallowed by the caller's catch: the channel never connected and said nothing.
///
/// HTTP worked throughout, because it read the store that is populated. Two sources of truth
/// for one credential, only one of them true.
void main() {
  String read(String path) => File(path).readAsStringSync();

  test('the socket and the HTTP client read the same store', () {
    final String route = read(
      'lib/features/session/presentation/screens/notarial_session_route.dart',
    );
    final String dio = read('lib/services/api/api_client.dart');

    // Control: the HTTP client is known to authenticate from TokenStore's session, and
    // since MQA-5 F1 both read the same `authHeaders` (bearer, plus the cookie).
    expect(dio, contains('session?.authHeaders'));

    expect(
      route,
      contains('tokenStoreProvider'),
      reason:
          'the socket must draw the credential from the store every sign-in writes, '
          'not from one only an uncalled repository fills',
    );
    expect(
      route,
      isNot(contains('getSessionToken')),
      reason: 'reading the second store is the defect',
    );
    expect(route, contains('authHeaders'));
  });

  test('the second store has no reader left', () {
    // `setSessionToken` still has two writers in `AuthRepository`, which nothing
    // constructs. Left in place rather than deleted mid-session, but nothing may *read*
    // it — a store with a reader and no writer is what produced this.
    final List<String> readers = <String>[];
    for (final FileSystemEntity e in Directory(
      'lib',
    ).listSync(recursive: true)) {
      if (e is! File || !e.path.endsWith('.dart')) continue;
      if (e.path.endsWith('secure_storage_service.dart')) continue;
      final String source = e.readAsStringSync();
      // Skip the comment that explains the defect.
      // A plain substring search, which means prose naming the symbol trips it. That is
      // deliberate: the first version of this test failed on the comment beside the fix,
      // and a check that a comment can satisfy is a check that a comment can defeat.
      if (source.contains('.getSessionToken')) readers.add(e.path);
    }
    expect(readers, isEmpty, reason: 'found: $readers');
  });
}
