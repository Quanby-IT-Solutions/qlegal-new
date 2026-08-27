import 'package:mobile/core/l10n/l10n.dart';

/// A Data Privacy Act right the user can exercise (SET-1, FR-SET-04, SEC-12).
///
/// **Each carries its own consequence statement, as a property.** FR-SET-04 requires "a
/// plain consequence statement" per right, and a screen that renders four rights from a
/// list while the sentences live somewhere else is a screen where the fifth right ships
/// without one.
enum DataRight {
  /// View the consents ONB-7 recorded (SEC-08).
  viewConsents,

  /// Withdraw one, where lawful.
  withdrawConsent,

  /// Request a copy of everything held (portability).
  requestCopy,

  /// Request erasure.
  deleteAccount;

  String labelOf(AppL10n l10n) => switch (this) {
    DataRight.viewConsents => l10n.setRightConsents,
    DataRight.withdrawConsent => l10n.setRightWithdraw,
    DataRight.requestCopy => l10n.setRightCopy,
    DataRight.deleteAccount => l10n.setRightDelete,
  };

  /// The plain consequence FR-SET-04 requires.
  String consequenceOf(AppL10n l10n) => switch (this) {
    DataRight.viewConsents => l10n.setRightConsentsConsequence,
    DataRight.withdrawConsent => l10n.setRightWithdrawConsequence,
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

  final DataRight right;
  final String reference;
  final DateTime submittedAt;

  static DataRightReceipt? fromJson(
    DataRight right,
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

/// One recorded consent, as the Privacy screen lists it (SEC-08, ONB-7).
class ConsentRecordSummary {
  const ConsentRecordSummary({
    required this.purpose,
    required this.agreedAt,
    this.isWithdrawable = false,
  });

  /// What the agreement covers, in the user's words.
  final String purpose;
  final DateTime agreedAt;

  /// Whether it may lawfully be withdrawn right now. Server-decided: whether a consent can
  /// be withdrawn depends on whether a notarization is in progress, which the client does
  /// not know and must not guess.
  final bool isWithdrawable;
}
