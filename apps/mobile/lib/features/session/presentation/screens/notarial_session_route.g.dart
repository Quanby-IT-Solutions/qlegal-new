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

String _$wakeLockHash() => r'dc07d0d8070942344cab2b47d5bb46550fbb6d0b';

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

/// The realtime session channel (INT-05).

@ProviderFor(sessionEvents)
const sessionEventsProvider = SessionEventsProvider._();

/// The realtime session channel (INT-05).

final class SessionEventsProvider
    extends $FunctionalProvider<SessionEvents, SessionEvents, SessionEvents>
    with $Provider<SessionEvents> {
  /// The realtime session channel (INT-05).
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
  $ProviderElement<SessionEvents> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  SessionEvents create(Ref ref) {
    return sessionEvents(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(SessionEvents value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<SessionEvents>(value),
    );
  }
}

String _$sessionEventsHash() => r'419d75a366cfa123d016ce70228a19d0ad4efdc2';
