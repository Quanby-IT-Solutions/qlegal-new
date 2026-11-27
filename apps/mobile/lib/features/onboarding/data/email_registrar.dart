import 'package:flutter/foundation.dart';

import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/onboarding/domain/registration_details.dart';

/// What happened when an address was submitted (FR-ON-05).
///
/// **A duplicate is an outcome, not a failure**, which is the whole of AC 3: "routed to
/// sign-in with the address pre-filled — **never a bare error**". Modelling it as a
/// `QFailure` would put it on the error surface, and the error surface is where dead ends
/// live. It is a different door, not a wall.
@immutable
sealed class EmailSubmission {
  const EmailSubmission();

  /// The address is new; a verification message has been triggered. Advance to ONB-6.
  const factory EmailSubmission.accepted() = EmailAccepted;

  /// The address already has an account. Route to sign-in, pre-filled.
  const factory EmailSubmission.alreadyRegistered(String email) =
      EmailAlreadyRegistered;

  /// Something else went wrong. FND-6 renders it.
  const factory EmailSubmission.failed(QFailure failure) =
      EmailSubmissionFailed;
}

final class EmailAccepted extends EmailSubmission {
  const EmailAccepted();
}

final class EmailAlreadyRegistered extends EmailSubmission {
  const EmailAlreadyRegistered(this.email);

  /// Carried so sign-in can be pre-filled — the user should not retype what they just
  /// typed to be told they had already typed it once before.
  final String email;
}

final class EmailSubmissionFailed extends EmailSubmission {
  const EmailSubmissionFailed(this.failure);

  final QFailure failure;
}

/// Recognises the backend's "this address already has an account" signal.
///
/// **Grounded in what the backend actually emits.** Sign-up runs through Better Auth,
/// which reports the case as the code `USER_ALREADY_EXISTS`; `apps/web`'s own landing
/// flow detects it by that code or by a message containing "already exists"
/// (`operator-landing-auth.ts`). This mirrors that rather than inventing a signal, so the
/// mobile app and the web app agree about what a duplicate looks like.
class DuplicateAccountSignal {
  const DuplicateAccountSignal._();

  static const String code = 'USER_ALREADY_EXISTS';

  /// Whether [errorCode] / [message] describe an address that already has an account.
  static bool matches({String? errorCode, String? message}) {
    final String text = '${errorCode ?? ''} ${message ?? ''}'.toLowerCase();
    return text.contains('user_already_exists') ||
        text.contains('already exists');
  }
}

/// Submits an address and triggers verification (FR-ON-05).
///
/// The transport is AUTH-1's — sign-up issues a session — and AUTH-1's transport is
/// waiting on the bearer contract (`R-01`). So this is the same seam shape used for the
/// analytics vendor, the chat vendor, the connectivity probe and the onboarding intent:
/// the interface is the specification, the shipped implementation refuses, and everything
/// above it is built and tested.
abstract interface class EmailRegistrar {
  /// Creates the account, or reports that the address already has one.
  ///
  /// Takes the whole of what registration needs rather than an address alone: mobile and
  /// web now create the same kind of account, and an account is not an address (`WN-100`).
  /// The password is a **parameter, never a field** — FR-AU-08, enforced by AUTH-1's
  /// storage audit. It is used for this one call and not kept.
  Future<EmailSubmission> submit(RegistrationDetails details, String password);
}

/// The shipped implementation: refuses rather than pretending.
class UnavailableEmailRegistrar implements EmailRegistrar {
  const UnavailableEmailRegistrar();

  @override
  Future<EmailSubmission> submit(
    RegistrationDetails details,
    String password,
  ) async => EmailSubmission.failed(FailureMapper.of(FailureKind.unknown));
}
