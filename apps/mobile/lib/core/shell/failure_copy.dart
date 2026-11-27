import 'package:mobile/core/l10n/generated/app_localizations.dart';
import 'package:mobile/core/shell/failure.dart';

/// The plain-language rendering of a failure (FR-GEN-05).
///
/// FR-GEN-05 asks for "what happened → why → what to do", never a raw code or provider
/// message. [title] is what happened; [body] carries the why and the what-to-do together,
/// because splitting them into two paragraphs reads as a form rather than as a sentence
/// someone is saying to you.
class FailureCopy {
  const FailureCopy({
    required this.title,
    required this.body,
    required this.supportCode,
    required this.recovery,
  });

  final String title;
  final String body;

  /// Rendered small, beneath the message. Permitted by FR-GEN-05, and the only
  /// machine-shaped thing on the screen.
  final String supportCode;

  final FailureRecovery recovery;

  /// Builds the copy for [failure] from the catalogue.
  ///
  /// **The switch is exhaustive over [FailureKind] and has no `default`.** That is the
  /// point: adding a kind without adding its copy stops compiling, so a new failure can
  /// never reach a user as "something went wrong" merely because nobody wrote its words.
  factory FailureCopy.of(AppL10n l10n, QFailure failure) {
    // **The server's reason outranks the kind, when it sent one we have words for**
    // (`WN-232`). A 403 with `certified_true_copy_required` rendered as "your account
    // doesn't have access" — false in the direction that frightens, over a refusal whose
    // real remedy is a request the user can make. The codes are ours (the backend's own
    // gates), the copy is the catalogue's, and an unrecognised code falls through to the
    // kind exactly as before.
    final (String, String)? specific = switch (failure.serverCode
        ?.toLowerCase()) {
      'certified_true_copy_required' => (
        l10n.shellErrorForbiddenTitle,
        l10n.vidDocCtcRequired,
      ),
      'certified_true_copy_payment_required' => (
        l10n.shellErrorForbiddenTitle,
        l10n.vidDocCtcPaymentRequired,
      ),
      'session_fee_payment_required' => (
        l10n.shellErrorForbiddenTitle,
        l10n.vidDocSessionFeeRequired,
      ),
      // `WN-275` — a 400 whose remedy is to wait, not to correct something. The generic
      // validation copy asks the user to check details they never entered.
      // `WN-276` — the refusals a client meets on the signing endpoint, each with a
      // remedy of its own. All of them are 400s, and a 400 with no code reads as "check
      // the details you entered" to someone who entered nothing.
      'ien_sign_presence_required' => (
        l10n.signingPresenceRequiredTitle,
        l10n.signingPresenceRequired,
      ),
      'ien_sign_schedule_not_open' => (
        l10n.signingScheduleNotOpenTitle,
        l10n.signingScheduleNotOpen,
      ),
      'signing_session_not_active' => (
        l10n.signingSessionNotActiveTitle,
        l10n.signingSessionNotActive,
      ),
      _ => null,
    };
    if (specific != null) {
      return FailureCopy(
        title: specific.$1,
        body: specific.$2,
        // Formatted, exactly as the kind-driven branch below does it. Passing the raw
        // token here would render a bare "QL31" where every other failure reads
        // "Reference: QL31" — latent today, because the two screens that surface these
        // codes take only `body`, and a trap for the first one that renders a full card.
        supportCode: l10n.shellSupportCode(failure.supportCode),
        recovery: failure.recovery,
      );
    }

    final (String title, String body) = switch (failure.kind) {
      FailureKind.offline => (
        l10n.shellErrorOfflineTitle,
        l10n.shellErrorOfflineBody,
      ),
      FailureKind.timeout => (
        l10n.shellErrorTimeoutTitle,
        l10n.shellErrorTimeoutBody,
      ),
      FailureKind.server => (
        l10n.shellErrorServerTitle,
        l10n.shellErrorServerBody,
      ),
      FailureKind.unauthorized => (
        l10n.shellErrorSessionTitle,
        l10n.shellErrorSessionBody,
      ),
      FailureKind.forbidden => (
        l10n.shellErrorForbiddenTitle,
        l10n.shellErrorForbiddenBody,
      ),
      FailureKind.emailUnconfirmed => (
        l10n.shellErrorEmailTitle,
        l10n.shellErrorEmailBody,
      ),
      FailureKind.termsRequired => (
        l10n.shellErrorTermsTitle,
        l10n.shellErrorTermsBody,
      ),
      FailureKind.identityUnverified => (
        l10n.shellErrorIdentityTitle,
        l10n.shellErrorIdentityBody,
      ),
      FailureKind.sessionFeeUnpaid => (
        l10n.shellErrorSessionFeeTitle,
        l10n.shellErrorSessionFeeBody,
      ),
      FailureKind.notFound => (
        l10n.shellErrorNotFoundTitle,
        l10n.shellErrorNotFoundBody,
      ),
      FailureKind.conflict => (
        l10n.shellErrorConflictTitle,
        l10n.shellErrorConflictBody,
      ),
      FailureKind.notReady => (
        l10n.shellErrorNotReadyTitle,
        l10n.shellErrorNotReadyBody,
      ),
      // **Only say the fields are marked when they are.** The backend names the offending
      // field inside its message — "[body.email] Invalid email address" — rather than in
      // the details object `FailureMapper.readFieldErrors` looks for, so a validation
      // failure normally arrives carrying nothing. The card still told the user we had
      // marked the ones to check, and nothing was marked: observed on sign-up with a
      // trailing comma in the address, where the only thing on screen was a support code.
      FailureKind.validation => (
        l10n.shellErrorValidationTitle,
        failure.fieldErrors.isEmpty
            ? l10n.shellErrorValidationBodyUnmarked
            : l10n.shellErrorValidationBody,
      ),
      FailureKind.unknown => (
        l10n.shellErrorUnknownTitle,
        l10n.shellErrorUnknownBody,
      ),
    };

    return FailureCopy(
      title: title,
      body: body,
      supportCode: l10n.shellSupportCode(failure.supportCode),
      recovery: failure.recovery,
    );
  }
}
