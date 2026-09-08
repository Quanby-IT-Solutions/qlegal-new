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

String _$mediaDeviceProbeHash() => r'4d4fedb1b18ce488e588ad7046cfbb7e38f9db16';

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

String _$batteryProbeHash() => r'd2c8f4177388c6a3c65b8e86b8b6d74c5cc66b86';

/// The lobby and the LiveKit handshake (WIR-16). Reachable because of BEN-1.
///
/// **One object for both**, because the ordering is a property of the pair: it will not
/// mint a token for an appointment whose lobby check it has not seen pass. Two providers
/// would let a caller hold the token half alone and skip the checks (`POST
/// /sessions/join-token` — *"after lobby checks"*).
///
/// The LiveKit SDK is still INT-04's: a token can now be minted, and there is still nothing
/// in the app to join a room with.

@ProviderFor(sessionJoinClient)
const sessionJoinClientProvider = SessionJoinClientProvider._();

/// The lobby and the LiveKit handshake (WIR-16). Reachable because of BEN-1.
///
/// **One object for both**, because the ordering is a property of the pair: it will not
/// mint a token for an appointment whose lobby check it has not seen pass. Two providers
/// would let a caller hold the token half alone and skip the checks (`POST
/// /sessions/join-token` — *"after lobby checks"*).
///
/// The LiveKit SDK is still INT-04's: a token can now be minted, and there is still nothing
/// in the app to join a room with.

final class SessionJoinClientProvider
    extends
        $FunctionalProvider<
          HttpSessionJoinClient,
          HttpSessionJoinClient,
          HttpSessionJoinClient
        >
    with $Provider<HttpSessionJoinClient> {
  /// The lobby and the LiveKit handshake (WIR-16). Reachable because of BEN-1.
  ///
  /// **One object for both**, because the ordering is a property of the pair: it will not
  /// mint a token for an appointment whose lobby check it has not seen pass. Two providers
  /// would let a caller hold the token half alone and skip the checks (`POST
  /// /sessions/join-token` — *"after lobby checks"*).
  ///
  /// The LiveKit SDK is still INT-04's: a token can now be minted, and there is still nothing
  /// in the app to join a room with.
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
  $ProviderElement<HttpSessionJoinClient> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  HttpSessionJoinClient create(Ref ref) {
    return sessionJoinClient(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(HttpSessionJoinClient value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<HttpSessionJoinClient>(value),
    );
  }
}

String _$sessionJoinClientHash() => r'b5903fa943b404310f784bd7682198e8e25e7db5';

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

/// The lobby's identity check (`WN-191`).
///
/// **Separate from the join client on purpose.** That one holds the rule that a token is
/// never minted for a gate it has not seen pass; liveness is a precondition *of* that gate
/// and knows nothing about tokens. Folding them together would put the admission rule and
/// the thing it depends on behind one object.

@ProviderFor(sessionLivenessClient)
const sessionLivenessClientProvider = SessionLivenessClientProvider._();

/// The lobby's identity check (`WN-191`).
///
/// **Separate from the join client on purpose.** That one holds the rule that a token is
/// never minted for a gate it has not seen pass; liveness is a precondition *of* that gate
/// and knows nothing about tokens. Folding them together would put the admission rule and
/// the thing it depends on behind one object.

final class SessionLivenessClientProvider
    extends
        $FunctionalProvider<
          SessionLivenessClient,
          SessionLivenessClient,
          SessionLivenessClient
        >
    with $Provider<SessionLivenessClient> {
  /// The lobby's identity check (`WN-191`).
  ///
  /// **Separate from the join client on purpose.** That one holds the rule that a token is
  /// never minted for a gate it has not seen pass; liveness is a precondition *of* that gate
  /// and knows nothing about tokens. Folding them together would put the admission rule and
  /// the thing it depends on behind one object.
  const SessionLivenessClientProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'sessionLivenessClientProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$sessionLivenessClientHash();

  @$internal
  @override
  $ProviderElement<SessionLivenessClient> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  SessionLivenessClient create(Ref ref) {
    return sessionLivenessClient(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(SessionLivenessClient value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<SessionLivenessClient>(value),
    );
  }
}

String _$sessionLivenessClientHash() =>
    r'192a276e3a3f65291c9f845dd6cbbb4725dbd914';
