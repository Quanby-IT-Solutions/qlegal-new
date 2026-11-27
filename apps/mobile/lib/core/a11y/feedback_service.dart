import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:mobile/services/storage/a11y_storage_service.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'feedback_service.g.dart';

/// The moments SF-32 names.
///
/// SF-32: "user-controllable **haptic** and **audio** feedback for key confirmations
/// (capture taken, step completed, error)". The enum is that list rather than a general
/// "vibrate now" API, so a screen asks for the *meaning* and the policy decides the
/// intensity — and so the set of moments the app gives feedback for stays reviewable.
enum FeedbackMoment {
  /// A photo or signature was captured (ONB-8, ONB-9, VID-2).
  captureTaken,

  /// A step finished and the user has moved forward.
  stepCompleted,

  /// Something failed and needs attention. Distinguished by a heavier haptic, because a
  /// success and a failure that feel identical are worse than no feedback at all.
  error,

  /// A selection changed — a step in the text-size control, a nav destination. The
  /// lightest of the four; frequent enough that anything heavier becomes noise.
  selection,
}

/// Haptic and audio feedback (SF-32).
///
/// **Both channels are checked against the user's toggles on every call.** The
/// alternative — checking at the call site — is how a screen ends up buzzing for a user
/// who turned it off, and there will be a lot of call sites.
///
/// The liveness check (FR-ON-09) delivers its instructions through here too: SF-32 says
/// "multi-modal instruction delivery in the liveness check MUST honour these settings",
/// so ONB-9 must not reach for `HapticFeedback` directly.
class FeedbackService {
  const FeedbackService({
    required this.hapticEnabled,
    required this.soundEnabled,
  });

  final bool hapticEnabled;
  final bool soundEnabled;

  /// Fires the feedback for [moment], honouring both toggles.
  Future<void> fire(FeedbackMoment moment) async {
    if (hapticEnabled) await _haptic(moment);
    if (soundEnabled) await _sound(moment);
  }

  Future<void> _haptic(FeedbackMoment moment) {
    return switch (moment) {
      // A capture is a definite, physical event — the heavier impact matches it.
      FeedbackMoment.captureTaken => HapticFeedback.mediumImpact(),
      FeedbackMoment.stepCompleted => HapticFeedback.lightImpact(),
      FeedbackMoment.error => HapticFeedback.heavyImpact(),
      FeedbackMoment.selection => HapticFeedback.selectionClick(),
    };
  }

  Future<void> _sound(FeedbackMoment moment) {
    // `SystemSoundType` carries only `click` and `alert`, which is a real platform
    // limitation rather than a shortcut: mapping four moments onto two sounds is the most
    // the OS offers without bundling audio assets, and bundling them is a Copy Deck and
    // brand decision (DES-07) that has not been made. Recorded rather than papered over.
    return switch (moment) {
      FeedbackMoment.error => SystemSound.play(SystemSoundType.alert),
      _ => SystemSound.play(SystemSoundType.click),
    };
  }
}

/// The feedback service configured from the user's toggles.
@riverpod
FeedbackService feedbackService(Ref ref) => FeedbackService(
  hapticEnabled: ref.watch(hapticEnabledProvider),
  soundEnabled: ref.watch(soundEnabledProvider),
);

/// Whether haptic feedback is on (SF-32). **SET-1 surfaces this toggle** (FR-SET-03).
@Riverpod(keepAlive: true)
class HapticEnabled extends _$HapticEnabled {
  @override
  bool build() => ref.watch(a11yStorageServiceProvider).getHapticEnabled();

  Future<void> set({required bool enabled}) async {
    await ref
        .read(a11yStorageServiceProvider)
        .setHapticEnabled(enabled: enabled);
    state = enabled;
  }
}

/// Whether audio feedback is on (SF-32). **SET-1 surfaces this toggle** (FR-SET-03).
@Riverpod(keepAlive: true)
class SoundEnabled extends _$SoundEnabled {
  @override
  bool build() => ref.watch(a11yStorageServiceProvider).getSoundEnabled();

  Future<void> set({required bool enabled}) async {
    await ref
        .read(a11yStorageServiceProvider)
        .setSoundEnabled(enabled: enabled);
    state = enabled;
  }
}

/// Records what feedback was requested, for tests.
///
/// SF-32's verification method is "functional test", and a haptic cannot be observed from
/// a widget test — the platform channel is a no-op there. Overriding this in a test is how
/// "the error path fires the error haptic, and nothing at all when the toggle is off"
/// becomes provable rather than asserted.
@visibleForTesting
class RecordingFeedbackService extends FeedbackService {
  RecordingFeedbackService({
    super.hapticEnabled = true,
    super.soundEnabled = true,
  });

  final List<FeedbackMoment> haptics = <FeedbackMoment>[];
  final List<FeedbackMoment> sounds = <FeedbackMoment>[];

  /// Records instead of reaching the platform channels, which are no-ops under test.
  /// The toggle logic is the real one — it is what the tests are checking.
  @override
  Future<void> fire(FeedbackMoment moment) async {
    if (hapticEnabled) haptics.add(moment);
    if (soundEnabled) sounds.add(moment);
  }
}
