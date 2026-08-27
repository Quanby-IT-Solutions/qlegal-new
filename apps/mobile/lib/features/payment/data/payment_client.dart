import 'package:mobile/core/shell/failure.dart';
import 'package:mobile/core/shell/failure_mapper.dart';
import 'package:mobile/features/payment/domain/payment_outcome.dart';

/// The payment endpoints (REQ-2, FR-REQ-06..08, INT-06).
///
/// Transcribed from `appointments.contract.ts`:
///
/// | Route | Purpose |
/// |---|---|
/// | `GET /appointments/{id}/meeting-payment` | status, total, breakdown, `checkoutUrl` |
/// | `POST /appointments/{id}/meeting-payment` | create or refresh a TLPE payment |
/// | `GET …/meeting-payment/brands` | AltPayNet brands and checkout process |
///
/// **`start` is a POST and is therefore never auto-retried.** FND-6's `NetworkPolicy`
/// allow-lists `GET`, `HEAD` and `OPTIONS`, so this is a property of the transport rather
/// than of anyone remembering — which is what NFR-OFF-07 and FR-REQ-07 both require. A
/// retried payment POST is a second charge.
abstract interface class PaymentClient {
  /// Creates or refreshes the payment and returns where to send the user.
  ///
  /// The server treats a repeat call for the same appointment as a **refresh**, not a new
  /// charge, which is why the client's duplicate guard is about the *user tapping twice*
  /// rather than about the endpoint.
  Future<PaymentAttempt> start(String appointmentId, {String? optionCode});

  /// Asks where the payment has got to. A `GET`, so it may be retried freely.
  Future<PaymentAttempt> status(String appointmentId);
}

/// The shipped implementation: refuses.
///
/// Two things are missing, and they are different. The transport is `R-01`, as everywhere.
/// **The merchant configuration and sandbox are INT-06** — the ticket names them, and they
/// are the Client's: a sandbox key cannot be inferred from a contract. The five outcomes
/// are built and provable against a fake; demonstrating them "in sandbox", which the
/// Definition of Done asks for, needs credentials nobody has yet.
class UnavailablePaymentClient implements PaymentClient {
  const UnavailablePaymentClient();

  @override
  Future<PaymentAttempt> start(
    String appointmentId, {
    String? optionCode,
  }) async => throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<PaymentAttempt> status(String appointmentId) async =>
      throw FailureMapper.of(FailureKind.unknown);
}

/// Guards against paying twice (REQ-2, FR-REQ-07).
///
/// **Two different duplicates, and only one is the network's.** The criterion names a
/// double tap *and* a retry on a flaky connection. The retry half is FND-6's — a POST is
/// not in the idempotent allow-list, so the transport will not repeat it. The double-tap
/// half is this: a control that stays live while the first request is in flight, on a
/// screen where the user has every reason to tap again because nothing visibly happened.
class PaymentSubmissionGuard {
  PaymentSubmissionGuard();

  String? _inFlight;
  final Set<String> _completed = <String>{};

  /// Whether a submission for [appointmentId] may proceed.
  bool canSubmit(String appointmentId) =>
      _inFlight == null && !_completed.contains(appointmentId);

  /// Marks a submission as started. Returns false if one is already running or done.
  bool begin(String appointmentId) {
    if (!canSubmit(appointmentId)) return false;
    _inFlight = appointmentId;
    return true;
  }

  /// Releases the guard.
  ///
  /// [succeeded] latches the appointment permanently: a payment that went through must
  /// not be submittable again from the same screen, even after the user navigates back to
  /// it. Anything else releases, because a failure the user chooses to retry is exactly
  /// what FR-REQ-07 permits — with "explicit confirmation" being the tap itself.
  void end(String appointmentId, {required bool succeeded}) {
    if (_inFlight == appointmentId) _inFlight = null;
    if (succeeded) _completed.add(appointmentId);
  }

  bool hasPaid(String appointmentId) => _completed.contains(appointmentId);
}
