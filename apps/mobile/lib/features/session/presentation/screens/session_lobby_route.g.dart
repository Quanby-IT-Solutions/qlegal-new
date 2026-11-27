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

/// Where the device says it is, for WIR-16's jurisdiction check (`WN-282`).
///
/// **The app never sent one.** It read `/sessions/location/lobby-status` — a record of a
/// verification taken *somewhere else* — and nothing on this platform ever wrote one, so
/// the row said "We couldn't check this" forever and `POST /sessions/join-token` refused
/// every mobile join with `Location not verified` on any server without
/// `SESSION_DEV_RELAX_LOCATION`. This is the half that was missing.

@ProviderFor(deviceLocationProbe)
const deviceLocationProbeProvider = DeviceLocationProbeProvider._();

/// Where the device says it is, for WIR-16's jurisdiction check (`WN-282`).
///
/// **The app never sent one.** It read `/sessions/location/lobby-status` — a record of a
/// verification taken *somewhere else* — and nothing on this platform ever wrote one, so
/// the row said "We couldn't check this" forever and `POST /sessions/join-token` refused
/// every mobile join with `Location not verified` on any server without
/// `SESSION_DEV_RELAX_LOCATION`. This is the half that was missing.

final class DeviceLocationProbeProvider
    extends
        $FunctionalProvider<
          DeviceLocationProbe,
          DeviceLocationProbe,
          DeviceLocationProbe
        >
    with $Provider<DeviceLocationProbe> {
  /// Where the device says it is, for WIR-16's jurisdiction check (`WN-282`).
  ///
  /// **The app never sent one.** It read `/sessions/location/lobby-status` — a record of a
  /// verification taken *somewhere else* — and nothing on this platform ever wrote one, so
  /// the row said "We couldn't check this" forever and `POST /sessions/join-token` refused
  /// every mobile join with `Location not verified` on any server without
  /// `SESSION_DEV_RELAX_LOCATION`. This is the half that was missing.
  const DeviceLocationProbeProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'deviceLocationProbeProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$deviceLocationProbeHash();

  @$internal
  @override
  $ProviderElement<DeviceLocationProbe> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  DeviceLocationProbe create(Ref ref) {
    return deviceLocationProbe(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(DeviceLocationProbe value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<DeviceLocationProbe>(value),
    );
  }
}

String _$deviceLocationProbeHash() =>
    r'01243f4a1d5fb08e53fd5d643bdcbb1c85723466';

/// This device's public egress address, for the server's VPN path-mismatch check
/// (`WN-295`).
///
/// **Web's second detector, which this platform was not wired to.** The server compares
/// the address it saw on the request against the one the client says it reaches the
/// internet from, and calls a disagreement `vpn_detected`. Mobile sent nothing, so that
/// comparison could never happen — and it is the one that sees a split-tunnel VPN, where
/// the request itself arrives from the user's real address and no IP-reputation lookup has
/// anything to flag.
///
/// Answers null on a build with no `STUN_SERVERS` configured, which sends no second
/// opinion and leaves the gate exactly as it was.

@ProviderFor(publicEgressProbe)
const publicEgressProbeProvider = PublicEgressProbeProvider._();

/// This device's public egress address, for the server's VPN path-mismatch check
/// (`WN-295`).
///
/// **Web's second detector, which this platform was not wired to.** The server compares
/// the address it saw on the request against the one the client says it reaches the
/// internet from, and calls a disagreement `vpn_detected`. Mobile sent nothing, so that
/// comparison could never happen — and it is the one that sees a split-tunnel VPN, where
/// the request itself arrives from the user's real address and no IP-reputation lookup has
/// anything to flag.
///
/// Answers null on a build with no `STUN_SERVERS` configured, which sends no second
/// opinion and leaves the gate exactly as it was.

final class PublicEgressProbeProvider
    extends
        $FunctionalProvider<
          PublicEgressProbe,
          PublicEgressProbe,
          PublicEgressProbe
        >
    with $Provider<PublicEgressProbe> {
  /// This device's public egress address, for the server's VPN path-mismatch check
  /// (`WN-295`).
  ///
  /// **Web's second detector, which this platform was not wired to.** The server compares
  /// the address it saw on the request against the one the client says it reaches the
  /// internet from, and calls a disagreement `vpn_detected`. Mobile sent nothing, so that
  /// comparison could never happen — and it is the one that sees a split-tunnel VPN, where
  /// the request itself arrives from the user's real address and no IP-reputation lookup has
  /// anything to flag.
  ///
  /// Answers null on a build with no `STUN_SERVERS` configured, which sends no second
  /// opinion and leaves the gate exactly as it was.
  const PublicEgressProbeProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'publicEgressProbeProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$publicEgressProbeHash();

  @$internal
  @override
  $ProviderElement<PublicEgressProbe> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  PublicEgressProbe create(Ref ref) {
    return publicEgressProbe(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(PublicEgressProbe value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<PublicEgressProbe>(value),
    );
  }
}

String _$publicEgressProbeHash() => r'1938ba1a82dddc13ec073f13efe5a48ef6a2987e';

/// The lobby's own camera and microphone test (FR-VID-02, `WN-280`).
///
/// **The two confirmations had nothing behind them.** The screen asked "Can you see
/// yourself?" with no preview and "can we hear you?" with nothing listening, so both
/// questions were answered on trust — the one thing FR-VID-02 says a readiness check must
/// not be. This opens the devices so there is something to answer.
///
/// `keepAlive`, and stopped on dispose: the devices must be released when the lobby is
/// left, and must not be reopened by a rebuild of the screen.

@ProviderFor(lobbyPreview)
const lobbyPreviewProvider = LobbyPreviewProvider._();

/// The lobby's own camera and microphone test (FR-VID-02, `WN-280`).
///
/// **The two confirmations had nothing behind them.** The screen asked "Can you see
/// yourself?" with no preview and "can we hear you?" with nothing listening, so both
/// questions were answered on trust — the one thing FR-VID-02 says a readiness check must
/// not be. This opens the devices so there is something to answer.
///
/// `keepAlive`, and stopped on dispose: the devices must be released when the lobby is
/// left, and must not be reopened by a rebuild of the screen.

final class LobbyPreviewProvider
    extends $FunctionalProvider<LobbyPreview, LobbyPreview, LobbyPreview>
    with $Provider<LobbyPreview> {
  /// The lobby's own camera and microphone test (FR-VID-02, `WN-280`).
  ///
  /// **The two confirmations had nothing behind them.** The screen asked "Can you see
  /// yourself?" with no preview and "can we hear you?" with nothing listening, so both
  /// questions were answered on trust — the one thing FR-VID-02 says a readiness check must
  /// not be. This opens the devices so there is something to answer.
  ///
  /// `keepAlive`, and stopped on dispose: the devices must be released when the lobby is
  /// left, and must not be reopened by a rebuild of the screen.
  const LobbyPreviewProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'lobbyPreviewProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$lobbyPreviewHash();

  @$internal
  @override
  $ProviderElement<LobbyPreview> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  LobbyPreview create(Ref ref) {
    return lobbyPreview(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(LobbyPreview value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<LobbyPreview>(value),
    );
  }
}

String _$lobbyPreviewHash() => r'5937a170928adaf2077d65c0973b0ca775fcf865';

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

/// The appointment's purpose, time and length, for the lobby, the live session and the
/// ended panel alike (CON-8).
///
/// **One owner for all three screens**, so they cannot disagree about whether this is a
/// consultation. A failed read resolves to [SessionAppointment.unknown] — a notarisation,
/// the stricter presentation — and never blocks entry.
///
/// **Kept alive** so the answer the lobby read is still there when the live session opens
/// (CON-9): a re-read would leave a moment where the session is presumed a notarisation
/// and offers "Sign now".

@ProviderFor(sessionAppointment)
const sessionAppointmentProvider = SessionAppointmentFamily._();

/// The appointment's purpose, time and length, for the lobby, the live session and the
/// ended panel alike (CON-8).
///
/// **One owner for all three screens**, so they cannot disagree about whether this is a
/// consultation. A failed read resolves to [SessionAppointment.unknown] — a notarisation,
/// the stricter presentation — and never blocks entry.
///
/// **Kept alive** so the answer the lobby read is still there when the live session opens
/// (CON-9): a re-read would leave a moment where the session is presumed a notarisation
/// and offers "Sign now".

final class SessionAppointmentProvider
    extends
        $FunctionalProvider<
          AsyncValue<SessionAppointment>,
          SessionAppointment,
          FutureOr<SessionAppointment>
        >
    with
        $FutureModifier<SessionAppointment>,
        $FutureProvider<SessionAppointment> {
  /// The appointment's purpose, time and length, for the lobby, the live session and the
  /// ended panel alike (CON-8).
  ///
  /// **One owner for all three screens**, so they cannot disagree about whether this is a
  /// consultation. A failed read resolves to [SessionAppointment.unknown] — a notarisation,
  /// the stricter presentation — and never blocks entry.
  ///
  /// **Kept alive** so the answer the lobby read is still there when the live session opens
  /// (CON-9): a re-read would leave a moment where the session is presumed a notarisation
  /// and offers "Sign now".
  const SessionAppointmentProvider._({
    required SessionAppointmentFamily super.from,
    required String super.argument,
  }) : super(
         retry: null,
         name: r'sessionAppointmentProvider',
         isAutoDispose: false,
         dependencies: null,
         $allTransitiveDependencies: null,
       );

  @override
  String debugGetCreateSourceHash() => _$sessionAppointmentHash();

  @override
  String toString() {
    return r'sessionAppointmentProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  $FutureProviderElement<SessionAppointment> $createElement(
    $ProviderPointer pointer,
  ) => $FutureProviderElement(pointer);

  @override
  FutureOr<SessionAppointment> create(Ref ref) {
    final argument = this.argument as String;
    return sessionAppointment(ref, argument);
  }

  @override
  bool operator ==(Object other) {
    return other is SessionAppointmentProvider && other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$sessionAppointmentHash() =>
    r'c56585154a2c34e06541628bd7d3723bd8e97f26';

/// The appointment's purpose, time and length, for the lobby, the live session and the
/// ended panel alike (CON-8).
///
/// **One owner for all three screens**, so they cannot disagree about whether this is a
/// consultation. A failed read resolves to [SessionAppointment.unknown] — a notarisation,
/// the stricter presentation — and never blocks entry.
///
/// **Kept alive** so the answer the lobby read is still there when the live session opens
/// (CON-9): a re-read would leave a moment where the session is presumed a notarisation
/// and offers "Sign now".

final class SessionAppointmentFamily extends $Family
    with $FunctionalFamilyOverride<FutureOr<SessionAppointment>, String> {
  const SessionAppointmentFamily._()
    : super(
        retry: null,
        name: r'sessionAppointmentProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: false,
      );

  /// The appointment's purpose, time and length, for the lobby, the live session and the
  /// ended panel alike (CON-8).
  ///
  /// **One owner for all three screens**, so they cannot disagree about whether this is a
  /// consultation. A failed read resolves to [SessionAppointment.unknown] — a notarisation,
  /// the stricter presentation — and never blocks entry.
  ///
  /// **Kept alive** so the answer the lobby read is still there when the live session opens
  /// (CON-9): a re-read would leave a moment where the session is presumed a notarisation
  /// and offers "Sign now".

  SessionAppointmentProvider call(String appointmentId) =>
      SessionAppointmentProvider._(argument: appointmentId, from: this);

  @override
  String toString() => r'sessionAppointmentProvider';
}

/// Opens the provider's hosted check in the browser.
///
/// **Its own provider so a test can prove the round trip without a plugin** — the same
/// seam, and the same reason, as `supportDialler`. Moved to
/// `features/liveness/data/hosted_check_opener.dart` by `WN-278`, so the daily check can
/// use it without this route and that controller importing each other.
/// The lobby's identity check (`WN-191`).
///
/// **Separate from the join client on purpose.** That one holds the rule that a token is
/// never minted for a gate it has not seen pass; liveness is a precondition *of* that gate
/// and knows nothing about tokens. Folding them together would put the admission rule and
/// the thing it depends on behind one object.

@ProviderFor(sessionLivenessClient)
const sessionLivenessClientProvider = SessionLivenessClientProvider._();

/// Opens the provider's hosted check in the browser.
///
/// **Its own provider so a test can prove the round trip without a plugin** — the same
/// seam, and the same reason, as `supportDialler`. Moved to
/// `features/liveness/data/hosted_check_opener.dart` by `WN-278`, so the daily check can
/// use it without this route and that controller importing each other.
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
  /// Opens the provider's hosted check in the browser.
  ///
  /// **Its own provider so a test can prove the round trip without a plugin** — the same
  /// seam, and the same reason, as `supportDialler`. Moved to
  /// `features/liveness/data/hosted_check_opener.dart` by `WN-278`, so the daily check can
  /// use it without this route and that controller importing each other.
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
