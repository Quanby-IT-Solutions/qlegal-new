/// How long locally cached material may live (SEC-05).
///
/// SEC-05 requires cached documents and identity artefacts to be "subject to a defined
/// local-retention limit". **The limit is Annex E open item #14** — it is a privacy
/// determination under RA 10173, not an engineering constant, and a number invented here
/// would be the Developer setting the Client's data-retention policy.
///
/// So the *mechanism* is built and the *number* is absent. [RetentionPolicy.undecided]
/// keeps nothing beyond sign-out, which is the behaviour SEC-05 already mandates
/// unconditionally, and expires nothing on a schedule nobody approved.
class RetentionPolicy {
  const RetentionPolicy({required this.maximumAge});

  /// Open item #14 is unanswered: no scheduled expiry, only the sign-out purge.
  const RetentionPolicy.undecided() : maximumAge = null;

  /// The oldest a cached artefact may be. `null` while #14 is open.
  final Duration? maximumAge;

  bool get isDecided => maximumAge != null;

  /// Whether an artefact stored at [storedAt] must now be deleted.
  ///
  /// Always false while undecided. **Not "keep forever"** — sign-out still purges
  /// everything (FR-AU-05, SEC-05), and nothing this app caches survives that. What is
  /// missing is the limit for a user who never signs out, which is precisely the question
  /// #14 asks.
  bool hasExpired(DateTime storedAt, {DateTime? now}) {
    final Duration? limit = maximumAge;
    if (limit == null) return false;
    return (now ?? DateTime.now()).difference(storedAt) >= limit;
  }

  /// Rejects a limit that cannot be honoured.
  ///
  /// A zero or negative retention would delete an artefact in the same breath as writing
  /// it — a "policy" that reads as compliant and makes the feature not work.
  static RetentionPolicy of(Duration maximumAge) {
    if (maximumAge <= Duration.zero) {
      throw ArgumentError.value(
        maximumAge,
        'maximumAge',
        'a retention limit at or below zero deletes on write',
      );
    }
    return RetentionPolicy(maximumAge: maximumAge);
  }
}
