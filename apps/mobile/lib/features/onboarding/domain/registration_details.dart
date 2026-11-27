import 'package:flutter/foundation.dart';

import 'package:mobile/features/onboarding/domain/name_validation.dart';
import 'package:mobile/features/onboarding/domain/password_policy.dart';

/// What creating an account requires — the same fields `apps/web` collects (`WN-100`).
///
/// **Aligned deliberately, and checked against the web schema rather than guessed.**
/// `RegisterSchema` in `apps/web/features/auth/register/api/register.schema.ts` asks for
/// first name, an optional middle name, last name, an optional suffix, an email and a
/// password that meets [PasswordPolicy]. Mobile collected three of those, so the two
/// clients were creating different kinds of account for the same product.
///
/// **The password is deliberately not here.** FR-AU-08 forbids storing a credential, and
/// AUTH-1's storage audit enforces it at the field: a parameter is used for one call, while
/// a field outlives the call and can be serialised into a log or a crash report. So the
/// password travels beside this object as an argument and is never held by it.
@immutable
class RegistrationDetails {
  const RegistrationDetails({
    required this.firstName,
    required this.lastName,
    required this.email,
    this.middleName = '',
    this.suffix = '',
  });

  final String firstName;
  final String middleName;
  final String lastName;
  final String suffix;
  final String email;

  /// The single `name` Better Auth stores, composed the way the web app composes it.
  ///
  /// Transcribed from `composeRegisterDisplayName`: the parts in order, trimmed, empties
  /// dropped. A second composition rule would put the same person under two different names
  /// depending on which client they signed up from.
  String get displayName => <String>[firstName, middleName, lastName, suffix]
      .map((String part) => part.trim())
      .where((String part) => part.isNotEmpty)
      .join(' ');

  /// The structured parts the profile stores, as the web app sends them.
  ///
  /// **The suffix rides on the last name.** `authProfile.update` has no suffix column, and
  /// the web app appends it rather than dropping it — so "Jr" survives on both clients or
  /// on neither.
  String get profileLastName => suffix.trim().isEmpty
      ? lastName.trim()
      : '${lastName.trim()} ${suffix.trim()}';
}

/// Why a password was refused.
enum PasswordProblem {
  /// Nothing typed.
  empty,

  /// One or more of [PasswordPolicy]'s requirements is not met.
  requirementsUnmet,

  /// Longer than [PasswordPolicy.maxLength].
  tooLong,
}

/// The password rule, which is the **server's** rule — see [PasswordPolicy] for the five
/// requirements and where they come from. Nothing stricter is invented here: a client that
/// refuses a password the server would have accepted is a client that locks people out of
/// their own product for a reason nobody wrote down.
class PasswordValidator {
  const PasswordValidator._();

  static PasswordProblem? validate(String value) {
    if (value.isEmpty) return PasswordProblem.empty;
    if (value.length > PasswordPolicy.maxLength) return PasswordProblem.tooLong;
    if (PasswordPolicy.unmet(value).isNotEmpty) {
      return PasswordProblem.requirementsUnmet;
    }
    return null;
  }
}

/// An optional name part — a middle name or a suffix.
///
/// **Empty is allowed; anything else is held to the same rule as a required name.** That is
/// exactly what the web schema's `optionalName` does, and without it the two clients accept
/// different things: `apps/web` rejects "Juan123" as a middle name and mobile would have
/// sent it (`WN-114`).
class OptionalNameValidator {
  const OptionalNameValidator._();

  /// The web schema's ceiling for a suffix ("Jr", "III"), shorter than a name's.
  static const int suffixMaxLength = 32;

  /// The problem with [value], or `null` if there is none — including when it is empty.
  static NameProblem? validate(
    String value, {
    int maxLength = NameValidator.maxLength,
  }) {
    final String trimmed = value.trim();
    // The one difference from a required name, and the whole point of "optional".
    if (trimmed.isEmpty) return null;
    if (trimmed.length > maxLength) return NameProblem.tooLong;
    if (!NameValidator.pattern.hasMatch(trimmed)) {
      return NameProblem.disallowedCharacters;
    }
    return null;
  }
}
