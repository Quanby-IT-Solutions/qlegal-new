import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/features/session/data/http_session_join.dart';
import 'package:mobile/features/session/data/device_lobby_probes.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_screen.dart';

part 'session_lobby_route.g.dart';

/// Camera and microphone, for the lobby. Separate from ONB-7's KYC permission seam — see
/// [MediaDeviceProbe] for why.
@Riverpod(keepAlive: true)
MediaDeviceProbe mediaDeviceProbe(Ref ref) => const DeviceMediaDeviceProbe();

@Riverpod(keepAlive: true)
BatteryProbe batteryProbe(Ref ref) => DeviceBatteryProbe();

/// The lobby and the LiveKit handshake (WIR-16). Reachable because of BEN-1.
///
/// **One object for both**, because the ordering is a property of the pair: it will not
/// mint a token for an appointment whose lobby check it has not seen pass. Two providers
/// would let a caller hold the token half alone and skip the checks (`POST
/// /sessions/join-token` — *"after lobby checks"*).
///
/// The LiveKit SDK is still INT-04's: a token can now be minted, and there is still nothing
/// in the app to join a room with.
@Riverpod(keepAlive: true)
HttpSessionJoinClient sessionJoinClient(Ref ref) =>
    HttpSessionJoinClient(ref.watch(dioProvider));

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

  /// The server's answer, null until the check has run.
  LobbyDecision? _decision;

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
    final String? id = widget.appointmentId;
    final List<CheckResult> results = await Future.wait(<Future<CheckResult>>[
      media.camera(),
      media.microphone(),
      ConnectionCheck(ref.read(connectivityMonitorProvider)).measure(),
      ref.read(batteryProbeProvider).level(),
      // WIR-16 — the server-side jurisdiction check, run **with** the device checks and
      // **before** any token is asked for. A check that cannot run reports unknown, which
      // neither passes nor blocks.
      _location(id),
    ]);

    // The gate is asked separately from the readiness list because it is a different
    // question: the list says whether the equipment will work, the gate says whether this
    // user may join this session at all.
    if (id != null) await _checkGate(id);

    if (!mounted) return;
    setState(
      () => _readiness = SessionReadiness(
        results: results,
        hasConfirmedSelfView: _readiness.hasConfirmedSelfView,
        hasConfirmedAudio: _readiness.hasConfirmedAudio,
      ),
    );
  }

  /// Reads the location verification already on file.
  ///
  /// **Never prompts for GPS here.** `/sessions/location/lobby-status` exists precisely so
  /// the lobby can be restored without re-asking, and a permission prompt fired while the
  /// user is waiting for a notary is the wrong moment for it.
  Future<CheckResult> _location(String? appointmentId) async {
    if (appointmentId == null) {
      return const CheckResult.unknown(ReadinessCheck.location);
    }
    try {
      final LocationOutcome outcome = await ref
          .read(sessionJoinClientProvider)
          .locationStatus(appointmentId);
      return outcome.asCheckResult();
    } on Object {
      // A check that could not run is unknown, never a pass and never a block.
      return const CheckResult.unknown(ReadinessCheck.location);
    }
  }

  Future<void> _checkGate(String appointmentId) async {
    try {
      final LobbyDecision decision = await ref
          .read(sessionJoinClientProvider)
          .lobbyCheck(appointmentId);
      if (mounted) setState(() => _decision = decision);
    } on Object {
      // The gate could not be asked. The lobby stays open and the join attempt will
      // report honestly — refusing here would strand a user whose session is fine.
      if (mounted) setState(() => _decision = null);
    }
  }

  Future<void> _join() async {
    final String? id = widget.appointmentId;
    if (id == null) return;

    // WIR-16 — the server has already answered, so a closed gate is not asked again. The
    // screen's unavailable branch offers a human, which is the right destination for
    // "the session has ended" and "this is not yours" alike: both are things only a
    // person can sort out, and neither is a retry.
    final LobbyDecision? decision = _decision;
    if (decision != null && !decision.gate.isAdmitted) {
      setState(() => _available = false);
      return;
    }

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
      // **Only when the gate is what closed it.** `_available` also goes false when the
      // join call itself fails with INT-04 unwired, and that is a different sentence.
      gate: _decision?.gate.isAdmitted == false ? _decision?.gate : null,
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
