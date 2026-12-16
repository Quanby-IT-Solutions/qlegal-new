import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/record_requests/enp_record_requests_api.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';
import 'package:mobile/features/session/data/session_video.dart';

/// Virtual inspection room (web `InspectionMeetingRoom`, RON-157).
///
/// Joins via `POST /notarial-record-requests/{id}/meeting/join`, then connects with the
/// same [LiveKitSessionVideo] stack the notarial session uses — no separate lobby or
/// liveness checks (matching web).
class EnpInspectionMeetingScreen extends ConsumerStatefulWidget {
  const EnpInspectionMeetingScreen({
    super.key,
    required this.requestId,
  });

  final String requestId;

  @override
  ConsumerState<EnpInspectionMeetingScreen> createState() =>
      _EnpInspectionMeetingScreenState();
}

class _EnpInspectionMeetingScreenState
    extends ConsumerState<EnpInspectionMeetingScreen> {
  final LiveKitSessionVideo _video = LiveKitSessionVideo();
  StreamSubscription<VideoRoomState>? _sub;
  VideoRoomState _room = const VideoRoomState();
  InspectionMeetingJoin? _join;
  String? _error;
  bool _joining = true;
  bool _leaving = false;

  @override
  void initState() {
    super.initState();
    _sub = _video.changes.listen((VideoRoomState next) {
      if (!mounted) return;
      setState(() => _room = next);
      // Match web: leave the room page when the call ends intentionally.
      if (next.phase == VideoPhase.disconnected && !_leaving) {
        unawaited(_leave(pop: true));
      }
    });
    unawaited(_connect());
  }

  Future<void> _connect() async {
    setState(() {
      _joining = true;
      _error = null;
    });
    try {
      final InspectionMeetingJoin join = await ref
          .read(enpRecordRequestsApiProvider)
          .joinInspectionMeeting(widget.requestId);
      if (!mounted) return;
      setState(() => _join = join);
      // Inspection has no notarial sessionRoomId; LiveKit only needs url + token.
      final JoinTicket ticket = JoinTicket(
        token: join.token,
        livekitUrl: join.livekitUrl,
        roomName: join.roomName,
        sessionRoomId: join.roomName,
        displayName: join.displayName,
        participantRole: join.participantRole,
      );
      await _video.connect(ticket, publishCamera: true);
      if (!mounted) return;
      setState(() => _joining = false);
    } on Object catch (error) {
      if (!mounted) return;
      setState(() {
        _joining = false;
        _error = enpError(error);
      });
    }
  }

  Future<void> _leave({bool pop = true}) async {
    if (_leaving) return;
    _leaving = true;
    try {
      await _video.disconnect();
    } on Object {
      // Leaving anyway.
    }
    if (pop && mounted) Navigator.of(context).maybePop();
  }

  @override
  void dispose() {
    unawaited(_sub?.cancel() ?? Future<void>.value());
    unawaited(_video.disconnect());
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final InspectionMeetingJoin? join = _join;
    return Scaffold(
      key: const Key('enp-inspection-meeting'),
      backgroundColor: AppPalette.black,
      body: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Material(
              color: AppPalette.white,
              child: Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: AppSpacing.sm,
                  vertical: AppSpacing.xs,
                ),
                child: Row(
                  children: <Widget>[
                    IconButton(
                      key: const Key('enp-inspection-meeting-back'),
                      onPressed: () => unawaited(_leave()),
                      icon: const Icon(Icons.arrow_back),
                    ),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          Text(
                            l10n.enpRrVirtualInspection,
                            style: theme.textTheme.titleSmall?.copyWith(
                              fontWeight: FontWeight.w700,
                              color: AppPalette.navy,
                            ),
                          ),
                          if (join != null)
                            Text(
                              '${join.participantRole == 'enp' ? l10n.enpRrRoleEnp : l10n.enpRrRoleRequester}'
                              '${join.displayName.isEmpty ? '' : ' · ${join.displayName}'}',
                              style: theme.textTheme.bodySmall?.copyWith(
                                color: AppSemanticColors.textSecondary,
                              ),
                            ),
                        ],
                      ),
                    ),
                    TextButton(
                      onPressed: () => unawaited(_leave()),
                      child: Text(l10n.enpRrLeave),
                    ),
                  ],
                ),
              ),
            ),
            Expanded(child: _body(theme, l10n)),
            if (_room.phase == VideoPhase.connected)
              Material(
                color: AppPalette.white,
                child: SafeArea(
                  top: false,
                  child: Padding(
                    padding: const EdgeInsets.all(AppSpacing.sm),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                      children: <Widget>[
                        IconButton.filledTonal(
                          key: const Key('enp-inspection-mic'),
                          tooltip: _room.isMicrophoneOn
                              ? l10n.enpRrMute
                              : l10n.enpRrUnmute,
                          onPressed: () => unawaited(
                            _video.setMicrophone(on: !_room.isMicrophoneOn),
                          ),
                          icon: Icon(
                            _room.isMicrophoneOn ? Icons.mic : Icons.mic_off,
                          ),
                        ),
                        IconButton.filledTonal(
                          key: const Key('enp-inspection-camera'),
                          tooltip: _room.isCameraOn
                              ? l10n.enpRrCameraOff
                              : l10n.enpRrCameraOn,
                          onPressed: () => unawaited(
                            _video.setCamera(on: !_room.isCameraOn),
                          ),
                          icon: Icon(
                            _room.isCameraOn
                                ? Icons.videocam
                                : Icons.videocam_off,
                          ),
                        ),
                        IconButton.filled(
                          key: const Key('enp-inspection-leave'),
                          style: IconButton.styleFrom(
                            backgroundColor: AppSurfaces.formError,
                            foregroundColor: AppPalette.white,
                          ),
                          tooltip: l10n.enpRrLeave,
                          onPressed: () => unawaited(_leave()),
                          icon: const Icon(Icons.call_end),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _body(ThemeData theme, AppL10n l10n) {
    if (_joining) {
      return Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            const CircularProgressIndicator(color: AppPalette.white),
            const SizedBox(height: AppSpacing.md),
            Text(
              l10n.enpRrJoining,
              style: const TextStyle(color: AppPalette.white),
            ),
          ],
        ),
      );
    }
    if (_error != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.lg),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              Text(
                _error!,
                key: const Key('enp-inspection-meeting-error'),
                textAlign: TextAlign.center,
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: AppPalette.white,
                ),
              ),
              const SizedBox(height: AppSpacing.md),
              OutlinedButton(
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppPalette.white,
                  side: const BorderSide(color: AppPalette.white),
                ),
                onPressed: () => unawaited(_connect()),
                child: Text(l10n.enpRrMeetingRetry),
              ),
              TextButton(
                onPressed: () => unawaited(_leave()),
                child: Text(
                  l10n.enpRrBackToRequest,
                  style: const TextStyle(color: AppPalette.white),
                ),
              ),
            ],
          ),
        ),
      );
    }

    final List<VideoParticipant> people = _room.participants;
    if (people.isEmpty || _room.phase == VideoPhase.connecting) {
      return Center(
        child: Text(
          l10n.enpRrConnecting,
          style: const TextStyle(color: AppPalette.white),
        ),
      );
    }

    return Padding(
      padding: const EdgeInsets.all(AppSpacing.xs),
      child: GridView.builder(
        gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
          crossAxisCount: people.length == 1 ? 1 : 2,
          mainAxisSpacing: AppSpacing.xs,
          crossAxisSpacing: AppSpacing.xs,
          childAspectRatio: people.length == 1 ? 0.75 : 0.7,
        ),
        itemCount: people.length,
        itemBuilder: (BuildContext context, int i) {
          final VideoParticipant p = people[i];
          return DecoratedBox(
            decoration: BoxDecoration(
              color: AppPalette.darkGray,
              borderRadius: BorderRadius.circular(AppRadius.control),
            ),
            child: ClipRRect(
              borderRadius: BorderRadius.circular(AppRadius.control),
              child: Stack(
                fit: StackFit.expand,
                children: <Widget>[
                  if (p.hasVideo)
                    ParticipantVideo(participant: p)
                  else
                    Center(
                      child: Text(
                        p.name.isEmpty
                            ? (p.isLocal ? l10n.enpRrYou : l10n.enpRrGuest)
                            : p.name,
                        style: const TextStyle(color: AppPalette.white),
                      ),
                    ),
                  Positioned(
                    left: AppSpacing.xs,
                    bottom: AppSpacing.xs,
                    child: DecoratedBox(
                      decoration: BoxDecoration(
                        color: AppPalette.black.withValues(alpha: 0.55),
                        borderRadius: BorderRadius.circular(AppRadius.pill),
                      ),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: AppSpacing.xs,
                          vertical: 2,
                        ),
                        child: Text(
                          p.isLocal
                              ? l10n.enpRrYou
                              : (p.name.isEmpty
                                  ? l10n.enpRrParticipant
                                  : p.name),
                          style: theme.textTheme.labelSmall?.copyWith(
                            color: AppPalette.white,
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}
