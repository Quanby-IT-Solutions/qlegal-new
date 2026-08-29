import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/auth/auth_client.dart';
import 'package:mobile/core/auth/biometric_unlock.dart';
import 'package:mobile/core/auth/google_identity.dart';
import 'package:mobile/core/auth/http_auth_client.dart';
import 'package:mobile/core/auth/http_mfa_client.dart';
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
import 'package:mobile/features/onboarding/presentation/providers/resume_provider.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';

part 'auth_provider.g.dart';

/// The Keychain/Keystore-backed vault session material lives in.
///
/// Its own provider, separate from FND-6's, so the namespace boundary D-02 requires is
/// visible in the wiring rather than only in a comment.
@Riverpod(keepAlive: true)
SecureKeyValueStore authSecureStorage(Ref ref) =>
    const FlutterSecureKeyValueStore(FlutterSecureStorage());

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
    // OBS-1's consent decision is personal state, so it goes with the account (SEC-05).
    () => ref.read(analyticsConsentControllerProvider.notifier).clear(),
    // ONB-11's resume state — the furthest step, the invitation reference and any
    // interrupted action. A user who signs out on a shared handset must not leave the
    // next person a route back into a half-finished verification, and the invitation
    // reference is a capability to somebody else's document (SEC-05, FR-AU-05).
    () => ref.read(onboardingProgressStoreProvider).clearAll(),
    // DOC-2's cached list. Titles and reference numbers name what a person is selling and
    // to whom, so it goes with the account (SEC-05, FR-AU-05) — and on a shared handset
    // the next user must not read the last one's documents.
    () => ref.read(documentListCacheProvider).clearAll(),
    // NOT-1's push registration and stored messages (FR-NOT-01, FR-AU-05). The device
    // token is retired with the backend *and* deleted locally; a live token surviving
    // sign-out means the next user of a shared handset receives the last one's
    // notifications, and the stored messages name their documents.
    () => ref.read(pushRegistrationProvider.notifier).deregister(),
    // DEL-1's delivered documents and, critically, the downloaded **files** (SEC-05,
    // FR-DEL-05). A notarized deed left on a shared handset after sign-out is the
    // single most sensitive artefact this app produces; the store deletes the files as
    // well as their records, because a purge that clears an index and leaves the PDFs
    // is a purge in name only.
    () => ref.read(deliveryStoreProvider).clear(),
    // **The template's own sign-out, not merely its state** (`WN-106`).
    //
    // `AuthState` is `keepAlive` and builds once from a network `get-session`, so nothing
    // cleared it and — since `WN-094` made the router treat *either* source of truth as
    // signed in — `isAuthenticated` stayed true and the user stayed where they were.
    //
    // **Invalidating it was not enough, and that is the part worth remembering.** The
    // template authenticates with a **session cookie**, held in this process's jar and in
    // storage. Invalidating only re-runs `get-session`, which presents that cookie and is
    // told the session is perfectly good — so the flag came back `true` and sign-out
    // appeared to do nothing for a second time. Its own `signOut` is what posts to the
    // server and deletes the token *and* the cookie, and sets the state to null in a
    // `finally` so a failed request cannot leave the user signed in.
    //
    // Ordered last so the request still has the cookie it needs to be honoured.
    () => ref.read(authStateProvider.notifier).signOut(),
  ],
);

/// AUTH-2's MFA endpoints. Refuses until the native client can authenticate (`R-01`).
///
/// The backend half exists — `/email/mfa/{status,request,verify,preference}` are all
/// published and implemented, contrary to the ticket's technical note (`WN-038`) — so
/// wiring this is one class rather than a negotiation.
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

@Riverpod(keepAlive: true)
BiometricAuthenticator biometricAuthenticator(Ref ref) =>
    const UnavailableBiometricAuthenticator();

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
