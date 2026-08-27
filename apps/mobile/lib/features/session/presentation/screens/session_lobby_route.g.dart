// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'session_lobby_route.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// Camera and microphone, for the lobby. Separate from ONB-7's KYC permission seam — see
/// [MediaDeviceProbe] for why.

@ProviderFor(mediaDeviceProbe)
const mediaDeviceProbeProvider = MediaDeviceProbeProvider._();

/// Camera and microphone, for the lobby. Separate from ONB-7's KYC permission seam — see
/// [MediaDeviceProbe] for why.

final class MediaDeviceProbeProvider
    extends
        $FunctionalProvider<
          MediaDeviceProbe,
          MediaDeviceProbe,
          MediaDeviceProbe
        >
    with $Provider<MediaDeviceProbe> {
  /// Camera and microphone, for the lobby. Separate from ONB-7's KYC permission seam — see
  /// [MediaDeviceProbe] for why.
  const MediaDeviceProbeProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'mediaDeviceProbeProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$mediaDeviceProbeHash();

  @$internal
  @override
  $ProviderElement<MediaDeviceProbe> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  MediaDeviceProbe create(Ref ref) {
    return mediaDeviceProbe(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(MediaDeviceProbe value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<MediaDeviceProbe>(value),
    );
  }
}

String _$mediaDeviceProbeHash() => r'1d564d3988d7e337d2e95b8a2dae9e32fe250e94';

@ProviderFor(batteryProbe)
const batteryProbeProvider = BatteryProbeProvider._();

final class BatteryProbeProvider
    extends $FunctionalProvider<BatteryProbe, BatteryProbe, BatteryProbe>
    with $Provider<BatteryProbe> {
  const BatteryProbeProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'batteryProbeProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$batteryProbeHash();

  @$internal
  @override
  $ProviderElement<BatteryProbe> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  BatteryProbe create(Ref ref) {
    return batteryProbe(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(BatteryProbe value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<BatteryProbe>(value),
    );
  }
}

String _$batteryProbeHash() => r'e6730d5e875f1362d6ca0e8f1665f74393c730f9';

/// The LiveKit handshake. Refuses until INT-04's SDK and `R-01`'s transport exist.

@ProviderFor(sessionJoinClient)
const sessionJoinClientProvider = SessionJoinClientProvider._();

/// The LiveKit handshake. Refuses until INT-04's SDK and `R-01`'s transport exist.

final class SessionJoinClientProvider
    extends
        $FunctionalProvider<
          SessionJoinClient,
          SessionJoinClient,
          SessionJoinClient
        >
    with $Provider<SessionJoinClient> {
  /// The LiveKit handshake. Refuses until INT-04's SDK and `R-01`'s transport exist.
  const SessionJoinClientProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'sessionJoinClientProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$sessionJoinClientHash();

  @$internal
  @override
  $ProviderElement<SessionJoinClient> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  SessionJoinClient create(Ref ref) {
    return sessionJoinClient(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(SessionJoinClient value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<SessionJoinClient>(value),
    );
  }
}

String _$sessionJoinClientHash() => r'0483f6ecd18f3a25c4808be5a84bab614f545db2';
