/// The OBS-1 event dictionary, as code.
///
/// NFR-REL-06 requires the app to emit "the analytics events required for OBJ-03 funnel
/// measurement, per an event dictionary **agreed with the Client**". A dictionary that
/// lives only in a document drifts from the app within one sprint, so the document and
/// this enum are held together by a gate: `scripts/mobile/analytics-gate.mjs` fails if
/// either contains an event the other does not.
///
/// The dictionary is `docs/design/obs-1-event-dictionary.md`. That file is the artefact
/// the Client agrees; this file is what the app can actually emit.
library;

/// Whether an event can be joined to a person, which decides whether consent gates it.
///
/// **This split is a privacy determination, not an engineering one.** It is implemented
/// here so the gate exists and is testable, and raised for the Client's privacy owner in
/// `WN-019` rather than settled unilaterally (DES-04). Moving the funnel behind consent
/// is one constant — [AnalyticsCategory.essential] simply stops being allowed before a
/// decision — and moving it costs no instrumentation.
enum AnalyticsCategory {
  /// Carries no identifier of any kind: no account reference, no device id, no session
  /// id. A count of how many people reached step 4, and nothing that says who.
  ///
  /// SEC-09 forbids transmitting personal data; it does not forbid counting. These are
  /// the events OBJ-03 needs from first launch, before any account exists to consent
  /// with — and an onboarding funnel that starts at the consent screen cannot measure
  /// abandonment before the consent screen, which is where abandonment happens.
  essential,

  /// Joinable to a person, because it happens inside an authenticated session and
  /// carries the account reference. Requires granted consent, always.
  attributable,
}

/// Every event the app can emit.
///
/// The funnel set is the one AC names — "step view, step complete, drop-off, resume,
/// retry, help invocation" — plus the two error events NFR-REL-01 needs and the
/// transaction events later waves will emit. The later-wave events are declared now and
/// unused today on purpose: NFR-REL-06 requires the dictionary to define them, and a
/// wave-3 ticket that has to add an enum member is a wave-3 ticket that has to reopen
/// this conversation with the Client.
enum AnalyticsEvent {
  // ── OBJ-03 onboarding funnel (ONB-1..10) ────────────────────────────────────────────
  /// A step became visible. The funnel's denominator.
  stepViewed('step_viewed', AnalyticsCategory.essential),

  /// A step was finished and the user moved forward. The funnel's numerator.
  stepCompleted('step_completed', AnalyticsCategory.essential),

  /// A step was left without completing — the drop-off AC names. Emitted when the step
  /// is disposed having never completed, so it costs no screen any code.
  stepAbandoned('step_abandoned', AnalyticsCategory.essential),

  /// The same step was attempted again after a failure (SF-29's counter, as an event).
  stepRetried('step_retried', AnalyticsCategory.essential),

  /// An interrupted flow was picked up again (ONB-11).
  flowResumed('flow_resumed', AnalyticsCategory.essential),

  /// A shared-component action was activated. Fired by `QButton`, so screens inherit it.
  actionTapped('action_tapped', AnalyticsCategory.essential),

  /// The support affordance was opened (FR-SUP-01) — the "help invocation" AC names.
  helpInvoked('help_invoked', AnalyticsCategory.essential),

  // ── NFR-REL-01 reliability ──────────────────────────────────────────────────────────
  /// A non-fatal error reached the framework's error handler.
  appError('app_error', AnalyticsCategory.essential),

  /// An unhandled error escaped to the platform dispatcher.
  appCrash('app_crash', AnalyticsCategory.essential),

  // ── Later waves. Declared, not yet emitted. ─────────────────────────────────────────
  /// A document was uploaded (DOC-1, FR-DOC-03).
  documentSubmitted('document_submitted', AnalyticsCategory.attributable),

  /// A notarisation request was submitted (Module D).
  requestSubmitted('request_submitted', AnalyticsCategory.attributable),

  /// An appointment was booked (APT-1).
  appointmentBooked('appointment_booked', AnalyticsCategory.attributable),

  /// Payment was started. Never retried automatically — see `PAY-1`.
  paymentInitiated('payment_initiated', AnalyticsCategory.attributable),

  /// Payment settled.
  paymentSucceeded('payment_succeeded', AnalyticsCategory.attributable),

  /// Payment failed, with a classified reason and no card data of any kind.
  paymentFailed('payment_failed', AnalyticsCategory.attributable),

  /// The user joined the notarial video session (VID-1).
  sessionJoined('session_joined', AnalyticsCategory.attributable),

  /// A signature was applied (SGN-1 — blocked on open item #24).
  signatureApplied('signature_applied', AnalyticsCategory.attributable),

  /// A notarised document was delivered to the user (DEL-1).
  documentDelivered('document_delivered', AnalyticsCategory.attributable),

  /// An invitation was accepted (INV-1).
  invitationAccepted('invitation_accepted', AnalyticsCategory.attributable);

  const AnalyticsEvent(this.wireName, this.category);

  /// The name transmitted to the vendor. Stable: renaming one breaks every dashboard
  /// built on it, which is why it is written down rather than derived from the Dart name.
  final String wireName;

  final AnalyticsCategory category;
}
