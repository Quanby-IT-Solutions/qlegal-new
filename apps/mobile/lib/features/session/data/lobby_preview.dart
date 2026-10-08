import 'dart:async';

import 'package:clock/clock.dart';
import 'package:flutter/widgets.dart';
import 'package:livekit_client/livekit_client.dart';

import 'package:mobile/core/security/diagnostics.dart';

/// How far the lobby's own camera and microphone test has got (VID-1, FR-VID-02).
enum LobbyPreviewPhase {
  /// Not asked for yet.
  idle,

  /// The devices are being opened.
  starting,

  /// At least one of them is live.
  running,

  /// Neither could be opened — no permission, no camera, or another app holding it.
  unavailable,
}

/// What the lobby can show the user about their own camera and microphone.
///
/// **The two confirmations were the whole check, and nothing backed them** (`WN-280`).
/// FR-VID-02 asks the user "Can you see yourself?" and "Can we hear you?" — and the screen
/// drew the questions, the buttons, and no preview and no meter. The user was being asked
/// to vouch for equipment the app never showed them, which is the opposite of what the
/// requirement is for: *"the first anyone should learn of a dead microphone is not the
/// notary asking why they are silent"*.
@immutable
class LobbyPreviewState {
  const LobbyPreviewState({
    this.phase = LobbyPreviewPhase.idle,
    this.camera,
    this.hasMicrophone = false,
    this.level = 0,
    this.hasHeardVoice = false,
  });

  final LobbyPreviewPhase phase;

  /// This device's camera, as a track the lobby can draw. Null when there is none.
  final VideoTrack? camera;

  /// Whether the microphone is open and being measured.
  final bool hasMicrophone;

  /// The loudest band of the current input, 0..1 — what the meter draws.
  final double level;

  /// Whether the microphone has heard anything above [voiceThreshold] since it opened.
  ///
  /// **The one fact the question actually needs.** A meter that twitches at a passing bus
  /// says nothing; a meter that has registered a voice is the answer to "can we hear you?"
  /// and it is the app's answer, not the user's guess.
  final bool hasHeardVoice;

  /// Above this, the input is somebody speaking rather than room noise.
  ///
  /// Chosen against the visualiser's own normalisation (bands arrive 0..1 after the
  /// native FFT), low enough for a quiet speaker on a phone held at arm's length and high
  /// enough that an empty room does not pass the check on the user's behalf.
  static const double voiceThreshold = 0.08;

  bool get isStarting => phase == LobbyPreviewPhase.starting;
  bool get hasCamera => camera != null;
  bool get isUnavailable => phase == LobbyPreviewPhase.unavailable;

  LobbyPreviewState copyWith({
    LobbyPreviewPhase? phase,
    VideoTrack? camera,
    bool clearCamera = false,
    bool? hasMicrophone,
    double? level,
    bool? hasHeardVoice,
  }) => LobbyPreviewState(
    phase: phase ?? this.phase,
    camera: clearCamera ? null : (camera ?? this.camera),
    hasMicrophone: hasMicrophone ?? this.hasMicrophone,
    level: level ?? this.level,
    hasHeardVoice: hasHeardVoice ?? this.hasHeardVoice,
  );
}

/// The lobby's device test (FR-VID-02).
///
/// A seam of its own rather than a second job for [SessionVideo]: this runs **before** any
/// token is minted and never joins a room, and the live call must not be reachable from a
/// screen whose whole purpose is to decide whether to enter it.
abstract interface class LobbyPreview {
  Stream<LobbyPreviewState> get changes;

  LobbyPreviewState get state;

  /// Opens the camera and microphone for the test. Safe to call again — a second call
  /// while running does nothing.
  Future<void> start();

  /// Releases both devices.
  ///
  /// **Called before joining, not only on the way out.** The session publishes its own
  /// camera track, and on Android a second capture of a device this still holds fails the
  /// publish rather than sharing it.
  Future<void> stop();
}

/// The shipped test, over the SDK the session itself uses.
class LiveKitLobbyPreview implements LobbyPreview {
  LiveKitLobbyPreview({Duration silenceGrace = _silenceGrace})
    : _grace = silenceGrace;

  /// How long an open microphone may send nothing at all before the test gives up on it.
  ///
  /// Not a silence threshold — a **pipeline** one. The native analyser emits a frame per
  /// audio buffer whether or not anyone is speaking, so frames arriving with every band at
  /// zero is a quiet room, and no frames arriving at all is a microphone that was never
  /// really opened. Three seconds is longer than any device takes to deliver its first
  /// buffer and shorter than a user will sit in front of a dead bar wondering.
  static const Duration _silenceGrace = Duration(seconds: 3);

  final Duration _grace;

  final StreamController<LobbyPreviewState> _changes =
      StreamController<LobbyPreviewState>.broadcast();

  LobbyPreviewState _state = const LobbyPreviewState();
  LocalVideoTrack? _camera;
  LocalAudioTrack? _microphone;
  AudioVisualizer? _visualizer;
  EventsListener<AudioVisualizerEvent>? _levels;
  bool _starting = false;
  Timer? _silence;

  /// Whether the analyser has ever sent a frame — see [_silenceGrace].
  bool _measuring = false;

  /// When the meter last reached the screen.
  ///
  /// The visualiser emits per audio frame — about a hundred times a second — and a
  /// `setState` at that rate is a rebuild budget spent on a bar chart. The level is
  /// forwarded at most every [_meterInterval]; a first voice is forwarded immediately,
  /// because that one is an answer rather than an animation.
  DateTime _lastMeter = DateTime.fromMillisecondsSinceEpoch(0);

  static const Duration _meterInterval = Duration(milliseconds: 80);

  @override
  Stream<LobbyPreviewState> get changes => _changes.stream;

  @override
  LobbyPreviewState get state => _state;

  void _emit(LobbyPreviewState next) {
    _state = next;
    if (!_changes.isClosed) _changes.add(next);
  }

  @override
  Future<void> start() async {
    if (_starting ||
        _state.phase == LobbyPreviewPhase.running ||
        _state.phase == LobbyPreviewPhase.starting) {
      return;
    }
    _starting = true;
    _emit(_state.copyWith(phase: LobbyPreviewPhase.starting));
    try {
      // **Separately, because one failing is not the other failing.** A phone with a
      // refused camera permission and a working microphone must still be able to answer
      // the audio question, and the lobby's own check rows already name which is which.
      await _openCamera();
      await _openMicrophone();
      _emit(
        _state.copyWith(
          phase: _state.hasCamera || _state.hasMicrophone
              ? LobbyPreviewPhase.running
              : LobbyPreviewPhase.unavailable,
        ),
      );
    } finally {
      _starting = false;
    }
  }

  Future<void> _openCamera() async {
    try {
      final LocalVideoTrack track = await LocalVideoTrack.createCameraTrack();
      _camera = track;
      _emit(_state.copyWith(camera: track));
    } on Object catch (error) {
      // Not fatal and not reported as a failure: the camera check row above already says
      // whether permission was refused, and this adds nothing the user can act on.
      QDiagnostics.debugPrint('[lobby] camera preview unavailable: $error');
    }
  }

  Future<void> _openMicrophone() async {
    try {
      final LocalAudioTrack track = await LocalAudioTrack.create();
      _microphone = track;
      final AudioVisualizer visualizer = createVisualizer(
        track,
        options: const AudioVisualizerOptions(barCount: _barCount),
      );
      _visualizer = visualizer;
      _levels = visualizer.createListener()
        ..on<AudioVisualizerEvent>(
          (AudioVisualizerEvent event) => _onLevels(event.event),
        );
      await visualizer.start();
      // **The meter was wired to a microphone nobody had opened** (`WN-293`).
      //
      // Reported from a device: "the bar is not moving when i speak". Creating the track
      // builds an audio source; it does not open the microphone. The SDK does that in
      // `start()` → `startCapture()`, which is the only call that reaches the native
      // `startLocalRecording` the audio device module waits for — and until the module is
      // recording, the analyser's sink is attached to a track no sample ever passes
      // through. The camera hid it: a capturer does start with its track, so the self-view
      // was live next to a bar that could not move.
      //
      // Started **after** the analyser is listening, so the first buffers are measured
      // rather than lost between the microphone opening and the sink arriving.
      await track.start();
      handleMicrophoneOpened();
    } on Object catch (error) {
      QDiagnostics.debugPrint('[lobby] microphone test unavailable: $error');
    }
  }

  /// The microphone is open; start waiting for the analyser to prove it.
  ///
  /// **Public to tests for the reason [handleBands] is**: there is no capture device on
  /// the machine the suite runs on, so the one state that says "we could not read your
  /// microphone" would otherwise be unreachable.
  @visibleForTesting
  void handleMicrophoneOpened() {
    _emit(_state.copyWith(hasMicrophone: true));
    _silence?.cancel();
    _silence = Timer(_grace, _giveUpOnMicrophone);
  }

  void _giveUpOnMicrophone() {
    if (_measuring || !_state.hasMicrophone) return;
    // The same rule the device probes keep: a check that could not run says so. A bar the
    // user is invited to speak at, which can never move, asks them to vouch for equipment
    // the app has not read — which is the defect `WN-280` was about.
    QDiagnostics.debugPrint(
      '[lobby] the microphone opened and sent nothing to measure (`WN-293`)',
    );
    _emit(_state.copyWith(hasMicrophone: false));
  }

  /// How many bands the meter asks for — the number of bars the lobby draws.
  static const int _barCount = 5;

  /// One frame from the visualiser.
  ///
  /// **Public to tests, because the only other way in is a microphone.** There is no
  /// capture device on the machine the suite runs on, so the threshold, the clamp and the
  /// throttle — the three things that decide whether "we can hear you" is ever said —
  /// would otherwise be unprovable.
  @visibleForTesting
  void handleBands(List<Object?> bands) => _onLevels(bands);

  void _onLevels(List<Object?> bands) {
    // Noted before the throttle below can discard the frame: that a frame arrived at all
    // is the fact the watchdog is waiting for, and it is not an animation.
    if (!_measuring) {
      _measuring = true;
      _silence?.cancel();
      _silence = null;
    }
    double loudest = 0;
    for (final Object? band in bands) {
      final double value = band is num ? band.toDouble().abs() : 0;
      if (value > loudest) loudest = value;
    }
    if (loudest > 1) loudest = 1;
    final bool heard =
        _state.hasHeardVoice || loudest >= LobbyPreviewState.voiceThreshold;
    final DateTime now = clock.now();
    final bool isAnswer = heard && !_state.hasHeardVoice;
    if (!isAnswer && now.difference(_lastMeter) < _meterInterval) return;
    _lastMeter = now;
    _emit(_state.copyWith(level: loudest, hasHeardVoice: heard));
  }

  @override
  Future<void> stop() async {
    _silence?.cancel();
    _silence = null;
    _measuring = false;
    _levels?.dispose();
    _levels = null;
    final AudioVisualizer? visualizer = _visualizer;
    _visualizer = null;
    if (visualizer != null) {
      try {
        await visualizer.stop();
      } on Object catch (error) {
        QDiagnostics.debugPrint('[lobby] visualiser would not stop: $error');
      }
    }
    await _release(_camera);
    await _release(_microphone);
    _camera = null;
    _microphone = null;
    _emit(const LobbyPreviewState());
  }

  Future<void> _release(LocalTrack? track) async {
    if (track == null) return;
    try {
      await track.stop();
      await track.dispose();
    } on Object catch (error) {
      QDiagnostics.debugPrint('[lobby] track would not stop: $error');
    }
  }
}

/// The test where the SDK cannot run: reports **unavailable**, never a pass.
///
/// The same rule the device probes keep (`UnavailableMediaDeviceProbe`): a check that
/// could not run says so, and says nothing about the equipment.
class UnavailableLobbyPreview implements LobbyPreview {
  const UnavailableLobbyPreview();

  @override
  Stream<LobbyPreviewState> get changes =>
      const Stream<LobbyPreviewState>.empty();

  @override
  LobbyPreviewState get state =>
      const LobbyPreviewState(phase: LobbyPreviewPhase.unavailable);

  @override
  Future<void> start() async {}

  @override
  Future<void> stop() async {}
}

/// Draws the preview's camera, mirrored, or nothing when there is none.
///
/// A thin wrapper for the same reason [ParticipantVideo] is one: the lobby screen should
/// not import a vendor's object model to draw one rectangle.
class LobbyPreviewVideo extends StatelessWidget {
  const LobbyPreviewVideo({super.key, required this.camera});

  final VideoTrack? camera;

  @override
  Widget build(BuildContext context) {
    final VideoTrack? track = camera;
    if (track == null) return const SizedBox.shrink();
    return VideoTrackRenderer(
      track,
      fit: VideoViewFit.cover,
      // Seeing yourself un-mirrored is disorienting — the same decision, and the same
      // reason, as the local tile in the session itself.
      mirrorMode: VideoViewMirrorMode.mirror,
    );
  }
}
