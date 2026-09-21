/// Whether the user has agreed to analytics that can be joined to them (SEC-09).
///
/// Three states, not a boolean. "Not asked yet" and "said no" behave differently and
/// conflating them is how an app ends up treating silence as agreement.
enum AnalyticsConsent {
  /// The user has not been asked. ONB-7 asks; before it, no account exists.
  unknown,

  /// Agreed, in the ONB-7 consent capture. SEC-08 records what was agreed to and when;
  /// this is only the switch that reads the result.
  granted,

  /// Declined, or withdrawn later in Settings (SET-1, FR-SET-05).
  denied;

  /// Whether an event of [essential] weight may be emitted.
  ///
  /// `denied` stops everything, including the anonymous funnel. A user who says no has
  /// said no, and arguing that the funnel is not personal data is exactly the argument
  /// that should not be made after the fact.
  bool get allowsEssential => this != AnalyticsConsent.denied;

  /// Whether an event that could be joined to a person may be emitted. Only an explicit
  /// yes qualifies.
  bool get allowsAttributable => this == AnalyticsConsent.granted;
}
