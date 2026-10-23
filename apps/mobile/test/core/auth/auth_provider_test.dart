import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/auth/auth.dart';
import 'package:mobile/core/auth/http_auth_client.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/delivery/presentation/screens/delivery_route.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/onboarding/data/intent_store.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/features/onboarding/presentation/providers/resume_provider.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

import '../shell/in_memory_secure_store.dart';

/// The wiring D-02 specifies: one notifier, one token store, nothing else reading it.
void main() {
  setUp(TestWidgetsFlutterBinding.ensureInitialized);

  Future<ProviderContainer> makeContainer([
    Map<String, Object> initial = const <String, Object>{},
  ]) async {
    SharedPreferences.setMockInitialValues(initial);
    final SharedPreferences prefs = await SharedPreferences.getInstance();
    final InMemorySecureStore vault = InMemorySecureStore();
    final ProviderContainer container = ProviderContainer(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(prefs),
        // WIR-6 — the auth client is a real HTTP transport now, so the container needs a
        // Dio. Not a live one: no test here makes a request.
        dioProvider.overrideWithValue(Dio()),
        authSecureStorageProvider.overrideWithValue(vault),
        draftSecureStorageProvider.overrideWithValue(vault),
        // ONB-11's resume namespace joined the purge; same vault, its own drawer.
        onboardingProgressStorageProvider.overrideWithValue(vault),
        // DOC-2's cached list joined the purge; same vault, its own drawer.
        documentCacheStorageProvider.overrideWithValue(vault),
        // NOT-1's notification drawer joined the purge — stored messages and the push
        // device token; same vault, its own drawer.
        notificationStorageProvider.overrideWithValue(vault),
        // DEL-1's delivered documents joined the purge; same vault, its own drawer.
        deliveryStorageProvider.overrideWithValue(vault),
      ],
    );
    addTearDown(container.dispose);
    return container;
  }

  group('AUTH1-T19 — one session notifier, shared', () {
    test(
      'the controller is a singleton, so two routes cannot disagree',
      () async {
        final ProviderContainer container = await makeContainer();
        expect(
          container.read(sessionControllerProvider),
          same(container.read(sessionControllerProvider)),
        );
      },
    );

    test(
      'the shipped transport is the real one (WIR-6, INT-02 answered by BEN-1)',
      () async {
        final ProviderContainer container = await makeContainer();
        // Was `isA<UnavailableAuthClient>()` while `R-01` was open. BEN-1 registered the
        // bearer plugin, so the transport exists and the refusing stub is no longer what
        // ships. The assertion is inverted rather than deleted: a silent revert to the
        // stub would otherwise sign every user out with nothing failing.
        expect(container.read(authClientProvider), isA<HttpAuthClient>());
      },
    );

    test('a fresh install has no session, and the router sees that', () async {
      final ProviderContainer container = await makeContainer();
      await container.read(sessionControllerProvider).restore();

      expect(container.read(hasValidSessionProvider), isFalse);
    });

    test(
      'a restored live session makes the router let the user through',
      () async {
        final ProviderContainer container = await makeContainer();
        await container
            .read(sessionControllerProvider)
            .adopt(
              Session(
                accessToken: 'a',
                refreshToken: 'r',
                expiresAt: DateTime.now().add(const Duration(hours: 6)),
                accountReference: 'acct',
              ),
            );

        expect(container.read(hasValidSessionProvider), isTrue);
      },
    );
  });

  group('AUTH1-T20 — biometric unlock is off until asked for (FR-AU-06)', () {
    test('default off on a fresh install', () async {
      final ProviderContainer container = await makeContainer();
      expect(container.read(biometricPreferenceProvider), isFalse);
      expect(container.read(biometricUnlockProvider).isEnabled, isFalse);
    });

    test('a stored preference is honoured, and persists', () async {
      final ProviderContainer container = await makeContainer(<String, Object>{
        BiometricPreference.storageKey: true,
      });
      expect(container.read(biometricPreferenceProvider), isTrue);

      await container
          .read(biometricPreferenceProvider.notifier)
          .set(enabled: false);

      final SharedPreferences prefs = await SharedPreferences.getInstance();
      expect(prefs.getBool(BiometricPreference.storageKey), isFalse);
    });

    test(
      'the preference is not a credential, so it is not in the vault',
      () async {
        final ProviderContainer container = await makeContainer();
        await container
            .read(biometricPreferenceProvider.notifier)
            .set(enabled: true);

        final InMemorySecureStore vault =
            container.read(authSecureStorageProvider) as InMemorySecureStore;
        expect(
          vault.values.keys.where((String k) => k.contains('biometric')),
          isEmpty,
          reason:
              'SEC-02 reserves the vault for tokens; a boolean blurs the boundary',
        );
      },
    );

    test(
      'the shipped authenticator offers nothing, so the toggle stays hidden',
      () async {
        final ProviderContainer container = await makeContainer();
        expect(
          await container.read(biometricUnlockProvider).canBeOffered,
          isFalse,
        );
      },
    );
  });

  group('AUTH1-T22 — the previous user does not shape the next one', () {
    test('onboarding completion and the chosen intent do not survive sign-out', () async {
      // Neither was in the purge. `hasCompletedOnboarding` is set by *signing in* — Google
      // included (`WN-121`) — so it belonged to whoever last used the handset, and with a
      // resume point that had reached the end it sent the next person to Annex A screen
      // 10: "You're all set", for an account they had just signed out of.
      //
      // `IntentStore`'s own doc has always claimed sign-out clears it. It did not.
      final ProviderContainer container = await makeContainer(<String, Object>{
        'onboarding_completed': true,
        'onboarding_intent': 'notarize',
      });

      expect(
        container.read(onboardingStateProvider),
        isTrue,
        reason: 'the fixture must start from the state the defect needed',
      );

      await expectLater(
        container.read(signOutPurgeProvider).run(),
        throwsA(isA<Object>()),
      );

      expect(
        container.read(onboardingStateProvider),
        isFalse,
        reason:
            'the next person arrives at an app that believes their onboarding is done',
      );
      expect(
        container.read(intentStoreProvider).read(),
        isNull,
        reason: "the previous user's intent steers the next one's onboarding",
      );
    });
  });

  group('AUTH1-T23 — nothing the last user read stays in memory', () {
    test('the profile is derived from the session, not fetched once and kept', () {
      // **Two bugs, one cause.** `currentProfile` is `keepAlive`, and it used to fetch
      // unconditionally and keep whatever came back for the life of the process.
      //
      // A read that landed before the token was stored — the router and the shell both
      // touch this during sign-in — got a 401 and cached `null`, so Settings said "Your
      // account" and Home said "Welcome back!" with no name until a pull-to-refresh. And
      // signing out and in as somebody else served the previous user's name and e-mail,
      // because nothing told the cache the account had changed.
      //
      // Watching the session answers both: it flips on sign-in, so the fetch is retried
      // when there is finally a token to send, and on sign-out, so nothing carries over.
      final String source = File(
        'lib/features/settings/presentation/screens/settings_route.dart',
      ).readAsStringSync();

      final int watch = source.indexOf('ref.watch(hasValidSessionProvider)');
      final int fetch = source.indexOf('profileClientProvider');
      expect(
        watch,
        greaterThan(-1),
        reason: 'a cached profile outlives its session',
      );
      expect(
        watch,
        lessThan(fetch),
        reason: 'the session must be checked before the server is asked',
      );
    });

    test('a signed-out container never asks the server who the user is', () async {
      // The other half of the same defect. This provider used to fetch unconditionally and
      // keep whatever came back — so a read that landed before the token was stored got a
      // 401, cached `null`, and left Settings showing "Your account" and Home showing
      // "Welcome back!" with no name until a pull-to-refresh. Deriving it from the session
      // means the fetch happens when there is something to authenticate with.
      final ProviderContainer container = await makeContainer();

      expect(
        await container.read(currentProfileProvider.future),
        isNull,
        reason: 'with no session there is nobody to ask about',
      );
    });

    test('the purge names every in-memory cache, not just the stores', () {
      // A `keepAlive` provider added later that reads user data and is not invalidated
      // here reproduces this bug exactly, on whichever screen reads it.
      final String source = File(
        'lib/core/auth/auth_provider.dart',
      ).readAsStringSync();
      for (final String provider in <String>[
        'currentProfileProvider',
        'documentListControllerProvider',
        'onboardingResumeControllerProvider',
        'invitationContextControllerProvider',
        // NTF-19 row 26: the notification inbox, preferences and pre-prompt answer.
        'notificationCentreProvider',
        'notificationPreferencesControllerProvider',
        'notificationPrePromptStateProvider',
      ]) {
        expect(
          source,
          contains('.invalidate($provider)'),
          reason:
              '$provider holds the last session in memory across a sign-out',
        );
      }
    });

    test('the purge invalidates the caches even while they depend on it (MQA-9)', () async {
      // **Debug builds only, and every device check runs one.** `currentProfile` watches
      // the session, the session controller watches this purge, so the purge is an
      // ancestor of what it invalidates. `Ref.invalidate` asserts against exactly that
      // in `kDebugMode` and throws `CircularDependencyError` before invalidating, so the
      // first line of the step threw, none of the caches were refreshed, and every
      // sign-out ended in "some information couldn't be removed" (Android, 2026-10-23,
      // `[session] purge step 13/13 failed: CircularDependencyError`). Release skips
      // the assert and was unaffected.
      final ProviderContainer container = await makeContainer();
      container.listen(currentProfileProvider, (_, _) {});
      await container.read(currentProfileProvider.future);
      // The last provider the step names: if the step stopped early, it is this one that
      // is never touched. A listened provider that is invalidated rebuilds and notifies.
      int notified = 0;
      container.listen(
        notificationPrePromptStateProvider,
        (_, _) => notified++,
      );
      await container
          .read(notificationPrePromptStateProvider.future)
          .then((_) {}, onError: (Object _) {});
      await Future<void>.delayed(Duration.zero);
      final int before = notified;

      // Throws for the template's secure-storage step, as in AUTH1-T21; `run` rethrows
      // the first failure, so the subject is the effect below, not the error.
      await expectLater(
        container.read(signOutPurgeProvider).run(),
        throwsA(isA<Object>()),
      );

      container.read(notificationPrePromptStateProvider);
      await Future<void>.delayed(Duration.zero);
      expect(
        notified,
        greaterThan(before),
        reason:
            'the last invalidation in the step never ran, so the last account '
            'stays in memory on a debug build',
      );
    });
  });

  group('AUTH1-T21 — sign-out purges across every owner', () {
    test('the purge clears tokens, drafts and the analytics consent', () async {
      final ProviderContainer container = await makeContainer(<String, Object>{
        'analytics_consent': 'granted',
      });
      final InMemorySecureStore vault =
          container.read(authSecureStorageProvider) as InMemorySecureStore;

      await container
          .read(tokenStoreProvider)
          .write(
            Session(
              accessToken: 'a',
              refreshToken: 'r',
              expiresAt: DateTime.now().add(const Duration(hours: 1)),
              accountReference: 'acct',
            ),
          );
      await container.read(draftStoreProvider).save('step', <String, String>{
        'a': '1',
      });
      // NOT-1's drawer: a stored message names a document, and the device token receives
      // this user's notifications on a handset the next person may pick up (FR-NOT-01).
      await container.read(notificationStoreProvider).saveToken('device-token');

      // Completes despite NOT-1's registrar refusing (R-03): retiring the token with the
      // server is best-effort, and reporting a *failed sign-out* to someone whose session
      // is in fact gone would be the worst of both answers.
      //
      // **The failure is expected here and is not the subject.** `run` attempts every step
      // and rethrows the first that failed, and one of them — the template's own sign-out,
      // which deletes its session cookie (`WN-106`) — reaches `flutter_secure_storage`,
      // which has no implementation in a test binding. What this test asserts is that every
      // *other* owner was still purged, which is exactly the guarantee `attempt` exists to
      // provide.
      await expectLater(
        container.read(signOutPurgeProvider).run(),
        throwsA(isA<Object>()),
      );

      expect(vault.values, isEmpty);
      expect(
        await container.read(notificationStoreProvider).readToken(),
        isNull,
        reason:
            'a live push token must not survive sign-out (FR-NOT-01, SEC-05)',
      );
      expect(
        container.read(analyticsConsentControllerProvider),
        AnalyticsConsent.unknown,
        reason:
            'the consent decision is personal state and goes with the account (SEC-05)',
      );
    });
  });
}
