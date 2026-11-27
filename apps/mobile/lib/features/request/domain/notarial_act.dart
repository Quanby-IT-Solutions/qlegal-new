import 'package:mobile/core/l10n/l10n.dart';

/// A notarial act (REQ-1, FR-REQ-02).
///
/// **Five values, transcribed from `AppointmentNotarizationTypeEnum`** — the backend's own
/// list for what a notary *does*.
///
/// The backend also publishes `ActTypeEnum` (`deed_of_sale`, `affidavit`,
/// `special_power_of_attorney`, …), and it is **not** this. That enum mixes notarial acts
/// with *document types*: a deed of sale is a document, and the act performed on it is an
/// acknowledgment. Choosing the wrong enum here would ask the user "which notarial act?"
/// and offer "Deed of sale" — a question with no right answer. Recorded as `WN-045`.
enum NotarialAct {
  acknowledgment('acknowledgment'),
  jurat('jurat'),
  oathAffirmation('oath_affirmation'),
  copyCertification('copy_certification'),
  signatureWitnessing('signature_witnessing');

  const NotarialAct(this.wireName);

  final String wireName;

  static NotarialAct? fromWire(String? value) {
    for (final NotarialAct act in values) {
      if (act.wireName == value) return act;
    }
    return null;
  }

  String labelOf(AppL10n l10n) => switch (this) {
    NotarialAct.acknowledgment => l10n.reqActAcknowledgmentLabel,
    NotarialAct.jurat => l10n.reqActJuratLabel,
    NotarialAct.oathAffirmation => l10n.reqActOathLabel,
    NotarialAct.copyCertification => l10n.reqActCopyLabel,
    NotarialAct.signatureWitnessing => l10n.reqActWitnessLabel,
  };

  /// The one-line everyday explanation FR-REQ-02 requires.
  ///
  /// **Says what the user is confirming, not what the act is called in law.** "An
  /// acknowledgment is a notarial act whereby an individual…" is the Rules' definition and
  /// is useless to someone deciding between two options on a phone.
  String explanationOf(AppL10n l10n) => switch (this) {
    NotarialAct.acknowledgment => l10n.reqActAcknowledgmentExplain,
    NotarialAct.jurat => l10n.reqActJuratExplain,
    NotarialAct.oathAffirmation => l10n.reqActOathExplain,
    NotarialAct.copyCertification => l10n.reqActCopyExplain,
    NotarialAct.signatureWitnessing => l10n.reqActWitnessExplain,
  };

  /// The line in the comparison helper — what makes this act different from its neighbour.
  String differenceOf(AppL10n l10n) => switch (this) {
    NotarialAct.acknowledgment => l10n.reqActAcknowledgmentDifference,
    NotarialAct.jurat => l10n.reqActJuratDifference,
    NotarialAct.oathAffirmation => l10n.reqActOathDifference,
    NotarialAct.copyCertification => l10n.reqActCopyDifference,
    NotarialAct.signatureWitnessing => l10n.reqActWitnessDifference,
  };
}

/// How the session happens — `AppointmentSessionModeEnum`.
enum SessionMode {
  remote('remote'),
  inPerson('in_person'),
  hybrid('hybrid');

  const SessionMode(this.wireName);

  final String wireName;

  static SessionMode? fromWire(String? value) {
    for (final SessionMode mode in values) {
      if (mode.wireName == value) return mode;
    }
    return null;
  }

  /// The modes a **principal** may choose when creating a request (NPR-1).
  ///
  /// **Transcribed from `PRINCIPAL_SELECTABLE_SESSION_MODES`** in
  /// `packages/contracts/src/modules/v1/appointments/session-mode.ts`, which is the single
  /// authority for the decision. [values] is the server's vocabulary and still has three
  /// entries — hybrid is implemented end to end and an ENP may still run one — but it is
  /// not a booking choice the client offers, on either surface. Iterating [values] here is
  /// what made Hybrid selectable on mobile while web hid it.
  static const List<SessionMode> principalSelectable = <SessionMode>[
    SessionMode.remote,
    SessionMode.inPerson,
  ];

  bool get isPrincipalSelectable => principalSelectable.contains(this);

  /// Whether a session in this mode is a video meeting that could be recorded.
  ///
  /// `sessionUsesVideoMeeting` on the same contract file. The recording preference exists
  /// only for these; anything else sends `false` rather than omitting an answer.
  bool get usesVideoMeeting =>
      this == SessionMode.remote || this == SessionMode.hybrid;

  String labelOf(AppL10n l10n) => switch (this) {
    SessionMode.remote => l10n.reqModeRemoteLabel,
    SessionMode.inPerson => l10n.reqModeInPersonLabel,
    SessionMode.hybrid => l10n.reqModeHybridLabel,
  };

  String explanationOf(AppL10n l10n) => switch (this) {
    SessionMode.remote => l10n.reqModeRemoteExplain,
    SessionMode.inPerson => l10n.reqModeInPersonExplain,
    SessionMode.hybrid => l10n.reqModeHybridExplain,
  };
}
