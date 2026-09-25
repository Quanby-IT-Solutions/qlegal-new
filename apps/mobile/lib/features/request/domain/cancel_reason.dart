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

  String labelOf(AppL10n l10n) => switch (this) {
    ClientCancelReason.scheduleConflict => l10n.apptCancelReasonSchedule,
    ClientCancelReason.changeOfPlans => l10n.apptCancelReasonChangedMind,
    ClientCancelReason.foundAnotherNotary => l10n.apptCancelReasonOtherNotary,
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
  String reasonTextOf(AppL10n l10n, {String? typed}) {
    final String written = (typed ?? '').trim();
    if (written.isNotEmpty) return written;
    return labelOf(l10n);
  }
}
