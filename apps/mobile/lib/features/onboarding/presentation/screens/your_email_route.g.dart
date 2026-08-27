// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'your_email_route.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The registrar. Refuses until AUTH-1's transport lands (`R-01`) — see [EmailRegistrar].

@ProviderFor(emailRegistrar)
const emailRegistrarProvider = EmailRegistrarProvider._();

/// The registrar. Refuses until AUTH-1's transport lands (`R-01`) — see [EmailRegistrar].

final class EmailRegistrarProvider
    extends $FunctionalProvider<EmailRegistrar, EmailRegistrar, EmailRegistrar>
    with $Provider<EmailRegistrar> {
  /// The registrar. Refuses until AUTH-1's transport lands (`R-01`) — see [EmailRegistrar].
  const EmailRegistrarProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'emailRegistrarProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$emailRegistrarHash();

  @$internal
  @override
  $ProviderElement<EmailRegistrar> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  EmailRegistrar create(Ref ref) {
    return emailRegistrar(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(EmailRegistrar value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<EmailRegistrar>(value),
    );
  }
}

String _$emailRegistrarHash() => r'cc91129fcab8a320f27aa4d0108a5df1afd5338e';
