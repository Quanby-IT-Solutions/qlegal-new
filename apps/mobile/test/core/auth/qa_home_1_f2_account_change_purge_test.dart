import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/auth/auth.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/delivery/presentation/screens/delivery_route.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/onboarding/presentation/providers/resume_provider.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

import '../shell/in_memory_secure_store.dart';

/// `QA-HOME-1` F2 (SEC-05, FR-AU-05) — the cached document list must not survive a change
/// of user.
///
/// A brand-new account opened Home and found two notarizations belonging to somebody else.
/// `DocumentListCache` is stored under one fixed key with nothing naming its owner, and the
/// purge that protected it was bound to the sign-out **action** — so every other route to a
/// new user inherited the list: a session that expired or was revoked, an account switch on
/// a shared handset, and a tap on Sign Up from the sign-in screen.
///
/// The three tests below are the three routes. Each one is written so that it **passes on
/// the sign-out path alone** — which always worked — and fails without the change-of-user
/// check, which is what makes the sign-out case a control rather than padding.
void main() {
  setUp(TestWidgetsFlutterBinding.ensureInitialized);

  /// One vault across every container, because a restart replaces the process and not the
  /// Keychain. The same object is handed to each drawer, exactly as `AUTH1-T21` does.
  late InMemorySecureStore vault;

  setUp(() async {
    vault = InMemorySecureStore();
    SharedPreferences.setMockInitialValues(<String, Object>{});
  });

  /// A container over the shared vault — a launch of the app, in other words.
  ///
  /// Built twice in the "killed between the two" test, so the second one starts with
  /// nothing in memory and only what the vault holds.
  Future<ProviderContainer> launch() async {
    final SharedPreferences prefs = await SharedPreferences.getInstance();
    final ProviderContainer container = ProviderContainer(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(prefs),
        dioProvider.overrideWithValue(Dio()),
        authSecureStorageProvider.overrideWithValue(vault),
        draftSecureStorageProvider.overrideWithValue(vault),
        onboardingProgressStorageProvider.overrideWithValue(vault),
        documentCacheStorageProvider.overrideWithValue(vault),
        notificationStorageProvider.overrideWithValue(vault),
        deliveryStorageProvider.overrideWithValue(vault),
      ],
    );
    addTearDown(container.dispose);
    return container;
  }

  Session sessionFor(String account) => Session(
    accessToken: 'access_$account',
    refreshToken: 'refresh_$account',
    expiresAt: DateTime.now().add(const Duration(hours: 4)),
    accountReference: account,
  );

  /// What user A leaves behind: a real cached list, through the real cache.
  ///
  /// The titles matter. The finding's screenshot is of somebody else's document names on a
  /// seconds-old account, so the assertion is about the rows being *gone*, not about a
  /// counter moving.
  Future<void> cacheDocumentsFor(ProviderContainer container) => container
      .read(documentListCacheProvider)
      .save(
        DocumentList(
          documents: const <DocumentSummary>[
            DocumentSummary(
              id: 'doc_1',
              title: 'Deed of Sale — 14 Mabini St',
              status: PlainStatus.waitingForNotary,
            ),
          ],
          retrievedAt: DateTime.now(),
        ),
      );

  Future<DocumentList?> cachedList(ProviderContainer container) =>
      container.read(documentListCacheProvider).read();

  group('QA-HOME-1 F2 — a new sign-in never sees the previous account\'s list', () {
    test('signing out first still clears it, which is the control', () async {
      final ProviderContainer container = await launch();
      final SessionController session = container.read(
        sessionControllerProvider,
      );

      await session.adopt(sessionFor('acct_a'));
      await cacheDocumentsFor(container);
      expect(await cachedList(container), isNotNull);

      // The template's own sign-out reaches `flutter_secure_storage`, which has no
      // implementation in a test binding, so `run` reports that one failure after clearing
      // everything else — the contract `AUTH1-T21` already relies on.
      await expectLater(session.signOut(), throwsA(isA<Object>()));
      await session.adopt(sessionFor('acct_b'));

      expect(await cachedList(container), isNull);
    });

    test('an expired session, then a different account, clears it', () async {
      // The route the finding could not explain away: nothing was signed out, so nothing
      // ran the purge. `expire` deliberately keeps the device's data — a user who made
      // coffee must not lose their drafts — and that is right, and is why the check cannot
      // live there either. It belongs at the moment a *different* account arrives.
      final ProviderContainer container = await launch();
      final SessionController session = container.read(
        sessionControllerProvider,
      );

      await session.adopt(sessionFor('acct_a'));
      await cacheDocumentsFor(container);

      await session.expire();
      expect(
        await cachedList(container),
        isNotNull,
        reason:
            'expiry alone must keep the cache: FR-AU-04 returns the user to where they '
            'were, and the offline screen renders these rows',
      );

      await session.adopt(sessionFor('acct_b'));

      expect(
        await cachedList(container),
        isNull,
        reason:
            'a brand-new account opened Home and read the previous holder\'s document '
            'titles',
      );
    });

    test('the app being killed between the two does not save it', () async {
      // Nothing in memory remembers who was here, which is why the owner marker is written
      // to the vault and kept outside AUTH-1's `auth_` namespace: `expire` clears that
      // namespace, and clearing it must not take the marker with it.
      final ProviderContainer first = await launch();
      await first.read(sessionControllerProvider).adopt(sessionFor('acct_a'));
      await cacheDocumentsFor(first);
      await first.read(sessionControllerProvider).expire();

      // A new process. Same Keychain, no session to restore, nothing in memory.
      final ProviderContainer second = await launch();
      final SessionController relaunched = second.read(
        sessionControllerProvider,
      );
      await relaunched.restore();
      expect(relaunched.isAuthenticated, isFalse);

      await relaunched.adopt(sessionFor('acct_b'));

      expect(await cachedList(second), isNull);
    });

    test('the same account keeps its own list across a renewal', () async {
      // The failure this fix could introduce, asserted so it cannot ship quietly.
      // `SessionController.renew` adopts a fresher token for the *same* holder, and a check
      // that purged on every adoption would delete the user's offline list on a routine
      // refresh — a worse defect than the one being fixed, and an invisible one.
      final ProviderContainer container = await launch();
      final SessionController session = container.read(
        sessionControllerProvider,
      );

      await session.adopt(sessionFor('acct_a'));
      await cacheDocumentsFor(container);
      await session.adopt(sessionFor('acct_a'));

      final DocumentList? kept = await cachedList(container);
      expect(kept, isNotNull);
      expect(kept!.documents.single.title, 'Deed of Sale — 14 Mabini St');
    });
  });

  group('QA-HOME-1 F2 — the shipped purge list, not a list the test invented', () {
    test('every account-scoped store is cleared on a change of user', () async {
      // The mechanism above is only worth as much as the list `auth_provider` hands it, so
      // this exercises the real `signOutPurgeProvider`. It completes rather than throwing,
      // unlike `run`: the template's `flutter_secure_storage` sign-out is sign-out-only, so
      // the one step that cannot work in a test binding is not on this path.
      final ProviderContainer container = await launch();
      await cacheDocumentsFor(container);
      await container.read(notificationStoreProvider).saveToken('device-token');

      await container.read(signOutPurgeProvider).runForUserChange();

      expect(
        await cachedList(container),
        isNull,
        reason:
            'DOC-2\'s titles and reference numbers name the user\'s business',
      );
      expect(
        await container.read(notificationStoreProvider).readToken(),
        isNull,
        reason:
            'a live token means the next holder receives the last one\'s notifications '
            '(FR-NOT-01)',
      );
    });

    test('the device\'s own first-run input is left alone', () async {
      // Deliberately excluded, and asserted so the exclusion is a decision rather than an
      // oversight. A new account's session is adopted **mid-Annex-A** — the registrar
      // creates the account and hands the session straight to `adopt`, and the hand-off
      // then reads the intent chosen two screens earlier — so clearing these here would
      // destroy the input of the person signing in. Sign-out still clears all of them.
      final ProviderContainer container = await launch();
      await container.read(draftStoreProvider).save(
        'onb_your_name',
        <String, String>{'firstName': 'Juan'},
      );

      await container.read(signOutPurgeProvider).runForUserChange();

      expect(
        await container.read(draftStoreProvider).read('onb_your_name'),
        isNotEmpty,
      );
    });
  });
}
