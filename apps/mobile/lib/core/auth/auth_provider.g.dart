// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'auth_provider.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The Keychain/Keystore-backed vault session material lives in.
///
/// Its own provider, separate from FND-6's, so the namespace boundary D-02 requires is
/// visible in the wiring rather than only in a comment.

@ProviderFor(authSecureStorage)
final authSecureStorageProvider = AuthSecureStorageProvider._();

/// The Keychain/Keystore-backed vault session material lives in.
///
/// Its own provider, separate from FND-6's, so the namespace boundary D-02 requires is
/// visible in the wiring rather than only in a comment.

final class AuthSecureStorageProvider
    extends
        $FunctionalProvider<
          SecureKeyValueStore,
          SecureKeyValueStore,
          SecureKeyValueStore
        >
    with $Provider<SecureKeyValueStore> {
  /// The Keychain/Keystore-backed vault session material lives in.
  ///
  /// Its own provider, separate from FND-6's, so the namespace boundary D-02 requires is
  /// visible in the wiring rather than only in a comment.
  AuthSecureStorageProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'authSecureStorageProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$authSecureStorageHash();

  @$internal
  @override
  $ProviderElement<SecureKeyValueStore> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  SecureKeyValueStore create(Ref ref) {
    return authSecureStorage(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(SecureKeyValueStore value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<SecureKeyValueStore>(value),
    );
  }
}

String _$authSecureStorageHash() => r'0f798f5f82ecbc1d2fbfcd41eb052d6e6ab7bf64';

/// The only code that touches session material (D-02, SEC-02).

@ProviderFor(tokenStore)
final tokenStoreProvider = TokenStoreProvider._();

/// The only code that touches session material (D-02, SEC-02).

final class TokenStoreProvider
    extends $FunctionalProvider<TokenStore, TokenStore, TokenStore>
    with $Provider<TokenStore> {
  /// The only code that touches session material (D-02, SEC-02).
  TokenStoreProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'tokenStoreProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$tokenStoreHash();

  @$internal
  @override
  $ProviderElement<TokenStore> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  TokenStore create(Ref ref) {
    return tokenStore(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(TokenStore value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<TokenStore>(value),
    );
  }
}

String _$tokenStoreHash() => r'45e0c7c195dce3a7d85d40a2ae2093e8b749cd43';

/// The bearer-token transport.
///
/// **Open item INT-02 / risk R-01: the published `/api/v1` has no bearer path**, so what
/// ships refuses rather than pretending. Overriding this provider is the entire
/// integration surface once the contract in `auth-1-client-interface.md` lands.

@ProviderFor(authClient)
final authClientProvider = AuthClientProvider._();

/// The bearer-token transport.
///
/// **Open item INT-02 / risk R-01: the published `/api/v1` has no bearer path**, so what
/// ships refuses rather than pretending. Overriding this provider is the entire
/// integration surface once the contract in `auth-1-client-interface.md` lands.

final class AuthClientProvider
    extends $FunctionalProvider<AuthClient, AuthClient, AuthClient>
    with $Provider<AuthClient> {
  /// The bearer-token transport.
  ///
  /// **Open item INT-02 / risk R-01: the published `/api/v1` has no bearer path**, so what
  /// ships refuses rather than pretending. Overriding this provider is the entire
  /// integration surface once the contract in `auth-1-client-interface.md` lands.
  AuthClientProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'authClientProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$authClientHash();

  @$internal
  @override
  $ProviderElement<AuthClient> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  AuthClient create(Ref ref) {
    return authClient(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(AuthClient value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<AuthClient>(value),
    );
  }
}

String _$authClientHash() => r'547eea83df8f293505b0905a4ccb9642d52e8028';

/// Everything sign-out removes (FR-AU-05, SEC-05).

@ProviderFor(signOutPurge)
final signOutPurgeProvider = SignOutPurgeProvider._();

/// Everything sign-out removes (FR-AU-05, SEC-05).

final class SignOutPurgeProvider
    extends $FunctionalProvider<SignOutPurge, SignOutPurge, SignOutPurge>
    with $Provider<SignOutPurge> {
  /// Everything sign-out removes (FR-AU-05, SEC-05).
  SignOutPurgeProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'signOutPurgeProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$signOutPurgeHash();

  @$internal
  @override
  $ProviderElement<SignOutPurge> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  SignOutPurge create(Ref ref) {
    return signOutPurge(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(SignOutPurge value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<SignOutPurge>(value),
    );
  }
}

String _$signOutPurgeHash() => r'75579956b74eaf65a0d2ad66c987239453cafa29';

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

@ProviderFor(mfaChallenge)
final mfaChallengeProvider = MfaChallengeProvider._();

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

final class MfaChallengeProvider
    extends
        $FunctionalProvider<
          MfaChallengeNotifier,
          MfaChallengeNotifier,
          MfaChallengeNotifier
        >
    with $Provider<MfaChallengeNotifier> {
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
  MfaChallengeProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'mfaChallengeProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$mfaChallengeHash();

  @$internal
  @override
  $ProviderElement<MfaChallengeNotifier> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  MfaChallengeNotifier create(Ref ref) {
    return mfaChallenge(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(MfaChallengeNotifier value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<MfaChallengeNotifier>(value),
    );
  }
}

String _$mfaChallengeHash() => r'89b32669bccd5620d8199500fae0a4b3264794f5';

@ProviderFor(mfaClient)
final mfaClientProvider = MfaClientProvider._();

final class MfaClientProvider
    extends $FunctionalProvider<MfaClient, MfaClient, MfaClient>
    with $Provider<MfaClient> {
  MfaClientProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'mfaClientProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$mfaClientHash();

  @$internal
  @override
  $ProviderElement<MfaClient> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  MfaClient create(Ref ref) {
    return mfaClient(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(MfaClient value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<MfaClient>(value),
    );
  }
}

String _$mfaClientHash() => r'5eb387ef1b7b2f85e515850b2ccf11ed25c60e1f';

/// AUTH-3's reset-email client (FR-AU-07).
///
/// A **real** implementation, not another refusing seam: `POST /auth/forget-password` is
/// unauthenticated by design — the premise is that the user cannot sign in — so `R-01`,
/// which is about routes needing a session cookie, does not block it.

@ProviderFor(recoveryClient)
final recoveryClientProvider = RecoveryClientProvider._();

/// AUTH-3's reset-email client (FR-AU-07).
///
/// A **real** implementation, not another refusing seam: `POST /auth/forget-password` is
/// unauthenticated by design — the premise is that the user cannot sign in — so `R-01`,
/// which is about routes needing a session cookie, does not block it.

final class RecoveryClientProvider
    extends $FunctionalProvider<RecoveryClient, RecoveryClient, RecoveryClient>
    with $Provider<RecoveryClient> {
  /// AUTH-3's reset-email client (FR-AU-07).
  ///
  /// A **real** implementation, not another refusing seam: `POST /auth/forget-password` is
  /// unauthenticated by design — the premise is that the user cannot sign in — so `R-01`,
  /// which is about routes needing a session cookie, does not block it.
  RecoveryClientProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'recoveryClientProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$recoveryClientHash();

  @$internal
  @override
  $ProviderElement<RecoveryClient> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  RecoveryClient create(Ref ref) {
    return recoveryClient(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(RecoveryClient value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<RecoveryClient>(value),
    );
  }
}

String _$recoveryClientHash() => r'77c1a51c958e8e40a75a710dfdcd5c039ab06407';

/// The single session notifier every guarded route reads (D-02).

@ProviderFor(sessionController)
final sessionControllerProvider = SessionControllerProvider._();

/// The single session notifier every guarded route reads (D-02).

final class SessionControllerProvider
    extends
        $FunctionalProvider<
          SessionController,
          SessionController,
          SessionController
        >
    with $Provider<SessionController> {
  /// The single session notifier every guarded route reads (D-02).
  SessionControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'sessionControllerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$sessionControllerHash();

  @$internal
  @override
  $ProviderElement<SessionController> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  SessionController create(Ref ref) {
    return sessionController(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(SessionController value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<SessionController>(value),
    );
  }
}

String _$sessionControllerHash() => r'08d1f207780d6ef7e795d72f44fa35fa4c1eeacf';

/// The session status, as a value widgets can watch.

@ProviderFor(SessionStatusController)
final sessionStatusControllerProvider = SessionStatusControllerProvider._();

/// The session status, as a value widgets can watch.
final class SessionStatusControllerProvider
    extends $NotifierProvider<SessionStatusController, SessionStatus> {
  /// The session status, as a value widgets can watch.
  SessionStatusControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'sessionStatusControllerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$sessionStatusControllerHash();

  @$internal
  @override
  SessionStatusController create() => SessionStatusController();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(SessionStatus value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<SessionStatus>(value),
    );
  }
}

String _$sessionStatusControllerHash() =>
    r'da219d0c77ec4e2c9fc241040893ae1b3f99ff16';

/// The session status, as a value widgets can watch.

abstract class _$SessionStatusController extends $Notifier<SessionStatus> {
  SessionStatus build();
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref = this.ref as $Ref<SessionStatus, SessionStatus>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<SessionStatus, SessionStatus>,
              SessionStatus,
              Object?,
              Object?
            >;
    return element.handleCreate(ref, build);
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

@ProviderFor(sessionGainedRefresh)
final sessionGainedRefreshProvider = SessionGainedRefreshProvider._();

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

final class SessionGainedRefreshProvider
    extends $FunctionalProvider<void, void, void>
    with $Provider<void> {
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
  SessionGainedRefreshProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'sessionGainedRefreshProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$sessionGainedRefreshHash();

  @$internal
  @override
  $ProviderElement<void> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  void create(Ref ref) {
    return sessionGainedRefresh(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(void value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<void>(value),
    );
  }
}

String _$sessionGainedRefreshHash() =>
    r'a372863f52004195a1cb9c79ed1f8b22c28f1b4b';

/// Runs [checkMfaStatus] whenever a session starts: sign-in by password, Google or emailed
/// code (all pass through `SessionController.adopt`) and a restore at app launch.
///
/// Watched by [App], like [sessionGainedRefresh], for the same reason: a provider nobody
/// listens to is paused. `fireImmediately` covers a session that is already live when this
/// is first built.

@ProviderFor(mfaStatusOnSession)
final mfaStatusOnSessionProvider = MfaStatusOnSessionProvider._();

/// Runs [checkMfaStatus] whenever a session starts: sign-in by password, Google or emailed
/// code (all pass through `SessionController.adopt`) and a restore at app launch.
///
/// Watched by [App], like [sessionGainedRefresh], for the same reason: a provider nobody
/// listens to is paused. `fireImmediately` covers a session that is already live when this
/// is first built.

final class MfaStatusOnSessionProvider
    extends $FunctionalProvider<void, void, void>
    with $Provider<void> {
  /// Runs [checkMfaStatus] whenever a session starts: sign-in by password, Google or emailed
  /// code (all pass through `SessionController.adopt`) and a restore at app launch.
  ///
  /// Watched by [App], like [sessionGainedRefresh], for the same reason: a provider nobody
  /// listens to is paused. `fireImmediately` covers a session that is already live when this
  /// is first built.
  MfaStatusOnSessionProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'mfaStatusOnSessionProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$mfaStatusOnSessionHash();

  @$internal
  @override
  $ProviderElement<void> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  void create(Ref ref) {
    return mfaStatusOnSession(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(void value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<void>(value),
    );
  }
}

String _$mfaStatusOnSessionHash() =>
    r'a699e5b429a863818362d9b8a883a145e1e34430';

@ProviderFor(hasValidSession)
final hasValidSessionProvider = HasValidSessionProvider._();

final class HasValidSessionProvider
    extends $FunctionalProvider<bool, bool, bool>
    with $Provider<bool> {
  HasValidSessionProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'hasValidSessionProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$hasValidSessionHash();

  @$internal
  @override
  $ProviderElement<bool> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  bool create(Ref ref) {
    return hasValidSession(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(bool value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<bool>(value),
    );
  }
}

String _$hasValidSessionHash() => r'a9447a9b3f147b604b320919f71806c96ce74cb4';

/// The platform biometric call. Unimplemented until a plugin is chosen (FR-AU-06).
/// Google identity (WIR-26).
///
/// **Bound to the refusing implementation when the build is not configured**, which is the
/// same condition under which the sign-in control is not drawn. The two are kept in step by
/// reading one flag rather than two.

@ProviderFor(googleIdentityProvider)
final googleIdentityProviderProvider = GoogleIdentityProviderProvider._();

/// The platform biometric call. Unimplemented until a plugin is chosen (FR-AU-06).
/// Google identity (WIR-26).
///
/// **Bound to the refusing implementation when the build is not configured**, which is the
/// same condition under which the sign-in control is not drawn. The two are kept in step by
/// reading one flag rather than two.

final class GoogleIdentityProviderProvider
    extends
        $FunctionalProvider<
          GoogleIdentityProvider,
          GoogleIdentityProvider,
          GoogleIdentityProvider
        >
    with $Provider<GoogleIdentityProvider> {
  /// The platform biometric call. Unimplemented until a plugin is chosen (FR-AU-06).
  /// Google identity (WIR-26).
  ///
  /// **Bound to the refusing implementation when the build is not configured**, which is the
  /// same condition under which the sign-in control is not drawn. The two are kept in step by
  /// reading one flag rather than two.
  GoogleIdentityProviderProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'googleIdentityProviderProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$googleIdentityProviderHash();

  @$internal
  @override
  $ProviderElement<GoogleIdentityProvider> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  GoogleIdentityProvider create(Ref ref) {
    return googleIdentityProvider(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(GoogleIdentityProvider value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<GoogleIdentityProvider>(value),
    );
  }
}

String _$googleIdentityProviderHash() =>
    r'858e142e97735e7f2a813d464219c543c460975f';

/// Sign in with Apple (App Store Guideline 4.8). Bound to the refusing implementation
/// wherever the control is not drawn, by reading the same flag.

@ProviderFor(appleSignIn)
final appleSignInProvider = AppleSignInProvider._();

/// Sign in with Apple (App Store Guideline 4.8). Bound to the refusing implementation
/// wherever the control is not drawn, by reading the same flag.

final class AppleSignInProvider
    extends $FunctionalProvider<AppleSignIn, AppleSignIn, AppleSignIn>
    with $Provider<AppleSignIn> {
  /// Sign in with Apple (App Store Guideline 4.8). Bound to the refusing implementation
  /// wherever the control is not drawn, by reading the same flag.
  AppleSignInProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'appleSignInProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$appleSignInHash();

  @$internal
  @override
  $ProviderElement<AppleSignIn> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  AppleSignIn create(Ref ref) {
    return appleSignIn(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(AppleSignIn value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<AppleSignIn>(value),
    );
  }
}

String _$appleSignInHash() => r'8a3be2469110e89bcd40dd045ca3b713ed8ca10e';

@ProviderFor(biometricAuthenticator)
final biometricAuthenticatorProvider = BiometricAuthenticatorProvider._();

final class BiometricAuthenticatorProvider
    extends
        $FunctionalProvider<
          BiometricAuthenticator,
          BiometricAuthenticator,
          BiometricAuthenticator
        >
    with $Provider<BiometricAuthenticator> {
  BiometricAuthenticatorProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'biometricAuthenticatorProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$biometricAuthenticatorHash();

  @$internal
  @override
  $ProviderElement<BiometricAuthenticator> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  BiometricAuthenticator create(Ref ref) {
    return biometricAuthenticator(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(BiometricAuthenticator value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<BiometricAuthenticator>(value),
    );
  }
}

String _$biometricAuthenticatorHash() =>
    r'70960c6456bf3607773c953b852d1664e8e97ee0';

/// The user's biometric-unlock preference. **Default off** (FR-AU-06). SET-1 surfaces it.

@ProviderFor(BiometricPreference)
final biometricPreferenceProvider = BiometricPreferenceProvider._();

/// The user's biometric-unlock preference. **Default off** (FR-AU-06). SET-1 surfaces it.
final class BiometricPreferenceProvider
    extends $NotifierProvider<BiometricPreference, bool> {
  /// The user's biometric-unlock preference. **Default off** (FR-AU-06). SET-1 surfaces it.
  BiometricPreferenceProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'biometricPreferenceProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$biometricPreferenceHash();

  @$internal
  @override
  BiometricPreference create() => BiometricPreference();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(bool value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<bool>(value),
    );
  }
}

String _$biometricPreferenceHash() =>
    r'40dabc78cafdcc894b6935b47afd35f56f8b20bc';

/// The user's biometric-unlock preference. **Default off** (FR-AU-06). SET-1 surfaces it.

abstract class _$BiometricPreference extends $Notifier<bool> {
  bool build();
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref = this.ref as $Ref<bool, bool>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<bool, bool>,
              bool,
              Object?,
              Object?
            >;
    return element.handleCreate(ref, build);
  }
}

/// Biometric unlock, configured from the preference.
///
/// The preference is a *preference*, not a credential, so it lives in shared preferences
/// rather than the Keychain — SEC-02 reserves the vault for tokens, and putting a boolean
/// there would blur a boundary worth keeping sharp.

@ProviderFor(biometricUnlock)
final biometricUnlockProvider = BiometricUnlockProvider._();

/// Biometric unlock, configured from the preference.
///
/// The preference is a *preference*, not a credential, so it lives in shared preferences
/// rather than the Keychain — SEC-02 reserves the vault for tokens, and putting a boolean
/// there would blur a boundary worth keeping sharp.

final class BiometricUnlockProvider
    extends
        $FunctionalProvider<BiometricUnlock, BiometricUnlock, BiometricUnlock>
    with $Provider<BiometricUnlock> {
  /// Biometric unlock, configured from the preference.
  ///
  /// The preference is a *preference*, not a credential, so it lives in shared preferences
  /// rather than the Keychain — SEC-02 reserves the vault for tokens, and putting a boolean
  /// there would blur a boundary worth keeping sharp.
  BiometricUnlockProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'biometricUnlockProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$biometricUnlockHash();

  @$internal
  @override
  $ProviderElement<BiometricUnlock> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  BiometricUnlock create(Ref ref) {
    return biometricUnlock(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(BiometricUnlock value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<BiometricUnlock>(value),
    );
  }
}

String _$biometricUnlockHash() => r'db49d83026d25d90ff4f74097493b91d1b8d00a8';
