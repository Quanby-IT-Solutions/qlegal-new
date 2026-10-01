// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'hosted_check_opener.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning

@ProviderFor(hostedCheckOpener)
const hostedCheckOpenerProvider = HostedCheckOpenerProvider._();

final class HostedCheckOpenerProvider
    extends
        $FunctionalProvider<
          HostedCheckOpener,
          HostedCheckOpener,
          HostedCheckOpener
        >
    with $Provider<HostedCheckOpener> {
  const HostedCheckOpenerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'hostedCheckOpenerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$hostedCheckOpenerHash();

  @$internal
  @override
  $ProviderElement<HostedCheckOpener> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  HostedCheckOpener create(Ref ref) {
    return hostedCheckOpener(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(HostedCheckOpener value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<HostedCheckOpener>(value),
    );
  }
}

String _$hostedCheckOpenerHash() => r'86c57481ec64c83eff9ca6b4e3dc1b30ee35e33d';
