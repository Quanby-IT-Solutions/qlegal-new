import 'package:flutter/foundation.dart';

/// Which side of the document is being photographed (FR-ON-08 AC 4).
///
/// Each side is its own one-task screen with its own guidance, because "photograph both
/// sides" on one screen is two tasks and SF-12 permits one.
enum IdCaptureSide {
  front('front'),
  back('back');

  const IdCaptureSide(this.wireName);

  final String wireName;
}

/// Why the provider rejected a capture.
///
/// **The backend does not send this today.** `POST /onboarding/hyperverge/sdk-callback`
/// carries `{ transactionId, status }`, and `mapHypervergeStatusToDbStatus` collapses every
/// provider string to `success` / `fail` / `needs_review` — so the *reason* a photo failed
/// never reaches the client. AC 5 requires "one corrective instruction", and "fail" cannot
/// produce one: "please try again" is what an app says when it does not know, and it is
/// exactly the message that defeats the user this screen is written for. Recorded as
/// `R-22`.
///
/// This vocabulary is the specification for what the callback should carry. Until it does,
/// [IdRejectionCatalogue.reasonFor] resolves everything to [unclear] and the copy says so
/// honestly rather than inventing a cause.
enum IdRejectionReason {
  /// Motion blur or focus miss.
  blurry('blurry'),

  /// Reflection across the document.
  glare('glare'),

  /// The document is not wholly inside the frame.
  cornersCut('corners_cut'),

  /// Too little light to read the text.
  tooDark('too_dark'),

  /// A readable photo of the wrong thing.
  wrongDocument('wrong_document'),

  /// The provider declined and did not say why. **The honest default.**
  unclear('unclear');

  const IdRejectionReason(this.wireName);

  final String wireName;
}

/// The outcome of one capture attempt.
@immutable
sealed class IdCaptureOutcome {
  const IdCaptureOutcome();

  const factory IdCaptureOutcome.accepted() = IdCaptureAccepted;
  const factory IdCaptureOutcome.rejected(IdRejectionReason reason) =
      IdCaptureRejected;

  /// The user backed out of the provider's flow. Not a failure and never counted as an
  /// attempt: cancelling is a decision, and counting it toward the three-strike
  /// escalation would offer help to someone who has not asked for anything yet.
  const factory IdCaptureOutcome.cancelled() = IdCaptureCancelled;

  /// The provider wants a human to look. Neither pass nor fail from here.
  const factory IdCaptureOutcome.needsReview() = IdCaptureNeedsReview;
}

final class IdCaptureAccepted extends IdCaptureOutcome {
  const IdCaptureAccepted();
}

final class IdCaptureRejected extends IdCaptureOutcome {
  const IdCaptureRejected(this.reason);

  final IdRejectionReason reason;
}

final class IdCaptureCancelled extends IdCaptureOutcome {
  const IdCaptureCancelled();
}

final class IdCaptureNeedsReview extends IdCaptureOutcome {
  const IdCaptureNeedsReview();
}

/// Translates provider status strings into outcomes.
///
/// **Transcribed from the backend, not invented.**
/// `apps/backend/src/modules/v1/onboarding/hyperverge-status-mapping.ts` is the source of
/// every string below, including its spelling variants — HyperVerge sends both
/// `auto_approved` and `autoapproved`, and a client that knows only one of them treats a
/// success as a failure.
class IdRejectionCatalogue {
  const IdRejectionCatalogue._();

  static const Set<String> successStatuses = <String>{
    'success',
    'auto_approved',
    'complete',
    'approved',
    'autoapproved',
    'manually_approved',
    'manuallyapproved',
    'succeeded',
    'verified',
  };

  static const Set<String> reviewStatuses = <String>{
    'needs_review',
    'manual_review',
    'needsreview',
  };

  static const Set<String> cancelledStatuses = <String>{
    'user_cancelled',
    'user_canceled',
    'cancelled',
  };

  /// Normalises the way the backend does: lower-case, trimmed, whitespace to underscores.
  static String normalise(String status) =>
      status.toLowerCase().trim().replaceAll(RegExp(r'\s+'), '_');

  static IdCaptureOutcome outcomeFor(String status) {
    final String value = normalise(status);
    if (successStatuses.contains(value)) {
      return const IdCaptureOutcome.accepted();
    }
    if (reviewStatuses.contains(value)) {
      return const IdCaptureOutcome.needsReview();
    }
    if (cancelledStatuses.contains(value)) {
      return const IdCaptureOutcome.cancelled();
    }
    // Everything else is a rejection — matching the backend, which also defaults to
    // "fail" rather than guessing. The reason is unknown because the contract does not
    // carry one.
    return IdCaptureOutcome.rejected(reasonFor(value));
  }

  /// The reason a status implies, or [IdRejectionReason.unclear].
  ///
  /// The named reasons resolve only if the provider ever sends them. Today none of them
  /// do, and that is the point of `R-22` — every rejection lands on `unclear`, which the
  /// copy states honestly instead of guessing at blur.
  static IdRejectionReason reasonFor(String status) {
    final String value = normalise(status);
    for (final IdRejectionReason reason in IdRejectionReason.values) {
      if (reason.wireName == value) return reason;
    }
    return IdRejectionReason.unclear;
  }
}

/// How many attempts before help is offered without being asked for (SF-29, AC 6).
///
/// Three, because the criterion says "three attempts **minimum** before escalation" — help
/// arrives after the third, not instead of it. Offering sooner trains people to dismiss
/// it; offering later is FND-4's SF-29 threshold missed.
const int kIdCaptureAttemptsBeforeHelp = 3;
