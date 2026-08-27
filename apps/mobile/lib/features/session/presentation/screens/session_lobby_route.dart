import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_screen.dart';

part 'session_lobby_route.g.dart';

/// Camera and microphone, for the lobby. Separate from ONB-7's KYC permission seam — see
/// [MediaDeviceProbe] for why.
@Riverpod(keepAlive: true)
MediaDeviceProbe mediaDeviceProbe(Ref ref) =>
    const UnavailableMediaDeviceProbe();

@Riverpod(keepAlive: true)
BatteryProbe batteryProbe(Ref ref) => const UnavailableBatteryProbe();

/// The LiveKit handshake. Refuses until INT-04's SDK and `R-01`'s transport exist.
@Riverpod(keepAlive: true)
SessionJoinClient sessionJoinClient(Ref ref) =>
    const UnavailableSessionJoinClient();

/// VID-1's route — the lobby (FR-VID-01..03).
class SessionLobbyRoute extends ConsumerStatefulWidget {
  const SessionLobbyRoute({super.key, this.appointmentId, this.scheduledAt});

  final String? appointmentId;
  final DateTime? scheduledAt;

  @override
  ConsumerState<SessionLobbyRoute> createState() => _SessionLobbyRouteState();
}

class _SessionLobbyRouteState extends ConsumerState<SessionLobbyRoute> {
  SessionReadiness _readiness = const SessionReadiness();
  bool _available = true;

  @override
  void initState() {
    super.initState();
    _runChecks();
  }

  /// Runs all four checks (FR-VID-01).
  ///
  /// **Concurrently, and none of them blocks the others.** A camera probe that hangs must
  /// not stop the connection check reporting — the user needs every answer it can give,
  /// not the first one it gets stuck on.
  Future<void> _runChecks() async {
    setState(
      () => _readiness = SessionReadiness(
        results: ReadinessCheck.values.map(CheckResult.checking).toList(),
        hasConfirmedSelfView: _readiness.hasConfirmedSelfView,
        hasConfirmedAudio: _readiness.hasConfirmedAudio,
      ),
    );

    final MediaDeviceProbe media = ref.read(mediaDeviceProbeProvider);
    final List<CheckResult> results = await Future.wait(<Future<CheckResult>>[
      media.camera(),
      media.microphone(),
      ConnectionCheck(ref.read(connectivityMonitorProvider)).measure(),
      ref.read(batteryProbeProvider).level(),
    ]);

    if (!mounted) return;
    setState(
      () => _readiness = SessionReadiness(
        results: results,
        hasConfirmedSelfView: _readiness.hasConfirmedSelfView,
        hasConfirmedAudio: _readiness.hasConfirmedAudio,
      ),
    );
  }

  Future<void> _join() async {
    final String? id = widget.appointmentId;
    if (id == null) return;
    try {
      await ref.read(sessionJoinClientProvider).issueJoinToken(id);
      // VID-2 owns the session itself.
    } on Object {
      // INT-04 is not wired. The lobby says so and offers a human, rather than showing
      // an error the user cannot act on.
      if (mounted) setState(() => _available = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SessionLobbyScreen(
      readiness: _readiness,
      scheduledAt: widget.scheduledAt ?? DateTime.now(),
      isAvailable: _available,
      onJoin: _join,
      onReschedule: () => context.go(AppRoutes.requestWizard),
      onRecheck: _runChecks,
      onConfirmSelfView: () => setState(
        () => _readiness = SessionReadiness(
          results: _readiness.results,
          hasConfirmedSelfView: true,
          hasConfirmedAudio: _readiness.hasConfirmedAudio,
        ),
      ),
      onConfirmAudio: () => setState(
        () => _readiness = SessionReadiness(
          results: _readiness.results,
          hasConfirmedSelfView: _readiness.hasConfirmedSelfView,
          hasConfirmedAudio: true,
        ),
      ),
      onBack: () => context.go(AppRoutes.home),
      onOpenSettings: () => ref.read(mediaDeviceProbeProvider).openSettings(),
      // NFR-OFF-05's fallback is offered only where the provider supports it, and no
      // provider is wired — so it is absent rather than a button that cannot work.
      onJoinAudioOnly: null,
      onGetHelp: () => context.go(AppRoutes.help),
    ),
  );
}
