import 'package:mobile/core/l10n/l10n.dart';

/// A Data Privacy Act right the user can exercise (SET-1, FR-SET-04, SEC-12).
///
/// **Each carries its own consequence statement, as a property.** FR-SET-04 requires "a
/// plain consequence statement" per right, and a screen that renders these rights from a
/// list while the sentences live somewhere else is a screen where the next right ships
/// without one.
///
/// **`viewConsents` and `withdrawConsent` are gone (BEN-3 defect fix).** Both used to run
/// `withdraw(right.name)` — a POST whose `purpose` was the literal string `'viewConsents'`
/// or `'withdrawConsent'`, which matches no consent row and updates nothing while the app
/// still shows a receipt. "See what I agreed to" was also redundant: the consent list
/// already renders at the top of the Privacy screen. Withdrawal is now a per-row action on
/// each consent card (`_ConsentCard` in `privacy_screen.dart`), driven by the server's own
/// `isWithdrawable` / `blockedReason` per row, and it calls `withdraw(consent.purpose)` —
/// the row's real purpose, never a `DataRight` name.
enum DataRight {
  /// Request a copy of everything held (portability).
  requestCopy,

  /// Request erasure.
  deleteAccount;

  String labelOf(AppL10n l10n) => switch (this) {
    DataRight.requestCopy => l10n.setRightCopy,
    DataRight.deleteAccount => l10n.setRightDelete,
  };

  /// The plain consequence FR-SET-04 requires.
  String consequenceOf(AppL10n l10n) => switch (this) {
    DataRight.requestCopy => l10n.setRightCopyConsequence,
    DataRight.deleteAccount => l10n.setRightDeleteConsequence,
  };

  /// Whether exercising this needs a confirmation before it runs (SF-24).
  ///
  /// Only erasure. Looking at consents changes nothing, a copy request deletes nothing, and
  /// a withdrawal is reported back before it takes effect — putting a confirmation dialog
  /// in front of all four would teach the user to dismiss the one that matters.
  bool get isDestructive => this == DataRight.deleteAccount;
}

/// What the server gives back when a request is accepted (FR-SET-04).
///
/// **A reference, not a boolean.** The criterion asks for a "confirmed submission receipt",
/// and "we got it" with nothing to quote is not a receipt — it is an animation. The
/// reference is what a person can read out when they ring to ask what happened.
class DataRightReceipt {
  const DataRightReceipt({
    required this.right,
    required this.reference,
    required this.submittedAt,
  });

  /// Which enumerated [DataRight] this answers, or `null` for a consent withdrawal.
  ///
  /// **Nullable rather than a sentinel.** A withdrawal is no longer one of the listed
  /// rights (BEN-3 defect fix) — it is a per-consent action — so there is no honest
  /// `DataRight` value left to tag it with. Nothing in the UI reads `right` today
  /// (`_Receipt` in `privacy_screen.dart` shows only the reference), so `null` costs
  /// nothing at the call site and stays truthful about what the receipt actually answers.
  final DataRight? right;
  final String reference;
  final DateTime submittedAt;

  static DataRightReceipt? fromJson(
    DataRight? right,
    Map<String, Object?> json,
  ) {
    final Object? reference = json['reference'];
    if (reference is! String || reference.trim().isEmpty) return null;
    return DataRightReceipt(
      right: right,
      reference: reference.trim(),
      submittedAt:
          DateTime.tryParse(json['submittedAt'] as String? ?? '') ??
          DateTime.now(),
    );
  }
}

/// One recorded consent, as the Privacy screen lists it (SEC-08, ONB-7, BEN-3).
class ConsentRecordSummary {
  const ConsentRecordSummary({
    required this.purpose,
    required this.agreedAt,
    this.isWithdrawable = false,
    this.withdrawnAt,
    this.blockedReason,
  });

  /// What the agreement covers, in the user's words. Also the value sent back to the
  /// server as `purpose` when this row is withdrawn — the same field, never a `DataRight`
  /// name, which is exactly what the BEN-3 defect got wrong.
  final String purpose;
  final DateTime agreedAt;

  /// Whether it may lawfully be withdrawn right now. Server-decided: whether a consent can
  /// be withdrawn depends on whether a notarization is in progress, which the client does
  /// not know and must not guess.
  final bool isWithdrawable;

  /// When this consent was withdrawn, or `null` if it still stands.
  final DateTime? withdrawnAt;

  /// Why [isWithdrawable] is false right now, in the server's own words — present only
  /// while something blocks withdrawal (e.g. a notarization in progress). `null` when
  /// there is nothing to say, which also covers a consent whose lawful basis was never
  /// withdrawable to begin with.
  final String? blockedReason;
}
