import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/secure_storage_service.dart';
import 'package:mobile/features/session/data/http_session_runtime.dart';
import 'package:mobile/features/session/data/socket_session_events.dart';
import 'package:mobile/features/session/data/device_lobby_probes.dart';
import 'package:mobile/features/session/data/session_runtime.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_screen.dart';

part 'notarial_session_route.g.dart';

/// Keeps the screen awake for the session (FR-VID-08).
@Riverpod(keepAlive: true)
WakeLock wakeLock(Ref ref) => const DeviceWakeLock();

/// Records the SEC-08 acknowledgement of the recording disclosure.
@Riverpod(keepAlive: true)
RecordingDisclosureRecorder recordingDisclosureRecorder(Ref ref) =>
    const UnavailableRecordingDisclosureRecorder();

/// The realtime session channel (WIR-18, INT-05).
///
/// **Socket.IO, not polling.** The gateway's handshake resolves the session with the same
/// `getSession` call the HTTP layer uses, so BEN-1's bearer token authenticates it. When
/// the socket cannot connect the screen says the live view is unavailable rather than
/// falling back to a poll — a stale view in a legal proceeding is worse than an honest
/// disconnected state.
@Riverpod(keepAlive: true)
SocketSessionEvents sessionEvents(Ref ref) {
  final SocketSessionEvents events = SocketSessionEvents(
    readToken: ref.watch(secureStorageProvider).getSessionToken,
  );
  ref.onDispose(events.dispose);
  return events;
}

/// The session's server side (WIR-17). Reachable because of BEN-1.
@Riverpod(keepAlive: true)
SessionRuntime sessionRuntime(Ref ref) =>
    HttpSessionRuntime(ref.watch(dioProvider));

/// VID-2's route — the live session (FR-VID-04..10).
class NotarialSessionRoute extends ConsumerStatefulWidget {
  const NotarialSessionRoute({super.key, this.roomName, this.notaryName});

  final String? roomName;
  final String? notaryName;

  @override
  ConsumerState<NotarialSessionRoute> createState() =>
      _NotarialSessionRouteState();
}

class _NotarialSessionRouteState extends ConsumerState<NotarialSessionRoute> {
  NotarialSessionState _state = const NotarialSessionState();
  bool _available = true;

  @override
  void initState() {
    super.initState();
    _start();
  }

  Future<void> _start() async {
    // Acquired before anything else and released in `dispose`, so the pairing survives
    // every path out of this screen — including the ones that throw.
    await ref.read(wakeLockProvider).acquire();

    final String? room = widget.roomName;
    if (room == null) return;

    // WIR-17 — the server's own view, read **once** on entry. Deliberately not polled: a
    // poll would show a notary who left two minutes ago, which in a legal proceeding is
    // worse than showing nothing. Live changes are WIR-18's.
    await _readState();

    try {
      await ref.read(sessionEventsProvider).connect(room);
    } on Object {
      // INT-05's socket is not wired yet. The screen says so and offers a human rather
      // than showing a live session that is not live.
      if (mounted) setState(() => _available = false);
    }
  }

  /// Reflects the server's status, including the notary having ended the session.
  Future<void> _readState() async {
    final String? room = widget.roomName;
    if (room == null) return;
    try {
      final RemoteSessionState remote = await ref
          .read(sessionRuntimeProvider)
          .state(room);
      if (!mounted) return;
      // An ended session is ended for the user too. Leaving the screen live because the
      // socket has not said otherwise is the ambiguity FR-VID-04 exists to remove.
      if (remote.status.isOver) {
        setState(() => _state = _state.copyWith(phase: ConnectionPhase.ended));
      }
    } on Object {
      // The status could not be read. The screen keeps what it has rather than declaring
      // an outcome it does not know.
    }
  }

  @override
  void dispose() {
    // Not awaited: `dispose` cannot be async, and a lock left held is worse than one
    // released a frame late.
    ref.read(wakeLockProvider).release();
    ref.read(sessionEventsProvider).disconnect();
    super.dispose();
  }

  void _toggle(SessionControl control) => setState(
    () => _state = switch (control) {
      SessionControl.microphone => _state.copyWith(
        isMicrophoneOn: !_state.isMicrophoneOn,
      ),
      SessionControl.camera => _state.copyWith(isCameraOn: !_state.isCameraOn),
      SessionControl.speaker => _state.copyWith(
        isSpeakerOn: !_state.isSpeakerOn,
      ),
      // Neither of these toggles anything; they are handled by the screen's own
      // callbacks, and reaching here would be a bug rather than a state change.
      SessionControl.help || SessionControl.leave => _state,
    },
  );

  @override
  Widget build(BuildContext context) => Scaffold(
    body: NotarialSessionScreen(
      state: _state,
      notaryName: widget.notaryName ?? '',
      isAvailable: _available,
      onToggle: _toggle,
      onHelp: () => context.go(AppRoutes.help),
      onLeave: () => context.go(AppRoutes.home),
      onRejoin: () => context.go(AppRoutes.sessionLobby),
      onDone: () => context.go(AppRoutes.documents),
    ),
  );
}
