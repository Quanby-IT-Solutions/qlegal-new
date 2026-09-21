/// Why a name was rejected. A token, not a sentence — the words come from the catalogue.
enum NameProblem {
  /// Nothing was entered.
  empty,

  /// Characters the notarial record cannot carry.
  disallowedCharacters,

  /// Longer than the server will store.
  tooLong,
}

/// Name rules, mirrored from the published `/api/v1` contract.
///
/// ONB-4's technical note: *"Server-side name rules from the `/api/v1` contract."* This is
/// that contract, transcribed rather than invented —
/// `packages/contracts/src/modules/v1/auth-profile/auth-profile.schema.ts` defines
/// `OptionalNameSchema` as `.max(255).regex(/^[\p{L}\s'.-]+$/u)`.
///
/// **Mirrored, not guessed, and that distinction is the point.** A client rule stricter
/// than the server's rejects names the server would accept — and the names it rejects
/// first are the ones with apostrophes, hyphens and non-Latin letters, which is to say
/// real Filipino names. A client rule looser than the server's lets the user past this
/// screen and fails them at submission, which is precisely the "surprise-fail" the user
/// story is about.
///
/// If the server rule changes, this is the one place to change, and the test names the
/// source file so the next person can check.
class NameValidator {
  const NameValidator._();

  /// The server's own pattern. Unicode letters, spaces, apostrophes, dots and hyphens.
  ///
  /// `\p{L}` and not `[A-Za-z]`: "Peña", "Ñuñez" and "Dela Cruz-Reyes" are ordinary
  /// Philippine names, and an ASCII-only rule is a defect that only shows up for the
  /// people it excludes.
  static final RegExp pattern = RegExp(r"^[\p{L}\s'.\-]+$", unicode: true);

  /// The server's own ceiling.
  static const int maxLength = 255;

  /// The problem with [value], or `null` if there is none.
  ///
  /// Whitespace is trimmed first: a name that is only spaces is empty, not "disallowed",
  /// and telling someone their space bar contains illegal characters helps nobody.
  static NameProblem? validate(String value) {
    final String trimmed = value.trim();
    if (trimmed.isEmpty) return NameProblem.empty;
    if (trimmed.length > maxLength) return NameProblem.tooLong;
    if (!pattern.hasMatch(trimmed)) return NameProblem.disallowedCharacters;
    return null;
  }
}
