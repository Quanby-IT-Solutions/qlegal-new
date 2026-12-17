import 'package:mobile/features/onboarding/domain/password_policy.dart';

/// The single sign-up page's real-time password rule: one message at a time, in the
/// order the design asks for. The rules themselves are [PasswordPolicy]'s, which mirrors
/// the backend (packages/auth password-policy.ts, minimum length 6).
abstract final class SignUpPasswordRules {
  /// Minimum length first, then lowercase, uppercase, a number, a special character.
  static const List<PasswordRequirement> order = <PasswordRequirement>[
    PasswordRequirement.length,
    PasswordRequirement.lowercase,
    PasswordRequirement.uppercase,
    PasswordRequirement.number,
    PasswordRequirement.symbol,
  ];

  /// The first rule [password] breaks, or null when it meets them all. An empty
  /// password breaks none here: "required" is a submit-time message, not a rule.
  static PasswordRequirement? firstUnmet(String password) {
    if (password.isEmpty) return null;
    for (final PasswordRequirement rule in order) {
      if (!PasswordPolicy.isMet(rule, password)) return rule;
    }
    return null;
  }
}
