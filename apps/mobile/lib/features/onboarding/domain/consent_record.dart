import 'package:flutter/foundation.dart';

/// What a consent is *for* (SEC-08 — "unbundled").
///
/// **Unbundled means one purpose per consent**, and the enum exists so that adding a
/// second purpose later cannot be done by quietly widening the first. Under RA 10173,
/// consent obtained for identity verification does not cover anything else, and a single
/// "I agree" covering several purposes is the shape the requirement prohibits.
///
/// The backend's `users.termsAcceptedAt` is a single timestamp covering "T&C / Data
/// Privacy Act" together — bundled, unversioned, and therefore not a record this can be
/// written to. See `R-21`.
enum ConsentPurpose {
  /// FR-ON-07 — capturing and processing identity documents and biometrics so a notary
  /// can confirm the signatory is who they say they are.
  identityVerification('identity_verification');

  const ConsentPurpose(this.wireName);

  final String wireName;
}

/// One consent, as SEC-08 requires it recorded.
///
/// SEC-08 names three things and this carries all three: **what** was consented to, **when**,
/// and **which version of the notice** was on screen at the time. The version is the one
/// most often left out and the one that matters most later: a consent record that cannot
/// say what the person actually read is not evidence of anything.
@immutable
class ConsentRecord {
  const ConsentRecord({
    required this.purpose,
    required this.grantedAt,
    required this.noticeVersion,
  }) : assert(
         noticeVersion != '',
         'SEC-08: consent is recorded with the version of the notice shown. A record that '
         'cannot say what the person read is not evidence.',
       );

  final ConsentPurpose purpose;

  /// When the affirmative action happened. UTC, because a consent record read in another
  /// timezone must still say the same moment.
  final DateTime grantedAt;

  /// The Privacy Notice version displayed. FND-5 surfaces it; ONB-7 records it.
  final String noticeVersion;

  Map<String, String> toJson() => <String, String>{
    'purpose': purpose.wireName,
    'grantedAt': grantedAt.toUtc().toIso8601String(),
    'noticeVersion': noticeVersion,
  };

  static ConsentRecord? fromJson(Map<String, Object?> json) {
    final Object? purpose = json['purpose'];
    final Object? grantedAt = json['grantedAt'];
    final Object? version = json['noticeVersion'];
    if (purpose is! String || grantedAt is! String || version is! String) {
      return null;
    }
    if (version.isEmpty) return null;
    final DateTime? when = DateTime.tryParse(grantedAt);
    if (when == null) return null;
    for (final ConsentPurpose value in ConsentPurpose.values) {
      if (value.wireName == purpose) {
        return ConsentRecord(
          purpose: value,
          grantedAt: when,
          noticeVersion: version,
        );
      }
    }
    return null;
  }

  @override
  bool operator ==(Object other) =>
      other is ConsentRecord &&
      other.purpose == purpose &&
      other.grantedAt == grantedAt &&
      other.noticeVersion == noticeVersion;

  @override
  int get hashCode => Object.hash(purpose, grantedAt, noticeVersion);
}
