// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'verify_email_route.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The verification transport. Refuses until AUTH-1's lands (`R-01`).

@ProviderFor(emailVerifier)
const emailVerifierProvider = EmailVerifierProvider._();

/// The verification transport. Refuses until AUTH-1's lands (`R-01`).

final class EmailVerifierProvider
    extends $FunctionalProvider<EmailVerifier, EmailVerifier, EmailVerifier>
    with $Provider<EmailVerifier> {
  /// The verification transport. Refuses until AUTH-1's lands (`R-01`).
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
