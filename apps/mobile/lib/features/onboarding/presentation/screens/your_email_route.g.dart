// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'your_email_route.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The registrar, against BEN-6's route (`WN-088`).
///
/// This was the last refusing seam on the critical path: it returned `FailureKind.unknown`
/// for every address, so no user had ever reached Annex A screen 6.

@ProviderFor(emailRegistrar)
const emailRegistrarProvider = EmailRegistrarProvider._();

/// The registrar, against BEN-6's route (`WN-088`).
///
/// This was the last refusing seam on the critical path: it returned `FailureKind.unknown`
/// for every address, so no user had ever reached Annex A screen 6.

final class EmailRegistrarProvider
    extends $FunctionalProvider<EmailRegistrar, EmailRegistrar, EmailRegistrar>
    with $Provider<EmailRegistrar> {
  /// The registrar, against BEN-6's route (`WN-088`).
  ///
  /// This was the last refusing seam on the critical path: it returned `FailureKind.unknown`
  /// for every address, so no user had ever reached Annex A screen 6.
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

String _$emailRegistrarHash() => r'd91110578853cd2a1e7a5fc1d3cd78d55d7badfa';
