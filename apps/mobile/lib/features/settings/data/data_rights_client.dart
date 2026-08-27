import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/settings/domain/data_right.dart';

/// The data-subject-rights transport (SET-1, FR-SET-04, SEC-12).
abstract interface class DataRightsClient {
  /// The consents recorded for this account (SEC-08, ONB-7).
  Future<List<ConsentRecordSummary>> consents();

  /// Withdraws one consent, where lawful. The server decides lawfulness.
  Future<DataRightReceipt> withdraw(String purpose);

  /// Requests a copy of everything held.
  Future<DataRightReceipt> requestCopy();

  /// Requests erasure.
  Future<DataRightReceipt> requestDeletion();
}

/// The shipped implementation: **refuses**.
///
/// Two gaps, and they are different in kind — worth separating rather than reporting as one
/// "backend gap" (see `WN-058`).
///
/// **No data-subject-rights routes exist at all.** Searching `packages/contracts/src` and
/// `apps/backend/src` for a data-copy or account-deletion route returns the admin
/// `/admin/users/soft-delete` — a staff action performed *on* a user — and
/// `/compliance/exports`, which belongs to the compliance-audit module. Neither is a person
/// exercising a right over their own data, and using either would be the app pretending a
/// capability it does not have.
///
/// **Consent is one timestamp, not a set of records.** `user.termsAcceptedAt` is a single
/// nullable column covering "Terms & Conditions / Data Privacy Act consent" together. There
/// is no consent table, so "view your consents" has nothing granular to show and "withdraw
/// one" has nothing granular to withdraw.
///
/// It throws rather than returning an empty list, because an empty consent list renders as
/// *"you have agreed to nothing"* — which is false, and is exactly the reassuring lie a
/// privacy screen must never tell.
class UnavailableDataRightsClient implements DataRightsClient {
  const UnavailableDataRightsClient();

  @override
  Future<List<ConsentRecordSummary>> consents() async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<DataRightReceipt> withdraw(String purpose) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<DataRightReceipt> requestCopy() async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<DataRightReceipt> requestDeletion() async =>
      throw FailureMapper.of(FailureKind.unknown);
}
