// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'notarial_session_route.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// Keeps the screen awake for the session (FR-VID-08).

@ProviderFor(wakeLock)
const wakeLockProvider = WakeLockProvider._();

/// Keeps the screen awake for the session (FR-VID-08).

final class WakeLockProvider
    extends $FunctionalProvider<WakeLock, WakeLock, WakeLock>
    with $Provider<WakeLock> {
  /// Keeps the screen awake for the session (FR-VID-08).
  const WakeLockProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'wakeLockProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$wakeLockHash();

  @$internal
  @override
  $ProviderElement<WakeLock> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  WakeLock create(Ref ref) {
    return wakeLock(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(WakeLock value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<WakeLock>(value),
    );
  }
}

String _$wakeLockHash() => r'9db5cbca6db9eaf5532c0393802f50e92e98ddd2';

/// Records the SEC-08 acknowledgement of the recording disclosure.

@ProviderFor(recordingDisclosureRecorder)
const recordingDisclosureRecorderProvider =
    RecordingDisclosureRecorderProvider._();

/// Records the SEC-08 acknowledgement of the recording disclosure.

final class RecordingDisclosureRecorderProvider
    extends
        $FunctionalProvider<
          RecordingDisclosureRecorder,
          RecordingDisclosureRecorder,
          RecordingDisclosureRecorder
        >
    with $Provider<RecordingDisclosureRecorder> {
  /// Records the SEC-08 acknowledgement of the recording disclosure.
  const RecordingDisclosureRecorderProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'recordingDisclosureRecorderProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$recordingDisclosureRecorderHash();

  @$internal
  @override
  $ProviderElement<RecordingDisclosureRecorder> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  RecordingDisclosureRecorder create(Ref ref) {
    return recordingDisclosureRecorder(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(RecordingDisclosureRecorder value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<RecordingDisclosureRecorder>(value),
    );
  }
}

String _$recordingDisclosureRecorderHash() =>
    r'0c7c861d057bd2b8a8adcd4e4d874bd7b530af05';

/// How often the live screen re-asks the server for its own status while parked in a
/// waiting phase (`session end` fix, following `PAL-20`).
///
/// **A bounded fallback, not a replacement for the socket.** Observed live on 2026-09-23
/// (appointment `f7bf1f3f`): the notary ended the session from the web, the server flipped
/// `appointments.status` and `session_rooms.ended_at`, but the backend does not delete the
/// LiveKit room on end — so `_onRoomChanged` never saw `VideoPhase.disconnected`, the
/// `appointments:updated` socket event evidently never arrived, and the phone sat on
/// "Your notary's connection dropped" indefinitely. Nothing here is stale to show while
/// parked in a waiting phase (`_pollingPhases`) — nobody is present to go stale — which is
/// what keeps this from being the "poll instead of socket" shape `SessionEvents`'s own
/// class doc warns against for a *live* view.
///
/// Injectable so a test can shrink it rather than wait fifteen real seconds.

@ProviderFor(sessionStatusPollInterval)
const sessionStatusPollIntervalProvider = SessionStatusPollIntervalProvider._();

/// How often the live screen re-asks the server for its own status while parked in a
/// waiting phase (`session end` fix, following `PAL-20`).
///
/// **A bounded fallback, not a replacement for the socket.** Observed live on 2026-09-23
/// (appointment `f7bf1f3f`): the notary ended the session from the web, the server flipped
/// `appointments.status` and `session_rooms.ended_at`, but the backend does not delete the
/// LiveKit room on end — so `_onRoomChanged` never saw `VideoPhase.disconnected`, the
/// `appointments:updated` socket event evidently never arrived, and the phone sat on
/// "Your notary's connection dropped" indefinitely. Nothing here is stale to show while
/// parked in a waiting phase (`_pollingPhases`) — nobody is present to go stale — which is
/// what keeps this from being the "poll instead of socket" shape `SessionEvents`'s own
/// class doc warns against for a *live* view.
///
/// Injectable so a test can shrink it rather than wait fifteen real seconds.

final class SessionStatusPollIntervalProvider
    extends $FunctionalProvider<Duration, Duration, Duration>
    with $Provider<Duration> {
  /// How often the live screen re-asks the server for its own status while parked in a
  /// waiting phase (`session end` fix, following `PAL-20`).
  ///
  /// **A bounded fallback, not a replacement for the socket.** Observed live on 2026-09-23
  /// (appointment `f7bf1f3f`): the notary ended the session from the web, the server flipped
  /// `appointments.status` and `session_rooms.ended_at`, but the backend does not delete the
  /// LiveKit room on end — so `_onRoomChanged` never saw `VideoPhase.disconnected`, the
  /// `appointments:updated` socket event evidently never arrived, and the phone sat on
  /// "Your notary's connection dropped" indefinitely. Nothing here is stale to show while
  /// parked in a waiting phase (`_pollingPhases`) — nobody is present to go stale — which is
  /// what keeps this from being the "poll instead of socket" shape `SessionEvents`'s own
  /// class doc warns against for a *live* view.
  ///
  /// Injectable so a test can shrink it rather than wait fifteen real seconds.
  const SessionStatusPollIntervalProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'sessionStatusPollIntervalProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$sessionStatusPollIntervalHash();

  @$internal
  @override
  $ProviderElement<Duration> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  Duration create(Ref ref) {
    return sessionStatusPollInterval(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(Duration value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<Duration>(value),
    );
  }
}

String _$sessionStatusPollIntervalHash() =>
    r'2e6b62c9caa7f6267f61f57b4d862b37abde7f83';

/// The realtime session channel (WIR-18, INT-05).
///
/// **Socket.IO, not polling.** The gateway's handshake resolves the session with the same
/// `getSession` call the HTTP layer uses, so BEN-1's bearer token authenticates it. When
/// the socket cannot connect the screen says the live view is unavailable rather than
/// falling back to a poll — a stale view in a legal proceeding is worse than an honest
/// disconnected state.

@ProviderFor(sessionEvents)
const sessionEventsProvider = SessionEventsProvider._();

/// The realtime session channel (WIR-18, INT-05).
///
/// **Socket.IO, not polling.** The gateway's handshake resolves the session with the same
/// `getSession` call the HTTP layer uses, so BEN-1's bearer token authenticates it. When
/// the socket cannot connect the screen says the live view is unavailable rather than
/// falling back to a poll — a stale view in a legal proceeding is worse than an honest
/// disconnected state.

final class SessionEventsProvider
    extends
        $FunctionalProvider<
          SocketSessionEvents,
          SocketSessionEvents,
          SocketSessionEvents
        >
    with $Provider<SocketSessionEvents> {
  /// The realtime session channel (WIR-18, INT-05).
  ///
  /// **Socket.IO, not polling.** The gateway's handshake resolves the session with the same
  /// `getSession` call the HTTP layer uses, so BEN-1's bearer token authenticates it. When
  /// the socket cannot connect the screen says the live view is unavailable rather than
  /// falling back to a poll — a stale view in a legal proceeding is worse than an honest
  /// disconnected state.
  const SessionEventsProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'sessionEventsProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$sessionEventsHash();

  @$internal
  @override
  $ProviderElement<SocketSessionEvents> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  SocketSessionEvents create(Ref ref) {
    return sessionEvents(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(SocketSessionEvents value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<SocketSessionEvents>(value),
    );
  }
}

String _$sessionEventsHash() => r'c5c8a928f3c162c84b8144cfb92183f465d55b5b';

/// The call itself (INT-04, `WN-192`).
///
/// **`keepAlive` on purpose.** The room outlives a rebuild of the screen; recreating it
/// would drop the notary mid-sentence every time the widget tree changed.

@ProviderFor(sessionVideo)
const sessionVideoProvider = SessionVideoProvider._();

/// The call itself (INT-04, `WN-192`).
///
/// **`keepAlive` on purpose.** The room outlives a rebuild of the screen; recreating it
/// would drop the notary mid-sentence every time the widget tree changed.

final class SessionVideoProvider
    extends $FunctionalProvider<SessionVideo, SessionVideo, SessionVideo>
    with $Provider<SessionVideo> {
  /// The call itself (INT-04, `WN-192`).
  ///
  /// **`keepAlive` on purpose.** The room outlives a rebuild of the screen; recreating it
  /// would drop the notary mid-sentence every time the widget tree changed.
  const SessionVideoProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'sessionVideoProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$sessionVideoHash();

  @$internal
  @override
  $ProviderElement<SessionVideo> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  SessionVideo create(Ref ref) {
    return sessionVideo(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(SessionVideo value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<SessionVideo>(value),
    );
  }
}

String _$sessionVideoHash() => r'8cdded33ea6f611ae78b191e6bd5391e9fde0745';

/// Signing (`WN-209`). Reachable because of BEN-1.

@ProviderFor(ienSigningClient)
const ienSigningClientProvider = IenSigningClientProvider._();

/// Signing (`WN-209`). Reachable because of BEN-1.

final class IenSigningClientProvider
    extends
        $FunctionalProvider<
          IenSigningClient,
          IenSigningClient,
          IenSigningClient
        >
    with $Provider<IenSigningClient> {
  /// Signing (`WN-209`). Reachable because of BEN-1.
  const IenSigningClientProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'ienSigningClientProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$ienSigningClientHash();

  @$internal
  @override
  $ProviderElement<IenSigningClient> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  IenSigningClient create(Ref ref) {
    return ienSigningClient(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(IenSigningClient value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<IenSigningClient>(value),
    );
  }
}

String _$ienSigningClientHash() => r'1fb28e6d8b57a0a29f5a09510e8cc903c4624f43';

/// The appointment's signing status and document.

@ProviderFor(ienSigningReader)
const ienSigningReaderProvider = IenSigningReaderProvider._();

/// The appointment's signing status and document.

final class IenSigningReaderProvider
    extends
        $FunctionalProvider<
          IenSigningReader,
          IenSigningReader,
          IenSigningReader
        >
    with $Provider<IenSigningReader> {
  /// The appointment's signing status and document.
  const IenSigningReaderProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'ienSigningReaderProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$ienSigningReaderHash();

  @$internal
  @override
  $ProviderElement<IenSigningReader> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  IenSigningReader create(Ref ref) {
    return ienSigningReader(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(IenSigningReader value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<IenSigningReader>(value),
    );
  }
}

String _$ienSigningReaderHash() => r'271f7dba3e4a95af72da3fcea8f6e59fb71ea544';

/// The notarial book entry (`WN-218`). The second signature the act needs.

@ProviderFor(enbSigningClient)
const enbSigningClientProvider = EnbSigningClientProvider._();

/// The notarial book entry (`WN-218`). The second signature the act needs.

final class EnbSigningClientProvider
    extends
        $FunctionalProvider<
          EnbSigningClient,
          EnbSigningClient,
          EnbSigningClient
        >
    with $Provider<EnbSigningClient> {
  /// The notarial book entry (`WN-218`). The second signature the act needs.
  const EnbSigningClientProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'enbSigningClientProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$enbSigningClientHash();

  @$internal
  @override
  $ProviderElement<EnbSigningClient> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  EnbSigningClient create(Ref ref) {
    return enbSigningClient(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(EnbSigningClient value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<EnbSigningClient>(value),
    );
  }
}

String _$enbSigningClientHash() => r'0960876d70f1f917c94e29f5aedcdb3f240b303d';

/// The statement a signer acknowledges before signing (`WN-219`). The gate the server
/// enforces on every ordinary notarial appointment.

@ProviderFor(ienAttestationClient)
const ienAttestationClientProvider = IenAttestationClientProvider._();

/// The statement a signer acknowledges before signing (`WN-219`). The gate the server
/// enforces on every ordinary notarial appointment.

final class IenAttestationClientProvider
    extends
        $FunctionalProvider<
          IenAttestationClient,
          IenAttestationClient,
          IenAttestationClient
        >
    with $Provider<IenAttestationClient> {
  /// The statement a signer acknowledges before signing (`WN-219`). The gate the server
  /// enforces on every ordinary notarial appointment.
  const IenAttestationClientProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'ienAttestationClientProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$ienAttestationClientHash();

  @$internal
  @override
  $ProviderElement<IenAttestationClient> $createElement(
    $ProviderPointer pointer,
  ) => $ProviderElement(pointer);

  @override
  IenAttestationClient create(Ref ref) {
    return ienAttestationClient(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(IenAttestationClient value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<IenAttestationClient>(value),
    );
  }
}

String _$ienAttestationClientHash() =>
    r'c799b7677d201feae00d549d532c6144f319ce50';

/// The session's server side (WIR-17). Reachable because of BEN-1.

@ProviderFor(sessionRuntime)
const sessionRuntimeProvider = SessionRuntimeProvider._();

/// The session's server side (WIR-17). Reachable because of BEN-1.

final class SessionRuntimeProvider
    extends $FunctionalProvider<SessionRuntime, SessionRuntime, SessionRuntime>
    with $Provider<SessionRuntime> {
  /// The session's server side (WIR-17). Reachable because of BEN-1.
  const SessionRuntimeProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'sessionRuntimeProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$sessionRuntimeHash();

  @$internal
  @override
  $ProviderElement<SessionRuntime> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  SessionRuntime create(Ref ref) {
    return sessionRuntime(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(SessionRuntime value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<SessionRuntime>(value),
    );
  }
}

String _$sessionRuntimeHash() => r'5585b51d816e313b8562e36b869c02a95e97a655';
