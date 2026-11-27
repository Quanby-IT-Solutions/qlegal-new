import 'package:mobile/core/l10n/l10n.dart';

/// What the registry said about a notary's commission.
///
/// **The other QR on a sealed document.** The backend stamps
/// `…/verify/enp-commission?commission=<no>&roll=<no>` into the DocOnChain seal as
/// `quanby_url` — `build-doconchain-document-stamp.ts` — so an instrument carries two
/// different checks: one for the document, one for the person who notarised it. Web has had
/// the second since the commission-verification page shipped; this is its mobile half.
///
/// **Three outcomes from a two-field answer, for the same reason `VerificationOutcome` has
/// three.** The endpoint answers `found: false` for "no such commission", and a network
/// drop or the per-IP rate limit answers nothing at all. Collapsing those would tell a
/// client standing in front of a notary that the notary is not commissioned because the
/// phone could not reach the registry. See `WN-054` for the document-side version of
/// exactly this mistake.
enum EnpCommissionOutcome {
  /// The registry has this commission on record.
  found,

  /// The registry answered, and has no such commission and roll number.
  notFound,

  /// Nothing was learned. **Not a negative**, and never rendered as one.
  couldNotCheck,
}

/// The standing of a commission the registry does hold.
///
/// Exactly the three the server declares in `commissionRecordStatus`, which web renders as
/// a badge. An unrecognised value maps to null rather than to a fourth: a vocabulary this
/// build has not seen is a gap in the build, and guessing "suspended" about a working
/// notary is the costliest guess available.
enum EnpCommissionRecordStatus {
  active,
  expired,
  suspended;

  static EnpCommissionRecordStatus? fromJson(Object? value) =>
      switch ((value is String ? value : '').trim().toLowerCase()) {
        'active' => EnpCommissionRecordStatus.active,
        'expired' => EnpCommissionRecordStatus.expired,
        'suspended' => EnpCommissionRecordStatus.suspended,
        _ => null,
      };

  String labelOf(AppL10n l10n) => switch (this) {
    EnpCommissionRecordStatus.active => l10n.verifyCommissionStatusActive,
    EnpCommissionRecordStatus.expired => l10n.verifyCommissionStatusExpired,
    EnpCommissionRecordStatus.suspended => l10n.verifyCommissionStatusSuspended,
  };
}

/// The commission and roll numbers a scan or a typed form carries.
///
/// The pair travels together because the endpoint refuses either alone — `commission and
/// roll query parameters are required` — and a screen that let one be submitted without
/// the other would spend a rate-limited request to be told so.
class EnpCommissionRef {
  const EnpCommissionRef({required this.commissionNo, required this.rollNo});

  final String commissionNo;
  final String rollNo;

  @override
  bool operator ==(Object other) =>
      other is EnpCommissionRef &&
      other.commissionNo == commissionNo &&
      other.rollNo == rollNo;

  @override
  int get hashCode => Object.hash(commissionNo, rollNo);

  @override
  String toString() =>
      'EnpCommissionRef(commission: $commissionNo, roll: $rollNo)';
}

/// The registry's answer about a commission, as the app uses it.
///
/// Field names are the server's own, from `VerifyEnpCommissionStatusResponse`: every one is
/// nullable there, so every one is absent-until-proven here. A screen that prints the word
/// "null" beside a notarial commission is worse than one that omits the line.
class EnpCommissionStatus {
  const EnpCommissionStatus({
    required this.outcome,
    this.enpName,
    this.commissionNo,
    this.rollNo,
    this.commissionValidUntil,
    this.scCommissionStatus,
    this.recordStatus,
    this.headline,
    this.message,
  });

  const EnpCommissionStatus.couldNotCheck()
    : this(outcome: EnpCommissionOutcome.couldNotCheck);

  final EnpCommissionOutcome outcome;
  final String? enpName;
  final String? commissionNo;
  final String? rollNo;

  /// As the server sent it. **Not parsed into a `DateTime`**: the field is a server-rendered
  /// date string, and re-parsing it to re-render it is two chances to shift a commission's
  /// expiry by a day across a timezone for no gain.
  final String? commissionValidUntil;

  /// The Supreme Court's own wording for this commission, passed through verbatim.
  final String? scCommissionStatus;

  final EnpCommissionRecordStatus? recordStatus;

  /// The server's sentences. Preferred over local copy when present — the registry is
  /// entitled to explain its own answer, and web shows these verbatim.
  final String? headline;
  final String? message;

  bool get isFound => outcome == EnpCommissionOutcome.found;

  static EnpCommissionStatus fromJson(Map<String, Object?> json) {
    final bool found = json['found'] == true;
    return EnpCommissionStatus(
      outcome: found
          ? EnpCommissionOutcome.found
          : EnpCommissionOutcome.notFound,
      enpName: _string(json['enpName']),
      commissionNo: _string(json['commissionNo']),
      rollNo: _string(json['rollNo']),
      commissionValidUntil: _string(json['commissionValidUntil']),
      scCommissionStatus: _string(json['scCommissionStatus']),
      recordStatus: EnpCommissionRecordStatus.fromJson(
        json['commissionRecordStatus'],
      ),
      headline: _string(json['headline']),
      message: _string(json['message']),
    );
  }

  static String? _string(Object? value) {
    if (value is! String) return null;
    final String trimmed = value.trim();
    return trimmed.isEmpty ? null : trimmed;
  }
}
