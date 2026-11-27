import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/auth_client.dart';
import 'package:mobile/core/auth/google_identity.dart';
import 'package:mobile/core/auth/local_data_owner.dart';
import 'package:mobile/core/auth/session.dart';
import 'package:mobile/core/auth/session_controller.dart';
import 'package:mobile/core/auth/sign_out_purge.dart';
import 'package:mobile/core/auth/token_store.dart';
import 'package:mobile/core/shell/draft_store.dart';
import 'package:mobile/features/onboarding/data/google_onboarding_shortcut.dart';

import '../../core/shell/in_memory_secure_store.dart';

class _Identity implements GoogleIdentityProvider {
  _Identity(this.result);
  final GoogleIdentity result;
  @override
  Future<GoogleIdentity> identify() async => result;
}

Session _session() => Session(
  accessToken: 'tok',
  refreshToken: 'tok',
  expiresAt: DateTime.now().add(const Duration(hours: 1)),
  accountReference: 'acct_1',
);

class _Auth implements AuthClient {
  bool shouldFail = false;
  int exchanges = 0;

  @override
  Future<Session> exchangeGoogleIdToken(String idToken) async {
    exchanges++;
    if (shouldFail) throw StateError('rejected');
    return _session();
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Purge implements SignOutPurge {
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

/// `WN-093` — the Google shortcut, shared by ONB-4 and ONB-5.
void main() {
  late InMemorySecureStore vault;
  late DraftStore drafts;
  late _Auth auth;

  GoogleOnboardingShortcut shortcut(GoogleIdentity identity) {
    return GoogleOnboardingShortcut(
      identity: _Identity(identity),
      authClient: auth,
      session: SessionController(
        store: TokenStore(vault),
        client: auth,
        purge: _Purge(),
        owner: LocalDataOwner(vault),
      ),
      drafts: drafts,
    );
  }

  setUp(() {
    vault = InMemorySecureStore();
    drafts = DraftStore(vault);
    auth = _Auth();
  });

  group('GS-T01 — a name the user typed is never overwritten', () {
    test('their own answer wins over Google\'s', () async {
      // ONB-5 offers this too, so a user can arrive having already filled in screen 4.
      // Theirs is the better answer: they chose it — including the corrections people make
      // precisely because their legal name is not what Google shows.
      await drafts.save(GoogleOnboardingShortcut.nameDraftId, <String, String>{
        GoogleOnboardingShortcut.firstNameKey: 'Juan Miguel',
        GoogleOnboardingShortcut.lastNameKey: 'Dela Cruz',
      });

      await shortcut(
        const GoogleIdentityToken('t', displayName: 'JM Cruz'),
      ).take();

      final Map<String, String> saved = await drafts.read(
        GoogleOnboardingShortcut.nameDraftId,
      );
      expect(saved[GoogleOnboardingShortcut.firstNameKey], 'Juan Miguel');
      expect(saved[GoogleOnboardingShortcut.lastNameKey], 'Dela Cruz');
    });

    test('an empty draft is filled from Google', () async {
      await shortcut(
        const GoogleIdentityToken('t', displayName: 'Juan Dela Cruz'),
      ).take();

      final Map<String, String> saved = await drafts.read(
        GoogleOnboardingShortcut.nameDraftId,
      );
      // Split at the last space: right for most, wrong for some, and only a prefill.
      expect(saved[GoogleOnboardingShortcut.firstNameKey], 'Juan Dela');
      expect(saved[GoogleOnboardingShortcut.lastNameKey], 'Cruz');
    });

    test('a single-word name is stored whole rather than guessed at', () async {
      await shortcut(
        const GoogleIdentityToken('t', displayName: 'Madonna'),
      ).take();

      final Map<String, String> saved = await drafts.read(
        GoogleOnboardingShortcut.nameDraftId,
      );
      expect(saved[GoogleOnboardingShortcut.firstNameKey], 'Madonna');
      expect(saved[GoogleOnboardingShortcut.lastNameKey], '');
    });

    test('no display name writes nothing at all', () async {
      // A Google account is not obliged to have one, and an invented name would be worse
      // than the question it replaced.
      await shortcut(const GoogleIdentityToken('t')).take();
      expect(await drafts.read(GoogleOnboardingShortcut.nameDraftId), isEmpty);
    });
  });

  group('GS-T02 — the three outcomes stay distinct', () {
    test('cancelling does not exchange anything', () async {
      final ShortcutOutcome outcome = await shortcut(
        const GoogleIdentityCancelled(),
      ).take();

      expect(outcome, isA<ShortcutCancelled>());
      // Backing out must not look like a failure *or* reach the network.
      expect(auth.exchanges, 0);
    });

    test('an unavailable provider fails without exchanging', () async {
      final ShortcutOutcome outcome = await shortcut(
        const GoogleIdentityUnavailable(),
      ).take();

      expect(outcome, isA<ShortcutFailed>());
      expect(auth.exchanges, 0);
    });

    test('a rejected token fails, and stores no name', () async {
      auth.shouldFail = true;
      final ShortcutOutcome outcome = await shortcut(
        const GoogleIdentityToken('t', displayName: 'Juan Dela Cruz'),
      ).take();

      expect(outcome, isA<ShortcutFailed>());
      // A name remembered from a sign-in that did not happen is a name that appears from
      // nowhere on the next screen.
      expect(await drafts.read(GoogleOnboardingShortcut.nameDraftId), isEmpty);
    });

    test('a good token is taken', () async {
      final ShortcutOutcome outcome = await shortcut(
        const GoogleIdentityToken('t', displayName: 'Juan Dela Cruz'),
      ).take();

      expect(outcome, isA<ShortcutTaken>());
      expect(auth.exchanges, 1);
    });
  });
}
