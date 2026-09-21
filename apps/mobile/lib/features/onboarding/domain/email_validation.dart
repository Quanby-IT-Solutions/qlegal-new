/// Why an address was rejected. A token; the words come from the catalogue.
enum EmailProblem {
  /// Nothing was entered.
  empty,

  /// It does not look like a complete address.
  incomplete,
}

/// The client-side email check (FR-ON-05).
///
/// **Deliberately permissive, and that is the design.** The server is authoritative —
/// `packages/contracts/…/auth-profile.schema.ts` uses `z.string().email()` — and a client
/// rule stricter than the server's rejects addresses that would have worked. Email is
/// where over-strict validation does the most damage: `+` tags, apostrophes, new TLDs and
/// non-Latin domains are all valid and all commonly refused by hand-written patterns.
///
/// So this answers only the question ONB-5's own criterion asks — *"doesn't look
/// complete"* — and leaves everything else to the server. A false accept costs one round
/// trip and a clear message; a false reject costs the user their account.
class EmailValidator {
  const EmailValidator._();

  /// One `@`, something before it, and a dotted domain after it. Nothing more.
  static final RegExp shape = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');

  /// The problem with [value], or `null`.
  static EmailProblem? validate(String value) {
    final String trimmed = value.trim();
    if (trimmed.isEmpty) return EmailProblem.empty;
    if (!shape.hasMatch(trimmed)) return EmailProblem.incomplete;
    return null;
  }

  /// Normalises for submission. Trimmed and lower-cased.
  ///
  /// Lower-cased because the account anchor must be stable: someone who signs up as
  /// `Juan@Example.ph` and returns as `juan@example.ph` is the same person, and treating
  /// them as two is how duplicate accounts get made — the outcome AC 3 exists to prevent.
  static String normalise(String value) => value.trim().toLowerCase();
}
