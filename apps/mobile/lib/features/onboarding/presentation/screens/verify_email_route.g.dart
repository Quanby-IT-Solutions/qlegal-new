// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'verify_email_route.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The verification transport for a user who **already has a session**.
///
/// This is the route the merged backend exposes: verifying the address of someone who is
/// signed in. Email signup adopts the session before the user reaches the verification
/// screen, so onboarding now uses the same transport too.

@ProviderFor(emailVerifier)
const emailVerifierProvider = EmailVerifierProvider._();

/// The verification transport for a user who **already has a session**.
///
/// This is the route the merged backend exposes: verifying the address of someone who is
/// signed in. Email signup adopts the session before the user reaches the verification
/// screen, so onboarding now uses the same transport too.

final class EmailVerifierProvider
    extends $FunctionalProvider<EmailVerifier, EmailVerifier, EmailVerifier>
    with $Provider<EmailVerifier> {
  /// The verification transport for a user who **already has a session**.
  ///
  /// This is the route the merged backend exposes: verifying the address of someone who is
  /// signed in. Email signup adopts the session before the user reaches the verification
  /// screen, so onboarding now uses the same transport too.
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

/// ONB-6's transport after account creation.
///
/// Email signup now adopts the session returned by Better Auth before this screen is shown,
/// so the merged backend's session-bound `/email/verification/*` routes are the source of
/// truth. The email is still accepted by the factory because the route state needs it for
/// display and for the "change email" path, but the transport no longer posts it to an
/// anonymous auth plugin route that the merged backend does not expose.

@ProviderFor(onboardingEmailVerifier)
const onboardingEmailVerifierProvider = OnboardingEmailVerifierProvider._();

/// ONB-6's transport after account creation.
///
/// Email signup now adopts the session returned by Better Auth before this screen is shown,
/// so the merged backend's session-bound `/email/verification/*` routes are the source of
/// truth. The email is still accepted by the factory because the route state needs it for
/// display and for the "change email" path, but the transport no longer posts it to an
/// anonymous auth plugin route that the merged backend does not expose.

final class OnboardingEmailVerifierProvider
    extends
        $FunctionalProvider<
          EmailVerifier Function(String email),
          EmailVerifier Function(String email),
          EmailVerifier Function(String email)
        >
    with $Provider<EmailVerifier Function(String email)> {
  /// ONB-6's transport after account creation.
  ///
  /// Email signup now adopts the session returned by Better Auth before this screen is shown,
  /// so the merged backend's session-bound `/email/verification/*` routes are the source of
  /// truth. The email is still accepted by the factory because the route state needs it for
  /// display and for the "change email" path, but the transport no longer posts it to an
  /// anonymous auth plugin route that the merged backend does not expose.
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
    r'820f2f248ca3d43bf04b9e9fd4631d5ab526276e';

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
