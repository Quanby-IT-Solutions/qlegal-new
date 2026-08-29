// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'verify_email_route.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The verification transport for a user who **already has a session**.
///
/// Kept because it is the web app's case and the one the backend's own
/// `/email/verification/*` routes were written for: verifying the address of someone who is
/// signed in. Onboarding is not that case — see [onboardingEmailVerifier].

@ProviderFor(emailVerifier)
const emailVerifierProvider = EmailVerifierProvider._();

/// The verification transport for a user who **already has a session**.
///
/// Kept because it is the web app's case and the one the backend's own
/// `/email/verification/*` routes were written for: verifying the address of someone who is
/// signed in. Onboarding is not that case — see [onboardingEmailVerifier].

final class EmailVerifierProvider
    extends $FunctionalProvider<EmailVerifier, EmailVerifier, EmailVerifier>
    with $Provider<EmailVerifier> {
  /// The verification transport for a user who **already has a session**.
  ///
  /// Kept because it is the web app's case and the one the backend's own
  /// `/email/verification/*` routes were written for: verifying the address of someone who is
  /// signed in. Onboarding is not that case — see [onboardingEmailVerifier].
  const EmailVerifierProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'emailVerifierProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$emailVerifierHash();

  @$internal
  @override
  $ProviderElement<EmailVerifier> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  EmailVerifier create(Ref ref) {
    return emailVerifier(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(EmailVerifier value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<EmailVerifier>(value),
    );
  }
}

String _$emailVerifierHash() => r'92c4c960ae9cc50d87a54b99e87db21e30d30395';

/// ONB-6's transport, bound to the address ONB-5 stored (BEN-6, `WN-088`).
///
/// **A factory rather than a plain provider** because the address is the one thing this
/// transport cannot look up: the user has no session, so there is no server-side "current
/// user" whose email could be read. It arrives from FND-6's draft store, which is also what
/// makes AC 6's resume-after-force-close work.

@ProviderFor(onboardingEmailVerifier)
const onboardingEmailVerifierProvider = OnboardingEmailVerifierProvider._();

/// ONB-6's transport, bound to the address ONB-5 stored (BEN-6, `WN-088`).
///
/// **A factory rather than a plain provider** because the address is the one thing this
/// transport cannot look up: the user has no session, so there is no server-side "current
/// user" whose email could be read. It arrives from FND-6's draft store, which is also what
/// makes AC 6's resume-after-force-close work.

final class OnboardingEmailVerifierProvider
    extends
        $FunctionalProvider<
          EmailVerifier Function(String email),
          EmailVerifier Function(String email),
          EmailVerifier Function(String email)
        >
    with $Provider<EmailVerifier Function(String email)> {
  /// ONB-6's transport, bound to the address ONB-5 stored (BEN-6, `WN-088`).
  ///
  /// **A factory rather than a plain provider** because the address is the one thing this
  /// transport cannot look up: the user has no session, so there is no server-side "current
  /// user" whose email could be read. It arrives from FND-6's draft store, which is also what
  /// makes AC 6's resume-after-force-close work.
  const OnboardingEmailVerifierProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'onboardingEmailVerifierProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$onboardingEmailVerifierHash();

  @$internal
  @override
  $ProviderElement<EmailVerifier Function(String email)> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  EmailVerifier Function(String email) create(Ref ref) {
    return onboardingEmailVerifier(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(EmailVerifier Function(String email) value) {
    return $ProviderOverride(
      origin: this,
      providerOverride:
          $SyncValueProvider<EmailVerifier Function(String email)>(value),
    );
  }
}

String _$onboardingEmailVerifierHash() =>
    r'9ca0e70b5944ad4185baa67440757b78ad17c164';

/// Opens the device's mail app.
///
/// `mailto:` with no recipient is what asks the platform for "the mail app" without
/// composing anything. Injected as a provider so the intent is assertable in a test and
/// swappable if a better platform affordance appears.

@ProviderFor(openEmailApp)
const openEmailAppProvider = OpenEmailAppProvider._();

/// Opens the device's mail app.
///
/// `mailto:` with no recipient is what asks the platform for "the mail app" without
/// composing anything. Injected as a provider so the intent is assertable in a test and
/// swappable if a better platform affordance appears.

final class OpenEmailAppProvider
    extends
        $FunctionalProvider<
          Future<void> Function(),
          Future<void> Function(),
          Future<void> Function()
        >
    with $Provider<Future<void> Function()> {
  /// Opens the device's mail app.
  ///
  /// `mailto:` with no recipient is what asks the platform for "the mail app" without
  /// composing anything. Injected as a provider so the intent is assertable in a test and
  /// swappable if a better platform affordance appears.
  const OpenEmailAppProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'openEmailAppProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$openEmailAppHash();

  @$internal
  @override
  $ProviderElement<Future<void> Function()> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  Future<void> Function() create(Ref ref) {
    return openEmailApp(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(Future<void> Function() value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<Future<void> Function()>(value),
    );
  }
}

String _$openEmailAppHash() => r'8502b1b9bb31dfbafca308380753bbb7508a14ae';
