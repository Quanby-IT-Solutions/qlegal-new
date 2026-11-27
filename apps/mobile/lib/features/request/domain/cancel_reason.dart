import 'package:mobile/core/l10n/l10n.dart';

/// The preset reasons a client may give for cancelling a booked appointment (NPR-2).
///
/// **Transcribed from `CLIENT_CANCEL_REASON_OPTIONS`** in
/// `packages/contracts/src/modules/v1/appointments/appointment-cancel-reasons.ts`. The codes
/// are the contract's and travel verbatim as `reasonCode`; only the words are ours, because
/// the contract's labels are an ENP-console vocabulary rather than a client one.
///
/// The server defaults an omitted code to `other`, so the list may grow on the server
/// without this one breaking — a client that has not heard of a new preset simply does not
/// offer it.
///
/// **A consultation is offered the same codes** (CON-16). The server keeps one client list
/// and picks it by who cancels, never by purpose (`appointment-cancel-reasons.ts`,
/// `cancelledBy === "enp" ? ENP_CANCEL_REASON_OPTIONS : CLIENT_CANCEL_REASON_OPTIONS`).
/// Only the words for [foundAnotherNotary] change, because the other party is a lawyer.
enum ClientCancelReason {
  scheduleConflict('schedule_conflict'),
  changeOfPlans('change_of_plans'),
  foundAnotherNotary('found_another_notary'),
  documentsNotReady('documents_not_ready'),
  personalEmergency('personal_emergency'),
  other('other');

  const ClientCancelReason(this.code);

  /// The `reasonCode` the contract records for analytics.
  final String code;

  String labelOf(AppL10n l10n, {bool isConsultation = false}) => switch (this) {
    ClientCancelReason.scheduleConflict => l10n.apptCancelReasonSchedule,
    ClientCancelReason.changeOfPlans => l10n.apptCancelReasonChangedMind,
    ClientCancelReason.foundAnotherNotary =>
      isConsultation
          ? l10n.apptCancelReasonOtherLawyer
          : l10n.apptCancelReasonOtherNotary,
    ClientCancelReason.documentsNotReady => l10n.apptCancelReasonDocuments,
    ClientCancelReason.personalEmergency => l10n.apptCancelReasonEmergency,
    ClientCancelReason.other => l10n.apptCancelReasonOther,
  };

  /// The free-text `reason` the contract requires (1..2000 characters).
  ///
  /// **The label, not an empty string.** `reason` is mandatory while `reasonCode` is not,
  /// so a client that sent only the code would be refused. Sending the chosen label keeps
  /// the human-readable field truthful without making the user type a sentence they have
  /// already chosen from a list.
  String reasonTextOf(
    AppL10n l10n, {
    String? typed,
    bool isConsultation = false,
  }) {
    final String written = (typed ?? '').trim();
    if (written.isNotEmpty) return written;
    return labelOf(l10n, isConsultation: isConsultation);
  }
}
