import 'package:mobile/core/l10n/l10n.dart';

/// What the registry said about a document (DEL-1, FR-DEL-04, INT-07).
///
/// **Three outcomes, from seven server statuses, and the collapse is the point.**
/// `POST /verify/document` returns `isValid: false` for two entirely different situations:
/// the document does not match the registry, and the verification service could not be
/// reached. Reading `isValid` alone would tell a user whose deed is perfectly good that it
/// failed verification, because DocOnChain happened to be down. That is not a cosmetic
/// difference — it is the difference between "your document is fine" and "your document is
/// worthless", delivered to someone who cannot tell we got it wrong. See `WN-054`.
///
/// So a negative answer keys off `verificationStatus`, never off `isValid: false`. A
/// positive one is `isValid: true` (see [VerificationResult.fromJson]).
enum VerificationOutcome {
  /// The registry confirms the act.
  verified,

  /// The registry has a view, and it is negative — no such document, or the file has
  /// changed since it was sealed. The two are not distinguishable from the client, and the
  /// copy says both rather than picking one.
  notVerified,

  /// Nothing was learned. **Not a negative.** Our credentials, our connection, our
  /// malformed request — none of which is the user's document's fault.
  couldNotCheck;

  /// Maps the server's `verificationStatus` (DEL-1's only input for this decision).
  ///
  /// An unrecognised status maps to [couldNotCheck], not to [notVerified]. A vocabulary the
  /// client has not seen before is a gap in the client, and defaulting a gap to "your
  /// document is not real" is the failure this whole enum exists to prevent.
  static VerificationOutcome fromStatus(String? status) => switch (status
      ?.trim()
      .toLowerCase()) {
    'verified' => VerificationOutcome.verified,
    // The vault has a view and it is not a good one.
    'not_found' ||
    'not_verified' ||
    'failed' => VerificationOutcome.notVerified,
    // Ours, not theirs: an expired service token, an unreachable host, a request we
    // built wrong. `unauthorized` in particular is about *our* DocOnChain credentials.
    'unauthorized' ||
    'unavailable' ||
    'invalid_request' => VerificationOutcome.couldNotCheck,
    _ => VerificationOutcome.couldNotCheck,
  };

  String titleOf(AppL10n l10n) => switch (this) {
    VerificationOutcome.verified => l10n.delVerifiedTitle,
    VerificationOutcome.notVerified => l10n.delNotVerifiedTitle,
    VerificationOutcome.couldNotCheck => l10n.delUncheckedTitle,
  };
}

/// The registry's answer, as the app uses it (FR-DEL-02, FR-DEL-04).
class VerificationResult {
  const VerificationResult({
    required this.outcome,
    this.documentCode,
    this.actNumber,
    this.title,
    this.notaryName,
    this.executedAt,
  });

  final VerificationOutcome outcome;

  /// The code a user can hand to someone else. Nullable: a failed check may not echo it.
  final String? documentCode;
  final String? actNumber;
  final String? title;
  final String? notaryName;
  final DateTime? executedAt;

  bool get isVerified => outcome == VerificationOutcome.verified;

  /// The verdict's sentence, shared by the Verify screen and the document page.
  ///
  /// Names the notary and the date only when the server sent both. Both are nullable,
  /// and on stg-qlegal 2026-11-02 a sealed document came back with neither: filling the
  /// gaps with the field labels read "notarized by Notarized by on Date notarized".
  String bodyOf(AppL10n l10n) {
    final String? notary = notaryName;
    final DateTime? date = executedAt;
    return switch (outcome) {
      VerificationOutcome.verified =>
        notary != null && date != null
            ? l10n.delVerifiedBody(notary, PhFormats.dateLong(date))
            : l10n.delVerifiedBodyPlain,
      VerificationOutcome.notVerified => l10n.delNotVerifiedBody,
      VerificationOutcome.couldNotCheck => l10n.delUncheckedBody,
    };
  }

  /// Reads the server's payload.
  ///
  /// Every field is treated as absent-until-proven: the schema marks all of them nullable,
  /// and a screen that renders `null` as the word "null" beside a legal act is worse than
  /// one that omits the line.
  ///
  /// **`isValid: true` is the one unambiguous signal.** The server sets it only when
  /// DocOnChain confirmed the document (`verify.service.ts`), while `verificationStatus` is
  /// then DocOnChain's own word: `SUCCEED` on stg-qlegal 2026-11-02, which
  /// [VerificationOutcome.fromStatus] did not know, so a sealed, genuine document read "We couldn't check just now". Only
  /// `isValid: false` needs the status to tell a bad document from an outage.
  static VerificationResult fromJson(Map<String, Object?> json) =>
      VerificationResult(
        outcome: json['isValid'] == true
            ? VerificationOutcome.verified
            : VerificationOutcome.fromStatus(
                json['verificationStatus'] as String?,
              ),
        documentCode: _string(json['documentCode']),
        actNumber: _string(json['actNumber']),
        title: _string(json['title']),
        notaryName: _string(json['enpName']),
        executedAt: DateTime.tryParse(json['executedAt'] as String? ?? ''),
      );

  /// Reads QSIGN's Tier 1 answer (`GET /document-verification/{code}`).
  ///
  /// `verified` is the registry confirming the seal; `not_found` is a negative answer.
  /// **A voided notarial book entry is not verified**: the seal is genuine but the notary
  /// has voided the act it records. Any other status is a vocabulary this build does not
  /// know, which is [VerificationOutcome.couldNotCheck], never a negative.
  static VerificationResult fromQsignJson(Map<String, Object?> json) {
    final Object? status = json['status'];
    if (status == 'not_found') {
      return VerificationResult(
        outcome: VerificationOutcome.notVerified,
        documentCode: _string(json['scannedCode']),
      );
    }
    if (status != 'verified') {
      return const VerificationResult(
        outcome: VerificationOutcome.couldNotCheck,
      );
    }
    final Object? document = json['document'];
    final Object? notary = json['notary'];
    final Map<String, Object?> doc = document is Map<String, Object?>
        ? document
        : const <String, Object?>{};
    final Map<String, Object?> enp = notary is Map<String, Object?>
        ? notary
        : const <String, Object?>{};
    return VerificationResult(
      outcome: json['entryVoided'] == true
          ? VerificationOutcome.notVerified
          : VerificationOutcome.verified,
      documentCode: _string(json['verificationCode']),
      actNumber: _string(json['enbEntryNumber']),
      title: _string(doc['title']),
      notaryName: _string(enp['name']),
      executedAt: DateTime.tryParse(
        _string(doc['notarizedAt']) ?? _string(doc['sealedAt']) ?? '',
      ),
    );
  }

  static String? _string(Object? value) {
    if (value is! String) return null;
    final String trimmed = value.trim();
    return trimmed.isEmpty ? null : trimmed;
  }
}
