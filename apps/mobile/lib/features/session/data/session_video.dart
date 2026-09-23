import 'dart:async';
import 'dart:io';

import 'package:flutter/widgets.dart';
import 'package:flutter_background/flutter_background.dart';
// `Helper.requestCapturePermission` is flutter_webrtc's, reached through livekit_client's
// own dependency on it — the same package LiveKit's README points at for this step.
import 'package:flutter_webrtc/flutter_webrtc.dart' show Helper;
import 'package:livekit_client/livekit_client.dart';

import 'package:mobile/core/security/diagnostics.dart';
import 'package:mobile/features/session/data/lobby_probes.dart';

/// Who a video track belongs to, in the only terms this screen needs (`WN-192`).
///
/// **Not LiveKit's `Participant`.** The session screen should not import a vendor's object
/// model to draw two rectangles; keeping the seam this narrow is what lets VID-2 be tested
/// without a WebRTC stack, and what would let the provider be replaced without touching a
/// screen the accessibility criteria are written against.
class VideoParticipant {
  const VideoParticipant({
    required this.identity,
    required this.name,
    required this.isLocal,
    required this.isSpeaking,
    required this.hasVideo,
    required this.isMuted,
    this.track,
    this.screenShare,
  });

  final String identity;
  final String name;
  final bool isLocal;
  final bool isSpeaking;

  /// Whether a camera track is published *and* enabled. A participant with the camera off
  /// is present, and the screen draws them as present-without-video rather than dropping
  /// them — a notary who turns their camera off has not left the room.
  final bool hasVideo;

  final bool isMuted;

  /// This participant's **camera**, absent when [hasVideo] is false.
  final VideoTrack? track;

  /// This participant's **shared screen**, when they are sharing one (`WN-204`).
  ///
  /// **Kept apart from the camera, because they are not interchangeable.** The notary
  /// sharing their screen is how the client is shown the document they are about to sign —
  /// the web client treats it as a requirement of a remote notarisation, not a nicety.
  /// Reading whichever video track happened to be published first, as this did, could put
  /// the notary's face on screen while the document went unseen.
  final VideoTrack? screenShare;

  bool get isSharingScreen => screenShare != null;
}

/// Everything the session screen knows about the call.
class VideoRoomState {
  const VideoRoomState({
    this.phase = VideoPhase.idle,
    this.participants = const <VideoParticipant>[],
    this.isMicrophoneOn = true,
    this.isCameraOn = true,
    this.isSpeakerOn = true,
    this.isSharingScreen = false,
    this.hasCamera = true,
    this.hasMicrophone = true,
    this.hasSeenAnyone = false,
    this.reconnectAttempt = 0,
    this.reconnectAttemptLimit,
    this.isConnectionWeak = false,
  });

  final VideoPhase phase;
  final List<VideoParticipant> participants;
  final bool isMicrophoneOn;
  final bool isCameraOn;
  final bool isSpeakerOn;

  /// Which reconnect attempt is in flight, as **the client doing the retrying** reports it.
  ///
  /// **Not a number this app counts.** `livekit_client` owns the retry policy and publishes
  /// its own progress on `RoomAttemptReconnectEvent`; anything counted here would be a
  /// second, wrong tally of somebody else's work. Zero means no reconnect is running.
  final int reconnectAttempt;

  /// How many attempts that client will make before giving up, when it has said so.
  ///
  /// Null until the first attempt is reported, because the limit belongs to the SDK's
  /// policy and is not ours to assume.
  final int? reconnectAttemptLimit;

  /// Whether this device's link to the server has been bad for long enough to say so.
  ///
  /// **Sustained, never instantaneous** (`QA-SESS-2` F2, VID-2 AC3). Connection quality
  /// flaps constantly on mobile networks; a banner that appeared on every dip would train
  /// people to ignore the one that mattered. See [LiveKitSessionVideo.weakConnectionGrace].
  final bool isConnectionWeak;

  /// Whether **this** device is publishing its screen (`WN-229`). Distinct from
  /// [sharingScreen], which is whoever in the room is sharing — usually the notary.
  final bool isSharingScreen;

  /// Whether anyone else has been in this room at any point (`WN-202`).
  ///
  /// **Latched, never cleared.** It is the only thing that separates "your notary has not
  /// joined yet" from "your notary's connection dropped", and the second must never be
  /// claimed of someone who was never here. Once true it stays true for the call: a
  /// notary who joins and drops has still dropped.
  final bool hasSeenAnyone;

  /// Whether this device can send audio at all (`WN-200`).
  ///
  /// **The simulator fails this too**, with `AudioProcessingException(applyFailed)`. A
  /// Mute button on a microphone that never published is the same lie the camera control
  /// told before `WN-198`.
  final bool hasMicrophone;

  /// Whether this device can send video at all (`WN-198`).
  ///
  /// **False is a property of the device, not a choice the user made.** The iOS Simulator
  /// has no camera and a phone whose camera permission was denied has none it may use; in
  /// both the session still runs, and the camera control must say so rather than offering
  /// a tap that fails silently every time (WN-089, SF-08).
  final bool hasCamera;

  /// Whoever is sharing a screen, if anyone (`WN-204`).
  VideoParticipant? get sharingScreen {
    for (final VideoParticipant p in participants) {
      if (p.isSharingScreen) return p;
    }
    return null;
  }

  /// The other people in the room. A notarial session with nobody else in it is a user
  /// waiting, which is a different screen from a session in progress.
  List<VideoParticipant> get remotes =>
      participants.where((VideoParticipant p) => !p.isLocal).toList();

  VideoParticipant? get local {
    for (final VideoParticipant p in participants) {
      if (p.isLocal) return p;
    }
    return null;
  }

  VideoRoomState copyWith({
    VideoPhase? phase,
    List<VideoParticipant>? participants,
    bool? isMicrophoneOn,
    bool? isCameraOn,
    bool? isSpeakerOn,
    bool? isSharingScreen,
    bool? hasCamera,
    bool? hasMicrophone,
    bool? hasSeenAnyone,
    int? reconnectAttempt,
    int? reconnectAttemptLimit,
    bool? isConnectionWeak,
  }) => VideoRoomState(
    phase: phase ?? this.phase,
    participants: participants ?? this.participants,
    isMicrophoneOn: isMicrophoneOn ?? this.isMicrophoneOn,
    isCameraOn: isCameraOn ?? this.isCameraOn,
    isSpeakerOn: isSpeakerOn ?? this.isSpeakerOn,
    isSharingScreen: isSharingScreen ?? this.isSharingScreen,
    hasCamera: hasCamera ?? this.hasCamera,
    hasMicrophone: hasMicrophone ?? this.hasMicrophone,
    hasSeenAnyone: hasSeenAnyone ?? this.hasSeenAnyone,
    reconnectAttempt: reconnectAttempt ?? this.reconnectAttempt,
    reconnectAttemptLimit: reconnectAttemptLimit ?? this.reconnectAttemptLimit,
    isConnectionWeak: isConnectionWeak ?? this.isConnectionWeak,
  );
}

/// Where the call has got to.
///
/// **`reconnecting` is its own phase, not a kind of connected.** A notarial act with a
/// dropped leg is not a session in progress, and a screen that hides the difference lets a
/// user carry on signing into a room nobody is receiving.
enum VideoPhase {
  idle,
  connecting,
  connected,
  reconnecting,
  disconnected,

  /// The room threw us out without the session being over (`WN-230`).
  ///
  /// Its own phase because [disconnected] renders as "Your session is finished", and for
  /// an involuntary drop that sentence is false in the costliest direction: the session is
  /// still running, the notary is still in it, and the user who believes it finished walks
  /// away from a booked appointment mid-act.
  dropped,
  failed,
}

/// Which phase a disconnect actually is, from the reason LiveKit gives (`WN-230`).
///
/// **The reason was being discarded** — `(_) =>` — so every way of losing the room drew
/// the same "finished" screen. The one that surfaced it: a tester signed into the same
/// account in the web meeting tab and on the phone. The identity in the join token is the
/// user id, so the two devices fight over one slot — each join kicks the other with
/// [DisconnectReason.duplicateIdentity], the web tab rejoins itself automatically, and the
/// phone loses every round. It then reported "Your session is finished" while the server
/// showed the appointment still `in_session` and the room not ended.
///
/// Only an ending the server meant is an ending: the room being deleted (the notary closed
/// the session) or ourselves hanging up. Everything else — displaced by a second device, a
/// join that failed after the signal connected, a server shutting down, a reason this build
/// does not know — is a drop, and a drop offers the way back in rather than a verdict.
VideoPhase phaseForDisconnect(DisconnectReason? reason) => switch (reason) {
  DisconnectReason.roomDeleted ||
  DisconnectReason.clientInitiated ||
  // Removed by the room's owner. For a notarial session that is the notary's decision,
  // which is an ending, not an accident.
  DisconnectReason.participantRemoved => VideoPhase.disconnected,
  _ => VideoPhase.dropped,
};

/// The call, as VID-2 needs it (INT-04).
abstract interface class SessionVideo {
  /// Emits on every change: participants, tracks, speaking, phase.
  Stream<VideoRoomState> get changes;

  VideoRoomState get state;

  /// Joins the room the ticket names. Completes once connected or failed.
  ///
  /// [publishCamera] false joins with voice alone — NFR-OFF-05's audio-only session, which
  /// the lobby offers when the camera check has failed or the link will not carry video.
  Future<void> connect(JoinTicket ticket, {bool publishCamera = true});

  Future<void> setMicrophone({required bool on});
  Future<void> setCamera({required bool on});
  Future<void> setSpeaker({required bool on});

  /// Publishes or stops publishing this device's screen (`WN-229`).
  ///
  /// The platform's own consent dialog decides whether it starts — on Android that is the
  /// `MediaProjection` prompt, which cannot be bypassed — so the answer is read back from
  /// the publish rather than assumed.
  ///
  /// [notificationTitle] and [notificationBody] are the words Android shows in the
  /// permanent notification the foreground service is required to post. They are passed in
  /// rather than written here because they are user-visible copy and belong to the
  /// catalogue (NFR-LOC-01), and this layer has no `BuildContext` to read it from.
  Future<void> setScreenShare({
    required bool on,
    required String notificationTitle,
    required String notificationBody,
  });

  /// Swaps front and back cameras. A document held up to a phone is the reason.
  Future<void> flipCamera();

  Future<void> disconnect();
}

/// The shipped implementation, over LiveKit (`WN-192`).
///
/// **The token is never logged.** It is a capability — whoever holds it can enter a
/// notarial session — and `JoinTicket.toString` already refuses to print it (SEC-03). The
/// diagnostics here name the room and the phase and nothing else.
class LiveKitSessionVideo implements SessionVideo {
  LiveKitSessionVideo({
    @visibleForTesting
    Future<bool> Function()? requestCapturePermissionOverride,
    @visibleForTesting
    Future<bool> Function({required String title, required String body})?
    startCaptureServiceOverride,
    @visibleForTesting Future<void> Function()? stopCaptureServiceOverride,
    @visibleForTesting
    Future<void> Function(bool on)? screenShareEnableOverride,
    @visibleForTesting int screenShareMaxAttempts = 5,
    @visibleForTesting
    Duration screenShareRetryDelay = const Duration(milliseconds: 300),
  }) : _requestCapturePermissionOverride = requestCapturePermissionOverride,
       _startCaptureServiceOverride = startCaptureServiceOverride,
       _stopCaptureServiceOverride = stopCaptureServiceOverride,
       _screenShareEnableOverride = screenShareEnableOverride,
       _screenShareMaxAttempts = screenShareMaxAttempts,
       _screenShareRetryDelay = screenShareRetryDelay;

  // **Test-only seams, PLAT-1 fix 2.** `setScreenShare`'s Android path talks to three real
  // things this class cannot fake on its own: the system consent dialog (`Helper`), the
  // `flutter_background` foreground-service plugin, and `_room`'s own
  // `setScreenShareEnabled` call. All three are also gated on `Platform.isAndroid`, which
  // is false on the machine tests run on — so without these overrides every test host
  // silently no-ops through them and the retry loop below is never actually exercised.
  final Future<bool> Function()? _requestCapturePermissionOverride;
  final Future<bool> Function({required String title, required String body})?
  _startCaptureServiceOverride;
  final Future<void> Function()? _stopCaptureServiceOverride;
  final Future<void> Function(bool on)? _screenShareEnableOverride;
  final int _screenShareMaxAttempts;
  final Duration _screenShareRetryDelay;

  Room? _room;
  EventsListener<RoomEvent>? _events;
  final StreamController<VideoRoomState> _changes =
      StreamController<VideoRoomState>.broadcast();

  VideoRoomState _state = const VideoRoomState();

  @override
  Stream<VideoRoomState> get changes => _changes.stream;

  @override
  VideoRoomState get state => _state;

  void _emit(VideoRoomState next) {
    _state = next;
    if (!_changes.isClosed) _changes.add(next);
  }

  /// How long the link must stay bad before the screen says anything (`QA-SESS-2` F2).
  ///
  /// **Eight seconds, and the delay is the feature.** `ConnectionQuality` on a mobile
  /// network dips to `poor` for a second or two routinely — walking past a lift shaft does
  /// it — and a banner offering to drop the user's camera every time would be noise during
  /// a legal proceeding, and would be ignored by the time it was true. Long enough that a
  /// blip passes; short enough that someone whose act has genuinely become unwatchable is
  /// offered a way to keep going.
  static const Duration weakConnectionGrace = Duration(seconds: 8);

  Timer? _weakLink;

  /// Turns a stream of quality readings into one sustained verdict.
  ///
  /// Recovery is immediate and the warning is not: the moment the link is good again the
  /// banner goes, because a stale warning about a problem that has passed is the thing
  /// that makes the next one unbelievable.
  void _onQuality(ConnectionQuality quality) {
    final bool bad =
        quality == ConnectionQuality.poor || quality == ConnectionQuality.lost;
    if (!bad) {
      _weakLink?.cancel();
      _weakLink = null;
      if (_state.isConnectionWeak) {
        _emit(_state.copyWith(isConnectionWeak: false));
      }
      return;
    }
    // Already bad, already counting, or already said so: nothing to restart.
    if (_state.isConnectionWeak || _weakLink != null) return;
    _weakLink = Timer(weakConnectionGrace, () {
      _weakLink = null;
      QDiagnostics.debugPrint(
        '[session] connection weak for ${weakConnectionGrace.inSeconds}s',
      );
      _emit(_state.copyWith(isConnectionWeak: true));
    });
  }

  @override
  Future<void> connect(JoinTicket ticket, {bool publishCamera = true}) async {
    _emit(_state.copyWith(phase: VideoPhase.connecting));
    try {
      final Room room = Room(
        roomOptions: const RoomOptions(
          // Adaptive streaming drops the resolution of tiles that are small or off-screen.
          // On a phone on mobile data during a legal proceeding, that is the difference
          // between a call that holds and one that stutters.
          adaptiveStream: true,
          dynacast: true,
        ),
      );
      _room = room;

      final EventsListener<RoomEvent> events = room.createListener();
      _events = events;
      // One handler for everything that changes who is on screen. Registering per-event
      // handlers that each rebuild the same list is how two of them drift apart.
      events
        ..on<ParticipantConnectedEvent>((_) => _refresh())
        ..on<ParticipantDisconnectedEvent>((_) => _refresh())
        ..on<TrackSubscribedEvent>((_) => _refresh())
        ..on<TrackUnsubscribedEvent>((_) => _refresh())
        ..on<TrackMutedEvent>((_) => _refresh())
        ..on<TrackUnmutedEvent>((_) => _refresh())
        ..on<LocalTrackPublishedEvent>((_) => _refresh())
        ..on<LocalTrackUnpublishedEvent>((_) => _refresh())
        ..on<ActiveSpeakersChangedEvent>((_) => _refresh())
        ..on<RoomReconnectingEvent>(
          (_) => _emit(_state.copyWith(phase: VideoPhase.reconnecting)),
        )
        // **The attempt counter's only honest source** (`QA-SESS-2` F1). The reconnecting
        // overlay has always promised "Attempt N of 3" and always read a field nothing
        // wrote, so it said "Attempt 0 of 3" for the whole of every reconnect — a user
        // could not tell a retry in progress from one that had silently given up. The SDK
        // is the thing retrying, so it is the thing that knows; this event is its report.
        ..on<RoomAttemptReconnectEvent>((RoomAttemptReconnectEvent event) {
          QDiagnostics.debugPrint(
            '[session] reconnect attempt ${event.attempt}'
            ' of ${event.maxAttemptsRetry}',
          );
          _emit(
            _state.copyWith(
              phase: VideoPhase.reconnecting,
              reconnectAttempt: event.attempt,
              reconnectAttemptLimit: event.maxAttemptsRetry,
            ),
          );
        })
        ..on<RoomReconnectedEvent>((_) {
          // Cleared on success, or the next interruption opens mid-count on the last one.
          _emit(
            _state.copyWith(phase: VideoPhase.connected, reconnectAttempt: 0),
          );
          _refresh();
        })
        // **VID-2 AC3's trigger, which never existed** (`QA-SESS-2` F2). The criterion asks
        // for an audio-only fallback when the connection degrades; the only thing that
        // could ask for one keyed on `CheckFailure.connectionWeak`, which
        // `ConnectionCheck.measure()` has never returned. So the fallback was unreachable
        // by any route. This is the measurement it was missing, taken from the only party
        // that can see the link: the server's own view of this participant.
        //
        // Only **our own** quality counts. The notary's bad line is not something this
        // device can fix by dropping its camera, and offering that would be telling the
        // user to give up their video for somebody else's problem.
        ..on<ParticipantConnectionQualityUpdatedEvent>((
          ParticipantConnectionQualityUpdatedEvent event,
        ) {
          if (event.participant.sid != room.localParticipant?.sid) return;
          _onQuality(event.connectionQuality);
        })
        ..on<RoomDisconnectedEvent>((RoomDisconnectedEvent event) {
          // Says why, before deciding what it means — the reason is the diagnosis, and it
          // was being thrown away (`WN-230`).
          QDiagnostics.debugPrint(
            '[session] disconnected: reason=${event.reason?.name ?? 'none'}',
          );
          _emit(_state.copyWith(phase: phaseForDisconnect(event.reason)));
        });

      await room.connect(ticket.livekitUrl, ticket.token);

      // **Connected first, published second, and a failure to publish is not a failure to
      // connect** (`WN-193`). These were inside the same `try` as `connect`, so a camera
      // that would not start took the whole session down — which is what the iOS Simulator
      // does, having no camera at all, and what a *denied camera permission* does on a real
      // phone. A client who cannot show video can still be heard, and NFR-OFF-05 already
      // says audio alone is a session that counts.
      // **Not published at all on an audio-only join** (NFR-OFF-05). Publishing and then
      // muting would still open the camera, which is the one thing a user who chose to
      // join without it has asked us not to do.
      final bool camera = publishCamera
          ? await _publish(
              () => room.localParticipant?.setCameraEnabled(true),
              what: 'camera',
            )
          : false;
      final bool microphone = await _publish(
        () => room.localParticipant?.setMicrophoneEnabled(true),
        what: 'microphone',
      );

      _emit(
        _state.copyWith(
          phase: VideoPhase.connected,
          isCameraOn: camera,
          isMicrophoneOn: microphone,
          // A camera that would not publish is one this session does not have. Recorded
          // once here rather than re-probed, so the answer cannot change under the user
          // mid-call and leave the control disagreeing with the tracks.
          //
          // **A camera we never asked for is not a missing one.** On an audio-only join
          // it stays available, so the control offers video back rather than reporting
          // hardware that is sitting right there — and if it then fails, `setCamera`
          // records that the same way this line would have.
          hasCamera: publishCamera ? camera : true,
          hasMicrophone: microphone,
        ),
      );
      _refresh();
      QDiagnostics.debugPrint('[session] connected to ${ticket.roomName}');
    } on Object catch (error) {
      QDiagnostics.debugPrint('[session] could not connect: $error');
      _emit(_state.copyWith(phase: VideoPhase.failed));
    }
  }

  /// Publishes one track, reporting whether it went out rather than throwing.
  ///
  /// The controls read the result, so a camera that never started shows as off — which is
  /// true — instead of showing as on over a black rectangle.
  static Future<bool> _publish(
    Future<void>? Function() enable, {
    required String what,
  }) async {
    try {
      await enable();
      return true;
    } on Object catch (error) {
      QDiagnostics.debugPrint('[session] no $what: $error');
      return false;
    }
  }

  /// Splits published video tracks into the camera and the shared screen (`WN-204`).
  ///
  /// **Generic, and therefore actually testable.** The first version of this lived inline
  /// and the test that guarded it asserted only that `TrackSource.screenShareVideo` was
  /// *mentioned* — so routing a shared screen into the camera slot broke the app and
  /// failed nothing. A rule worth having is a rule something can exercise with real
  /// values.
  ///
  /// An unlabelled video track is treated as a camera rather than dropped: showing it
  /// somewhere beats showing the user nothing.
  @visibleForTesting
  static ({T? camera, T? screen}) sortBySource<T>(
    Iterable<({TrackSource source, T track})> published,
  ) {
    T? camera;
    T? screen;
    for (final ({TrackSource source, T track}) pub in published) {
      switch (pub.source) {
        case TrackSource.screenShareVideo:
          screen ??= pub.track;
        case TrackSource.camera:
        case TrackSource.unknown:
        case TrackSource.microphone:
        case TrackSource.screenShareAudio:
          camera ??= pub.track;
      }
    }
    return (camera: camera, screen: screen);
  }

  void _refresh() {
    final Room? room = _room;
    if (room == null) return;
    final List<VideoParticipant> people = <VideoParticipant>[
      if (room.localParticipant case final LocalParticipant me)
        _describe(me, isLocal: true),
      for (final RemoteParticipant other in room.remoteParticipants.values)
        _describe(other, isLocal: false),
    ];
    _emit(
      _state.copyWith(
        participants: people,
        // Latched: `copyWith` cannot set it back to false, and nothing else writes it.
        hasSeenAnyone:
            _state.hasSeenAnyone ||
            people.any((VideoParticipant p) => !p.isLocal),
      ),
    );
  }

  static VideoParticipant _describe(Participant p, {required bool isLocal}) {
    VideoTrack? camera;
    VideoTrack? screen;
    // **Sorted by source, not by order** (`WN-204`). `videoTrackPublications` has no
    // defined ordering between a camera and a shared screen, so taking the first match
    // decided which one the client saw by luck.
    final ({VideoTrack? camera, VideoTrack? screen}) sorted =
        sortBySource(<({TrackSource source, VideoTrack track})>[
          for (final TrackPublication<Track> pub in p.videoTrackPublications)
            if (pub.subscribed && !pub.muted && pub.track is VideoTrack)
              (source: pub.source, track: pub.track! as VideoTrack),
        ]);
    camera = sorted.camera;
    screen = sorted.screen;
    final VideoTrack? video = camera;
    final bool muted =
        p.audioTrackPublications.isEmpty ||
        p.audioTrackPublications.every(
          (TrackPublication<Track> pub) => pub.muted,
        );
    return VideoParticipant(
      identity: p.identity,
      // The server puts the person's name on the token, so this is what the notary and the
      // client have actually agreed to be called — never an id.
      name: p.name.isNotEmpty ? p.name : p.identity,
      isLocal: isLocal,
      isSpeaking: p.isSpeaking,
      hasVideo: video != null || screen != null,
      isMuted: muted,
      track: video,
      screenShare: screen,
    );
  }

  @override
  Future<void> setMicrophone({required bool on}) async {
    // Nothing to unmute. Retrying a publish that already failed logs the same error on
    // every tap and changes nothing (`WN-200`).
    if (!_state.hasMicrophone) return;
    final bool ok = await _publish(
      () => _room?.localParticipant?.setMicrophoneEnabled(on),
      what: 'microphone',
    );
    _emit(_state.copyWith(isMicrophoneOn: on && ok, hasMicrophone: ok || !on));
    _refresh();
  }

  @override
  Future<void> setCamera({required bool on}) async {
    // **Nothing to turn on.** Retrying a publish that already failed once cannot succeed
    // and would log an identical failure on every tap; the screen disables the control
    // instead and says why.
    if (!_state.hasCamera) return;
    final bool ok = await _publish(
      () => _room?.localParticipant?.setCameraEnabled(on),
      what: 'camera',
    );
    _emit(_state.copyWith(isCameraOn: on && ok, hasCamera: ok || !on));
    _refresh();
  }

  @override
  Future<void> setScreenShare({
    required bool on,
    required String notificationTitle,
    required String notificationBody,
  }) async {
    // **The user's answer to the system prompt is the truth, not the request** (`WN-229`).
    // Declining the consent dialog is an ordinary outcome and not a fault: the state stays
    // off rather than showing a share that is not happening. A notice claiming the screen
    // is being shared when it is not is the one error here that costs privacy rather than
    // a tap.
    if (on) {
      // **Consent first, in this order, because LiveKit's own README says so.** Android
      // refuses MediaProjection unless a foreground service is already running, and the
      // service must not be started before the user has agreed to be captured — starting
      // it first would post a "sharing your screen" notification over a share that never
      // began.
      final bool granted = await _requestCapturePermission();
      if (!granted) {
        _emit(_state.copyWith(isSharingScreen: false));
        return;
      }
      final bool serviceReady = await _startCaptureService(
        title: notificationTitle,
        body: notificationBody,
      );
      if (!serviceReady) {
        _emit(_state.copyWith(isSharingScreen: false));
        return;
      }
    }

    // **Retried only when turning on** (PLAT-1 fix 2). Turning off is a track removal,
    // not a MediaProjection request, so the foreground-service race below cannot happen
    // on that path — it keeps the single-attempt behaviour unchanged.
    final bool ok = on
        ? await _publishScreenShareOn()
        : await _publish(() => _screenShareEnable(false), what: 'screen share');

    // Released whether the publish succeeded or not: a foreground service outliving the
    // share it exists for is a permanent notification the user cannot dismiss.
    if (!on || !ok) await _stopCaptureService();

    _emit(_state.copyWith(isSharingScreen: on && ok));
    _refresh();
  }

  /// Publishes the screen share, retrying only Android's foreground-service start race
  /// (PLAT-1 fix 2, `WN-229`).
  ///
  /// **The race.** `flutter_background` 1.3.1's `enableBackgroundExecution` reports the
  /// media-projection foreground service started as soon as it has *called*
  /// `Context.startForegroundService` — see
  /// `flutter_background-1.3.1/android/.../FlutterBackgroundPlugin.kt:159-165`, which
  /// calls `startForegroundService(intent)` then immediately `result.success(true)`. It
  /// does not wait for `IsolateHolderService.onStartCommand` to actually call
  /// `startForeground(..., FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)`, which happens on
  /// the Android side, asynchronously, after this plugin call has already returned. A
  /// screen-share publish issued in that gap is refused by `MediaProjectionManager` with a
  /// `SecurityException`, which surfaces here (through livekit_client and flutter_webrtc's
  /// `MediaDeviceNative.getDisplayMedia`, which re-throws a `PlatformException` as a plain
  /// string) as:
  ///
  /// `Unable to getDisplayMedia: Media projections require a foreground service of type
  /// ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION`
  ///
  /// **No cleaner signal exists to wait on instead.** `FlutterBackground.
  /// isBackgroundExecutionEnabled` — the only other state the plugin exposes — flips true
  /// at the exact same "the plugin call returned" moment this races against
  /// (`flutter_background-1.3.1/lib/src/flutter_background.dart:56`), not when the service
  /// has actually reached the foreground. Reaching a real signal would mean patching the
  /// plugin's Kotlin to report `onStartCommand`'s own `startForeground` call back over the
  /// channel, which is a native change to a third-party dependency for a race that a
  /// bounded retry already closes cheaply.
  ///
  /// So this retries **only** [isForegroundServiceRace], up to
  /// [_screenShareMaxAttempts] times, waiting [_screenShareRetryDelay] between attempts.
  /// Any other failure is left exactly as before this fix: one attempt, then give up.
  Future<bool> _publishScreenShareOn() async {
    for (int attempt = 1; attempt <= _screenShareMaxAttempts; attempt++) {
      try {
        await _screenShareEnable(true);
        return true;
      } on Object catch (error) {
        final bool isRace = isForegroundServiceRace(error);
        final bool hasAttemptsLeft = attempt < _screenShareMaxAttempts;
        if (!isRace || !hasAttemptsLeft) {
          QDiagnostics.debugPrint('[session] no screen share: $error');
          return false;
        }
        QDiagnostics.debugPrint(
          '[session] screen share attempt $attempt/$_screenShareMaxAttempts hit the '
          'foreground-service start race, retrying: $error',
        );
        await Future<void>.delayed(_screenShareRetryDelay);
      }
    }
    return false;
  }

  /// Whether [error] is the specific Android foreground-service race
  /// [_publishScreenShareOn] retries — never a stand-in for "any screen-share failure".
  /// Matched on the message rather than a type because flutter_webrtc re-throws the
  /// underlying `PlatformException` as a plain `String` (see the doc comment above).
  @visibleForTesting
  static bool isForegroundServiceRace(Object error) {
    final String message = error.toString();
    return message.contains('foreground service') ||
        message.contains('FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION');
  }

  /// The actual `setScreenShareEnabled` call, or the injected test double.
  Future<void> _screenShareEnable(bool on) {
    final Future<void> Function(bool on)? override = _screenShareEnableOverride;
    if (override != null) return override(on);
    return _room?.localParticipant?.setScreenShareEnabled(on) ??
        Future<void>.value();
  }

  /// Android's screen-capture consent. True on platforms that do not ask.
  Future<bool> _requestCapturePermission() async {
    final Future<bool> Function()? override = _requestCapturePermissionOverride;
    if (override != null) return override();
    if (!Platform.isAndroid) return true;
    try {
      return await Helper.requestCapturePermission();
    } on Object catch (error) {
      QDiagnostics.debugPrint('[session] screen capture was refused: $error');
      return false;
    }
  }

  /// Starts the media-projection foreground service Android requires.
  Future<bool> _startCaptureService({
    required String title,
    required String body,
  }) async {
    final Future<bool> Function({required String title, required String body})?
    override = _startCaptureServiceOverride;
    if (override != null) return override(title: title, body: body);
    if (!Platform.isAndroid) return true;
    try {
      final bool initialised = await FlutterBackground.initialize(
        androidConfig: FlutterBackgroundAndroidConfig(
          notificationTitle: title,
          notificationText: body,
          notificationImportance: AndroidNotificationImportance.normal,
        ),
      );
      if (!initialised) return false;
      return await FlutterBackground.enableBackgroundExecution();
    } on Object catch (error) {
      QDiagnostics.debugPrint(
        '[session] the capture service did not start: $error',
      );
      return false;
    }
  }

  Future<void> _stopCaptureService() async {
    final Future<void> Function()? override = _stopCaptureServiceOverride;
    if (override != null) return override();
    if (!Platform.isAndroid) return;
    try {
      if (FlutterBackground.isBackgroundExecutionEnabled) {
        await FlutterBackground.disableBackgroundExecution();
      }
    } on Object catch (error) {
      QDiagnostics.debugPrint(
        '[session] the capture service did not stop: $error',
      );
    }
  }

  @override
  Future<void> setSpeaker({required bool on}) async {
    // Loudspeaker rather than earpiece. A notarial session is two people talking while
    // looking at a screen, which is a speakerphone call, not a phone held to an ear.
    await AudioManager.instance.setSpeakerOutputPreferred(on);
    _emit(_state.copyWith(isSpeakerOn: on));
  }

  @override
  Future<void> flipCamera() async {
    final LocalParticipant? me = _room?.localParticipant;
    if (me == null) return;
    for (final TrackPublication<Track> pub in me.videoTrackPublications) {
      final Track? track = pub.track;
      if (track is LocalVideoTrack) {
        final List<MediaDevice> cameras = await Hardware.instance.videoInputs();
        if (cameras.length < 2) return;
        final MediaDevice current = cameras.firstWhere(
          (MediaDevice d) => d.deviceId == track.currentOptions.deviceId,
          orElse: () => cameras.first,
        );
        final MediaDevice next = cameras.firstWhere(
          (MediaDevice d) => d.deviceId != current.deviceId,
          orElse: () => current,
        );
        await track.switchCamera(next.deviceId);
        _refresh();
        return;
      }
    }
  }

  @override
  Future<void> disconnect() async {
    // Order matters: stop listening before tearing the room down, or a disconnect event
    // arrives at a handler reading a room that is already gone.
    _weakLink?.cancel();
    _weakLink = null;
    await _events?.dispose();
    _events = null;
    await _room?.disconnect();
    await _room?.dispose();
    _room = null;
    _emit(_state.copyWith(phase: VideoPhase.disconnected));
  }
}

/// Used where a call must not be attempted.
///
/// Reports `failed` rather than throwing, so the screen draws its own unavailable state —
/// the one that offers a person — instead of an error the user cannot act on.
class UnavailableSessionVideo implements SessionVideo {
  UnavailableSessionVideo();

  final StreamController<VideoRoomState> _changes =
      StreamController<VideoRoomState>.broadcast();

  @override
  Stream<VideoRoomState> get changes => _changes.stream;

  @override
  VideoRoomState get state => const VideoRoomState(phase: VideoPhase.failed);

  @override
  Future<void> connect(JoinTicket ticket, {bool publishCamera = true}) async {
    if (!_changes.isClosed) _changes.add(state);
  }

  @override
  Future<void> setMicrophone({required bool on}) async {}
  @override
  Future<void> setCamera({required bool on}) async {}

  @override
  Future<void> setScreenShare({
    required bool on,
    required String notificationTitle,
    required String notificationBody,
  }) async {}
  @override
  Future<void> setSpeaker({required bool on}) async {}
  @override
  Future<void> flipCamera() async {}
  @override
  Future<void> disconnect() async {}
}

/// Renders one participant's video, or nothing when they have no track.
///
/// A thin wrapper so VID-2's screen never imports the SDK directly — the same reason
/// [VideoParticipant] exists.
class ParticipantVideo extends StatelessWidget {
  const ParticipantVideo({
    super.key,
    required this.participant,
    this.mirror,
    this.showScreenShare = false,
  });

  final VideoParticipant participant;

  /// Render their shared screen rather than their camera (`WN-204`).
  final bool showScreenShare;

  /// Defaults to mirroring the local view only. Seeing yourself un-mirrored is disorienting;
  /// seeing the notary mirrored would flip any document they hold up.
  final bool? mirror;

  @override
  Widget build(BuildContext context) {
    final VideoTrack? track = showScreenShare
        ? participant.screenShare
        : participant.track;
    if (track == null) return const SizedBox.shrink();
    return VideoTrackRenderer(
      track,
      // **A shared screen is `contain`, never `cover`.** Cropping a document to fill the
      // frame can cut off the very clause the client is being asked to sign.
      fit: showScreenShare ? VideoViewFit.contain : VideoViewFit.cover,
      mirrorMode: (!showScreenShare && (mirror ?? participant.isLocal))
          ? VideoViewMirrorMode.mirror
          : VideoViewMirrorMode.off,
    );
  }
}
