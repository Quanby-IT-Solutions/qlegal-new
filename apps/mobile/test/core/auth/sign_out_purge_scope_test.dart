import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// `WN-106` — sign-out cleared one source of truth and the router reads two.
///
/// A source contract on the purge list: whether a thing is cleared on sign-out is a fact
/// about how `signOutPurge` is assembled, and the failure it guards against is invisible to
/// any widget test — each half behaves correctly on its own.
void main() {
  test('the purge clears the template auth state as well as AUTH-1\'s', () {
    final String source = File('lib/core/auth/auth_provider.dart')
        .readAsStringSync()
        .split('\n')
        .where((String line) => !line.trimLeft().startsWith('//'))
        .join('\n');

    // `WN-094` made the router treat either source as signed in, so sign-out has to clear
    // both. `AuthState` is keepAlive and builds once from a network `get-session`; without
    // this it keeps the session it was born with and the user is never signed out.
    expect(
      source.contains('ref.read(authStateProvider.notifier).signOut()'),
      isTrue,
      reason:
          'clearing only AUTH-1 leaves isAuthenticated true, and sign-out appears to do '
          'nothing',
    );

    // **Invalidating is not enough, and asserting that is the point of this test.** The
    // template authenticates with a session cookie; invalidating only re-runs
    // `get-session`, which presents the cookie and is told the session is fine — so the
    // flag returns `true` and sign-out appears to fail a second time. Only its own
    // `signOut` deletes the cookie.
    expect(
      source.contains('ref.invalidate(authStateProvider)'),
      isFalse,
      reason: 'invalidating re-reads the cookie instead of clearing it',
    );
  });
}
