import 'dart:async';

import 'package:mobile/core/auth/mfa.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/services/storage/secure_storage_service.dart';
import 'package:mobile/core/auth/apple_identity.dart';
import 'package:mobile/core/auth/apple_sign_in.dart';
import 'package:mobile/core/auth/auth_client.dart';
import 'package:mobile/core/auth/biometric_unlock.dart';
import 'package:mobile/core/auth/device_biometric_unlock.dart';
import 'package:mobile/core/auth/google_identity.dart';
import 'package:mobile/core/auth/http_auth_client.dart';
import 'package:mobile/core/auth/http_mfa_client.dart';
import 'package:mobile/core/auth/local_data_owner.dart';
import 'package:mobile/core/auth/mfa_challenge.dart';
import 'package:mobile/core/auth/mfa_client.dart';
import 'package:mobile/core/auth/recovery_client.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/core/auth/session_controller.dart';
import 'package:mobile/core/auth/sign_out_purge.dart';
import 'package:mobile/core/auth/token_store.dart';
import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/features/auth/presentation/providers/auth_provider.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/delivery/presentation/screens/delivery_route.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/onboarding/presentation/providers/intent_provider.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/features/onboarding/presentation/providers/resume_provider.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

part 'auth_provider.g.dart';

/// The Keychain/Keystore-backed vault session material lives in.
///
/// Its own provider, separate from FND-6's, so the namespace boundary D-02 requires is
/// visible in the wiring rather than only in a comment.
@Riverpod(keepAlive: true)
SecureKeyValueStore authSecureStorage(Ref ref) =>
    const FlutterSecureKeyValueStore(qSecureStorage);

/// The session store, for callers that exist **before** the container does.
///
/// `createDio` needs to read the session to attach it as a bearer token (`WN-109`), and it
/// is built in `main` before the provider graph exists. Exposed from here rather than
/// constructed there because this file is one of the audited doors to the vault, and SEC-02
/// is only auditable while those stay few.
TokenStore createTokenStore() =>
    const TokenStore(FlutterSecureKeyValueStore(qSecureStorage));

/// The only code that touches session material (D-02, SEC-02).
@Riverpod(keepAlive: true)
TokenStore tokenStore(Ref ref) =>
    TokenStore(ref.watch(authSecureStorageProvider));

/// The bearer-token transport.
///
/// **Open item INT-02 / risk R-01: the published `/api/v1` has no bearer path**, so what
/// ships refuses rather than pretending. Overriding this provider is the entire
/// integration surface once the contract in `auth-1-client-interface.md` lands.
@Riverpod(keepAlive: true)
AuthClient authClient(Ref ref) =>
    // WIR-6 — a real transport, reachable because BEN-1 registered the bearer plugin.
    HttpAuthClient(ref.watch(dioProvider));

/// Everything sign-out removes (FR-AU-05, SEC-05).
@Riverpod(keepAlive: true)
SignOutPurge signOutPurge(Ref ref) => SignOutPurge(
  tokens: ref.watch(tokenStoreProvider),
  drafts: ref.watch(draftStoreProvider),
  extraPurges: <Future<void> Function()>[
    // **Whether this device has finished onboarding is a fact about a person, not about
    // the handset** (SEC-05, FR-AU-05). It was set by whoever last signed in — Google
    // sign-in sets it too (`WN-121`) — and it survived them, so the next user arrived at
    // an app that believed their onboarding was already done. Combined with a resume point
    // that had reached the end, that is how a signed-out user tapping sign-up was shown
    // "You're all set" for an account they had just left.
    () => ref.read(onboardingStateProvider.notifier).resetOnboarding(),
    // ONB-3's chosen intent. Its own doc has always said it is cleared on sign-out
    // ("sign-out (SEC-05), and starting onboarding over") — it simply was not in this
    // list, so the next person's onboarding was steered by the last person's choice.
    () => ref.read(onboardingIntentControllerProvider.notifier).clear(),
    // OBS-1's consent decision is personal state, so it goes with the account (SEC-05).
    () => ref.read(analyticsConsentControllerProvider.notifier).clear(),
    // ONB-11's resume state — the furthest step, the invitation reference and any
    // interrupted action. A user who signs out on a shared handset must not leave the
    // next person a route back into a half-finished verification, and the invitation
    // reference is a capability to somebody else's document (SEC-05, FR-AU-05).
    //
    // **Sign-out only, and that is a known gap** (`QA-HOME-1` F2). It is written before a
    // session exists — an invitation is opened, and a resume point recorded, on the way
    // *into* sign-up — so clearing it when a new account is adopted would drop the
    // invitation of the very user being signed up. Covering it needs the invitation to be
    // re-associated rather than discarded, which is a decision, not a repair.
    () => ref.read(onboardingProgressStoreProvider).clearAll(),
    // **The template's leftover credential** (`WN-106`, `WN-107`).
    //
    // Sign-in goes through AUTH-1 now, so nothing creates this any more and the router no
    // longer reads it. It stays because an install that signed in before that change still
    // has the cookie on the device, and SEC-05 does not care which version of the app put
    // a credential there.
    //
    // **Its own `signOut`, not an invalidate.** The template authenticates with a session
    // cookie: invalidating only re-runs `get-session`, which presents the cookie and is
    // told the session is fine. `signOut` is what deletes it.
    () => ref.read(authStateProvider.notifier).signOut(),
    // **Clearing the store is only half of it.** Every entry above empties a vault, a
    // cache or a preference — and four `keepAlive` providers go on holding what they read
    // from those stores in memory for the life of the process. Signing out and back in as
    // somebody else left them intact, so the app greeted the new user by the old one's
    // name and e-mail, which is what surfaced this.
    //
    // Invalidated last of this list, so each rebuilds against storage that is already
    // empty rather than re-reading what the steps above are still clearing.
    () async {
      // ONB-11's resume point, and the invitation — which is a capability to somebody
      // else's document (SEC-05, FR-AU-05), so it must not outlive the session that
      // carried it. Here rather than below because the store it reads is cleared here.
      ref.invalidate(onboardingResumeControllerProvider);
      ref.invalidate(invitationContextControllerProvider);
    },
  ],
  // **Also cleared whenever a *different* account signs in** (`QA-HOME-1` F2). Sign-out was
  // the only event anything watched, so an expired session, an account switch on a shared
  // handset, or a tap on Sign Up from the sign-in screen all reached a new account with the
  // previous one's documents still on the device. Everything in this list is state the
  // server issued for one account, so it can be cleared at the moment another one is
  // adopted without destroying anything the arriving user has typed.
  accountDataPurges: <Future<void> Function()>[
    // DOC-2's cached list. Titles and reference numbers name what a person is selling and
    // to whom, so it goes with the account (SEC-05, FR-AU-05) — and on a shared handset
    // the next user must not read the last one's documents. This is the list the finding
    // caught on screen: `DocumentListController.build` answers from the cache before any
    // request goes out, so it is what a brand-new account sees first.
    // MQA-6 F1's saved documents: each record holds a sealed PDF's password, and the
    // files it names are notarized deeds. Records and files both go (SEC-05), as DEL-1's
    // store does below. **Before the list cache:** its prefix sits inside `documents_`,
    // so the list's clear would take these records first and leave the files unnamed.
    () => ref.read(savedDocumentStoreProvider).clearAll(),
    () => ref.read(documentListCacheProvider).clearAll(),
    // Home's kept greeting (MQA-3, 2026-10-30): a person's name, so it goes with the
    // account like the list above, and the next user of a shared handset is not greeted
    // as the last one.
    () => ref.read(greetingNameCacheProvider).clear(),
    // NOT-1's push registration and stored messages (FR-NOT-01, FR-AU-05). The device
    // token is retired with the backend *and* deleted locally; a live token surviving
    // means the next user of a shared handset receives the last one's notifications, and
    // the stored messages name their documents. Its own `deregister` swallows a failed
    // server call and clears the local drawer regardless, so it cannot fail a sign-in.
    () => ref.read(pushRegistrationProvider.notifier).deregister(),
    // DEL-1's delivered documents and, critically, the downloaded **files** (SEC-05,
    // FR-DEL-05). A notarized deed left on a shared handset is the single most sensitive
    // artefact this app produces; the store deletes the files as well as their records,
    // because a purge that clears an index and leaves the PDFs is a purge in name only.
    () => ref.read(deliveryStoreProvider).clear(),
    // The kept-alive providers holding the two surfaces the finding names, invalidated
    // after the storage they read has been emptied.
    //
    // **Through the container, not this provider's `ref`** (MQA-9). These depend on the
    // session, which depends on this purge, so `ref.invalidate` reads as a circular
    // dependency and, in debug builds only, throws before invalidating: nothing below
    // ran and every sign-out reported "some information couldn't be removed". Release
    // `ref.invalidate` is exactly `container.invalidate`, so this changes debug only.
    () async {
      final ProviderContainer container = ref.container;
      // SET-1's account card and NAV-1's greeting. The reported symptom of `QA-AUTH-2`.
      container.invalidate(currentProfileProvider);
      container.invalidate(cachedGreetingProvider);
      // DOC-2's list. The cache is cleared above; without this the previous user's titles
      // and reference numbers stay on screen until a fetch happens to replace them.
      container.invalidate(documentListControllerProvider);
      // NOT-1's inbox, preferences and pre-prompt answer (found on the NTF-19 device
      // pass, row 26). `deregister` empties their drawer above, but all three are kept
      // alive, so the next account saw the last one's notifications (read state and all)
      // until the app was restarted; NTF-10's badge put that inbox on every tab.
      container.invalidate(notificationCentreProvider);
      container.invalidate(notificationPreferencesControllerProvider);
      container.invalidate(notificationPrePromptStateProvider);
    },
  ],
);

/// AUTH-2's MFA endpoints. Refuses until the native client can authenticate (`R-01`).
///
/// The backend half exists — `/email/mfa/{status,request,verify,preference}` are all
/// published and implemented, contrary to the ticket's technical note (`WN-038`) — so
/// wiring this is one class rather than a negotiation.
/// The pending MFA challenge (WIR-7).
///
/// One notifier for the whole app: the interceptor raises on it, the router redirects on it,
/// and the OTP screen resolves it. Kept alive because the interceptor holds it for the life
/// of the HTTP client, and a challenge that was disposed between the 403 and the redirect
/// would be a code prompt that never appears.
@Riverpod(keepAlive: true)
MfaChallengeNotifier mfaChallenge(Ref ref) => MfaChallengeNotifier();

@Riverpod(keepAlive: true)
MfaClient mfaClient(Ref ref) =>
    // WIR-7 — the four routes were always published and implemented (`WN-038`); what was
    // missing was a client, and before BEN-1 it could not have authenticated anyway.
    HttpMfaClient(ref.watch(dioProvider));

/// AUTH-3's reset-email client (FR-AU-07).
///
/// A **real** implementation, not another refusing seam: `POST /auth/forget-password` is
/// unauthenticated by design — the premise is that the user cannot sign in — so `R-01`,
/// which is about routes needing a session cookie, does not block it.
@Riverpod(keepAlive: true)
RecoveryClient recoveryClient(Ref ref) =>
    HttpRecoveryClient(ref.watch(dioProvider));

/// The single session notifier every guarded route reads (D-02).
@Riverpod(keepAlive: true)
SessionController sessionController(Ref ref) {
  final SessionController controller = SessionController(
    store: ref.watch(tokenStoreProvider),
    client: ref.watch(authClientProvider),
    purge: ref.watch(signOutPurgeProvider),
    // Its own drawer in the same vault, on purpose: `expire` clears the `auth_` namespace
    // and the marker has to outlive an expired session. See [LocalDataOwner].
    owner: LocalDataOwner(ref.watch(authSecureStorageProvider)),
  );
  ref.onDispose(controller.dispose);
  return controller;
}

/// The session status, as a value widgets can watch.
@Riverpod(keepAlive: true)
class SessionStatusController extends _$SessionStatusController {
  @override
  SessionStatus build() {
    final SessionController controller = ref.watch(sessionControllerProvider);
    void listener() => state = controller.status;
    controller.addListener(listener);
    ref.onDispose(() => controller.removeListener(listener));
    return controller.status;
  }
}

/// FR-AU-01, as a single predicate for the router to redirect on.
/// The sign-in half of [signOutPurge] (WIR-7, found by `QA-AUTH-2`).
///
/// `SignOutPurge` clears the user-scoped providers on the way out. Nothing refreshed them
/// on the way back in, and both are kept alive, so a session that expired, was signed in
/// again and returned to Home was still showing the previous session's answers: no request
/// went to the server, a challenge that should have been raised on arrival never was, and
/// on a shared handset the previous holder's name and rows stood until something refreshed.
///
/// Listens for the session going from absent to present. A cold start that restores a
/// session fires it too, against providers nothing has built yet, which costs nothing.
/// Watched by [App], and it has to be watched rather than read: a provider nobody listens
/// to is paused, and a paused provider's own `ref.listen` hears nothing.
@Riverpod(keepAlive: true)
void sessionGainedRefresh(Ref ref) {
  ref.listen<bool>(hasValidSessionProvider, (bool? was, bool now) {
    if (now && was == false) {
      ref.invalidate(currentProfileProvider);
      ref.invalidate(documentListControllerProvider);
      ref.invalidate(notificationCentreProvider);
      ref.invalidate(notificationPreferencesControllerProvider);
      ref.invalidate(notificationPrePromptStateProvider);
    }
  });
}

/// Asks the server whether this session still owes an MFA code, and raises the challenge
/// if it does (the web's `navigateToMfa`).
///
/// **The server never sends a machine code on the MFA 403.** It marks every new session of
/// an MFA-enabled user as unverified, emails the code itself, and answers guarded routes
/// with a plain `403 {"message":"MFA required"}`, so the interceptor in
/// `MfaChallengeInterceptor` has nothing to match and the user would land on Home with
/// every list reading "offline". `GET /email/mfa/status` is not guarded and reads
/// `enabled: true, mfaVerified: false` on exactly such a session.
///
/// Fail open, as the web does: an unreadable status continues into the app, because the
/// 403 interceptor and the server guard still stand behind it.
Future<void> checkMfaStatus(Ref ref) async {
  try {
    final MfaStatus status = await ref.read(mfaClientProvider).status();
    if (status.requiresChallenge) {
      ref.read(mfaChallengeProvider).raise(AppRoutes.home);
    }
  } on Object {
    // Status unread: MFA defaults to off for this check.
  }
}

/// Runs [checkMfaStatus] whenever a session starts: sign-in by password, Google or emailed
/// code (all pass through `SessionController.adopt`) and a restore at app launch.
///
/// Watched by [App], like [sessionGainedRefresh], for the same reason: a provider nobody
/// listens to is paused. `fireImmediately` covers a session that is already live when this
/// is first built.
@Riverpod(keepAlive: true)
void mfaStatusOnSession(Ref ref) {
  ref.listen<bool>(hasValidSessionProvider, (bool? was, bool now) {
    if (now && was != true) unawaited(checkMfaStatus(ref));
  }, fireImmediately: true);
}

@riverpod
bool hasValidSession(Ref ref) {
  final SessionStatus status = ref.watch(sessionStatusControllerProvider);
  return status == SessionStatus.active || status == SessionStatus.expiring;
}

/// The platform biometric call. Unimplemented until a plugin is chosen (FR-AU-06).
/// Google identity (WIR-26).
///
/// **Bound to the refusing implementation when the build is not configured**, which is the
/// same condition under which the sign-in control is not drawn. The two are kept in step by
/// reading one flag rather than two.
@Riverpod(keepAlive: true)
GoogleIdentityProvider googleIdentityProvider(Ref ref) =>
    AppConfig.isGoogleSignInConfigured
    ? PlatformGoogleIdentityProvider()
    : const UnavailableGoogleIdentityProvider();

/// Sign in with Apple (App Store Guideline 4.8). Bound to the refusing implementation
/// wherever the control is not drawn, by reading the same flag.
@Riverpod(keepAlive: true)
AppleSignIn appleSignIn(Ref ref) => AppleSignIn(
  identity: AppConfig.isAppleSignInOffered
      ? const PlatformAppleIdentityProvider()
      : const UnavailableAppleIdentityProvider(),
  authClient: ref.watch(authClientProvider),
  session: ref.watch(sessionControllerProvider),
);

@Riverpod(keepAlive: true)
BiometricAuthenticator biometricAuthenticator(Ref ref) =>
    DeviceBiometricAuthenticator();

/// The user's biometric-unlock preference. **Default off** (FR-AU-06). SET-1 surfaces it.
@Riverpod(keepAlive: true)
class BiometricPreference extends _$BiometricPreference {
  static const String storageKey = 'auth_biometric_unlock';

  @override
  bool build() =>
      ref.watch(sharedPreferencesProvider).getBool(storageKey) ?? false;

  Future<void> set({required bool enabled}) async {
    await ref.read(sharedPreferencesProvider).setBool(storageKey, enabled);
    state = enabled;
  }
}

/// Biometric unlock, configured from the preference.
///
/// The preference is a *preference*, not a credential, so it lives in shared preferences
/// rather than the Keychain — SEC-02 reserves the vault for tokens, and putting a boolean
/// there would blur a boundary worth keeping sharp.
@riverpod
BiometricUnlock biometricUnlock(Ref ref) => BiometricUnlock(
  authenticator: ref.watch(biometricAuthenticatorProvider),
  isEnabled: ref.watch(biometricPreferenceProvider),
);
