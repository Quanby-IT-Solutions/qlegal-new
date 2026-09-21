import 'package:flutter/foundation.dart';

/// One instruction in the liveness sequence (FR-ON-09, SF-18).
///
/// **A closed sequence, delivered one at a time.** SF-18 permits one instruction on screen
/// at a time, and this is why the sequence is a list of steps rather than a paragraph: the
/// user this screen most often excludes is the one who cannot hold three instructions in
/// mind while a camera watches them.
enum LivenessStep {
  /// The starting position, before anything is asked of the user.
  centre('centre'),

  /// Annex A screen 9's own instruction.
  turnRight('turn_right'),

  turnLeft('turn_left');

  const LivenessStep(this.wireName);

  final String wireName;

  /// Where this step sits, 1-based, for the progress dots.
  int get position => index + 1;

  static int get count => LivenessStep.values.length;
}

/// Why a liveness attempt failed.
///
/// Same shape and the same gap as ONB-8's rejection reasons: the provider's callback
/// carries a status and not a cause (`R-22`), so everything resolves to [unclear] and the
/// copy says what to change without claiming to know what went wrong.
enum LivenessFailure {
  faceNotFound('face_not_found'),
  tooFast('too_fast'),
  tooDark('too_dark'),

  /// Declined without a reason. **The honest default.**
  unclear('unclear');

  const LivenessFailure(this.wireName);

  final String wireName;
}

/// The outcome of a liveness attempt.
@immutable
sealed class LivenessOutcome {
  const LivenessOutcome();

  const factory LivenessOutcome.passed() = LivenessPassed;
  const factory LivenessOutcome.failed(LivenessFailure reason) = LivenessFailed;

  /// The provider wants a human to look. ONB-10 shows this as its pending state, per
  /// ONB-9's technical note.
  const factory LivenessOutcome.needsReview() = LivenessNeedsReview;

  const factory LivenessOutcome.cancelled() = LivenessCancelled;
}

final class LivenessPassed extends LivenessOutcome {
  const LivenessPassed();
}

final class LivenessFailed extends LivenessOutcome {
  const LivenessFailed(this.reason);

  final LivenessFailure reason;
}

final class LivenessNeedsReview extends LivenessOutcome {
  const LivenessNeedsReview();
}

final class LivenessCancelled extends LivenessOutcome {
  const LivenessCancelled();
}

/// How long the readiness cue lasts before capture begins (AC 3).
///
/// Unhurried is the requirement rather than the adjective: the user this screen is written
/// for needs time to find the camera, sit still, and understand that something is about to
/// happen. A cue shorter than this is a jump scare.
const Duration kLivenessReadinessCue = Duration(seconds: 3);

/// Attempts before help is offered without being asked (SF-29, AC 5).
///
/// The same threshold ONB-8 uses, because a user who has just failed ID capture three
/// times and liveness three times should meet one consistent rule rather than two.
const int kLivenessAttemptsBeforeHelp = 3;

/// The floor SF-23 puts under any inactivity timeout on this screen.
///
/// Named at the screen that most tempts a short one: a camera held open is expensive, and
/// five minutes of someone struggling to position their face is exactly the case the
/// requirement protects.
const Duration kLivenessMinimumTimeout = Duration(minutes: 5);
