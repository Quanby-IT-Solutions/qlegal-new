import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/auth.dart';
import 'package:mobile/core/shell/shell.dart';

import '../shell/in_memory_secure_store.dart';

/// FR-AU-05, SEC-05 — "all local session material, cached documents and tokens".
void main() {
  late InMemorySecureStore vault;
  late TokenStore tokens;
  late DraftStore drafts;

  setUp(() async {
    vault = InMemorySecureStore();
    tokens = TokenStore(vault);
    drafts = DraftStore(vault);
    await tokens.write(
      Session(
        accessToken: 'a',
        refreshToken: 'r',
        expiresAt: DateTime.utc(2026, 9),
        accountReference: 'acct',
      ),
    );
    await drafts.save('onb_name', <String, String>{'firstName': 'Juan'});
  });

  group('AUTH1-T17 — everything goes, and the list is explicit', () {
    test('tokens and drafts are both cleared', () async {
      await SignOutPurge(tokens: tokens, drafts: drafts).run();

      expect(await tokens.read(), isNull);
      expect(await drafts.read('onb_name'), isEmpty);
      expect(vault.values, isEmpty);
    });

    test('injected purges run too, so later tickets can enrol', () async {
      bool consentCleared = false;
      bool cacheCleared = false;

      await SignOutPurge(
        tokens: tokens,
        drafts: drafts,
        extraPurges: <Future<void> Function()>[
          () async => consentCleared = true,
          () async => cacheCleared = true,
        ],
      ).run();

      expect(consentCleared, isTrue);
      expect(cacheCleared, isTrue);
    });
  });

  group('AUTH1-T18 — a failure part-way does not leave data behind', () {
    test('every step runs even when an earlier one throws', () async {
      bool laterRan = false;

      await expectLater(
        SignOutPurge(
          tokens: tokens,
          drafts: drafts,
          extraPurges: <Future<void> Function()>[
            () async => throw StateError('cache purge failed'),
            () async => laterRan = true,
          ],
        ).run(),
        throwsA(isA<StateError>()),
      );

      expect(
        laterRan,
        isTrue,
        reason:
            'aborting at the first failure leaves a user who asked to be signed out with '
            'some of their data still on the device, and no indication of which',
      );
      expect(await tokens.read(), isNull);
      expect(await drafts.read('onb_name'), isEmpty);
    });

    test('the first error is what surfaces, not the last', () async {
      await expectLater(
        SignOutPurge(
          tokens: tokens,
          drafts: drafts,
          extraPurges: <Future<void> Function()>[
            () async => throw StateError('first'),
            () async => throw ArgumentError('second'),
          ],
        ).run(),
        throwsA(
          isA<StateError>().having(
            (StateError e) => e.message,
            'message',
            'first',
          ),
        ),
      );
    });
  });
}
