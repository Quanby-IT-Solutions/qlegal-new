import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/onboarding/domain/consent_record.dart';

/// Records consent server-side (SEC-08).
///
/// **The backend records one bundled acceptance, not this.** `users.termsAcceptedAt` is a
/// single nullable timestamp covering "Terms & Conditions / Data Privacy Act" together:
/// bundled, so it cannot express an unbundled consent; unversioned, so it cannot say what
/// was read. SEC-08 requires all three of the opposite, so per-purpose consent still has
/// nowhere to be stored. Recorded as `R-21`.
///
/// **That timestamp is now written from mobile, by a different mechanism** (SHIP-13): the
/// terms acceptance step calls `POST /profile/me/accept-terms` (`TermsAcceptanceClient`)
/// before the app is usable, because the server's `PlatformEntryGuard` refuses every call
/// until it is set. That is the account-level agreement to the Terms and the Privacy Policy;
/// it is not a [ConsentRecord] and does not make this recorder available.
///
/// What a consent record needs is its own row: purpose, granted-at, notice version, and
/// the account it belongs to. SET-1 reads these back (FR-SET-05), so it is a table rather
/// than a column on `users`.
///
/// The shipped implementation refuses. **This one refuses louder than the others**: a
/// consent the user gave and the server never recorded is the failure mode the whole
/// requirement exists to prevent, and pretending it succeeded would leave the app showing
/// a notarial flow with no evidence anyone agreed to it.
abstract interface class ConsentRecorder {
  Future<void> record(ConsentRecord consent);
}

class UnavailableConsentRecorder implements ConsentRecorder {
  const UnavailableConsentRecorder();

  @override
  Future<void> record(ConsentRecord consent) async =>
      throw FailureMapper.of(FailureKind.unknown);
}
