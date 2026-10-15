// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'device_downloads.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning

@ProviderFor(deviceDownloads)
const deviceDownloadsProvider = DeviceDownloadsProvider._();

final class DeviceDownloadsProvider
    extends
        $FunctionalProvider<DeviceDownloads, DeviceDownloads, DeviceDownloads>
    with $Provider<DeviceDownloads> {
  const DeviceDownloadsProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'deviceDownloadsProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$deviceDownloadsHash();

  @$internal
  @override
  $ProviderElement<DeviceDownloads> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  DeviceDownloads create(Ref ref) {
    return deviceDownloads(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(DeviceDownloads value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<DeviceDownloads>(value),
    );
  }
}

String _$deviceDownloadsHash() => r'05fdbadc7d26503495a33f7851d02749acd45486';
