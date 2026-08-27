import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/auth.dart';
import 'package:mobile/core/shell/shell.dart';

import '../shell/in_memory_secure_store.dart';

/// SEC-02..05 — the secure-storage audit the Definition of Done asks for.
void main() {
  late InMemorySecureStore vault;
  late TokenStore tokens;

  final Session session = Session(
    accessToken: 'access',
    refreshToken: 'refresh',
    expiresAt: DateTime.utc(2026, 9, 1),
    accountReference: 'acct_1',
  );

  setUp(() {
    vault = InMemorySecureStore();
    tokens = TokenStore(vault);
  });

  group('AUTH1-T04 — session material exists only in the secure vault', () {
    test('a written session round-trips', () async {
      await tokens.write(session);
      expect(await tokens.read(), session);
    });

    test('nothing is written anywhere but the namespaced key', () async {
      await tokens.write(session);
      expect(vault.values.keys.single, TokenStore.sessionKey);
      expect(TokenStore.sessionKey, startsWith(TokenStore.prefix));
    });

    test('no session exists on a fresh install', () async {
      expect(await tokens.read(), isNull);
    });
  });

  group('AUTH1-T05 — unreadable storage loses the session, not the app', () {
    test('a corrupt record reads null and deletes itself', () async {
      vault.values[TokenStore.sessionKey] = 'not json';

      expect(await tokens.read(), isNull);
      expect(
        vault.values.containsKey(TokenStore.sessionKey),
        isFalse,
        reason:
            'throwing would turn unreadable storage into an app that cannot launch, and '
            'the user\'s remedy for that is deleting the app',
      );
    });

    test('a record of the wrong shape is discarded', () async {
      vault.values[TokenStore.sessionKey] = jsonEncode(<String>['a']);
      expect(await tokens.read(), isNull);
    });

    test('a partial record is discarded rather than half-loaded', () async {
      vault.values[TokenStore.sessionKey] = jsonEncode(<String, String>{
        'accessToken': 'a',
      });
      expect(await tokens.read(), isNull);
      expect(vault.values.containsKey(TokenStore.sessionKey), isFalse);
    });
  });

  group('AUTH1-T06 — the purge, and the boundary with FND-6', () {
    test('clear removes what it owns', () async {
      await tokens.write(session);
      await tokens.clear();
      expect(await tokens.read(), isNull);
    });

    test('clear leaves FND-6\'s drafts alone (D-02 ownership)', () async {
      await tokens.write(session);
      vault.values['draft_onb_name'] = '{"firstName":"Juan"}';

      await tokens.clear();

      expect(
        vault.values['draft_onb_name'],
        isNotNull,
        reason:
            'wiping the vault would clear drafts by accident rather than by intent; '
            'SignOutPurge clears them deliberately',
      );
    });

    test('and FND-6\'s purge leaves the session alone', () async {
      await tokens.write(session);
      await DraftStore(vault).save('step', <String, String>{'a': '1'});

      await DraftStore(vault).clearAll();

      expect(await tokens.read(), session);
    });
  });
}
