/// One rule of the password policy, in the order the card lists them.
enum PasswordRequirement {
  /// At least [PasswordPolicy.minLength] characters.
  length,

  /// At least one digit.
  number,

  /// At least one character that is not a letter, a digit or whitespace.
  symbol,

  /// At least one capital letter.
  uppercase,

  /// At least one small letter.
  lowercase,
}

/// The password rules the account system enforces, mirrored so the phone says them before
/// the server refuses them (MQA-1 F3).
///
/// **A copy of `packages/auth/src/password-policy.ts`, and that file wins.** The server
/// answers a sign-up that breaks a rule with `400` and
/// `PASSWORD_MUST_INCLUDE_AT_LEAST_ONE_SYMBOL_EG____`; the phone used to draw only a
/// length rule (eight, taken from an older `z.string().min(8)`) and so let the user
/// continue with a password the server then refused, under a generic message. The numbers
/// and patterns below are the server's: six characters minimum, 128 maximum, one digit,
/// one symbol (`[^A-Za-z0-9\s]`), one capital, one small letter.
///
/// **The minimum is six, not the phone's old eight.** The eight was a claim about the web
/// schema in a doc comment, not a product decision; the server's policy file says six.
/// Anything longer than the server needs would refuse a password the web app accepts for
/// the same account.
class PasswordPolicy {
  const PasswordPolicy._();

  static const int minLength = 6;
  static const int maxLength = 128;

  static final RegExp _digit = RegExp(r'[0-9]');
  static final RegExp _symbol = RegExp(r'[^A-Za-z0-9\s]');
  static final RegExp _upper = RegExp(r'[A-Z]');
  static final RegExp _lower = RegExp(r'[a-z]');

  /// Whether [password] satisfies [requirement].
  static bool isMet(PasswordRequirement requirement, String password) =>
      switch (requirement) {
        PasswordRequirement.length => password.length >= minLength,
        PasswordRequirement.number => _digit.hasMatch(password),
        PasswordRequirement.symbol => _symbol.hasMatch(password),
        PasswordRequirement.uppercase => _upper.hasMatch(password),
        PasswordRequirement.lowercase => _lower.hasMatch(password),
      };

  /// The requirements [password] does not meet yet, in display order.
  static List<PasswordRequirement> unmet(String password) =>
      <PasswordRequirement>[
        for (final PasswordRequirement r in PasswordRequirement.values)
          if (!isMet(r, password)) r,
      ];

  /// Whether every requirement is met and the password is not over [maxLength].
  static bool accepts(String password) =>
      password.length <= maxLength && unmet(password).isEmpty;
}
