import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/features/payment/data/http_payment_client.dart';
import 'package:mobile/features/payment/data/payment_client.dart';
import 'package:mobile/features/payment/domain/payment_outcome.dart';
import 'package:mobile/features/payment/presentation/screens/payment_screen.dart';

part 'payment_route.g.dart';

/// The payment endpoints (WIR-15). Reachable because of BEN-1.
///
/// **The merchant configuration is still the Client's** (INT-06). The transport is real
/// now, so a gateway that is not configured comes back as a server failure rather than as
/// a refusing seam — which the screen already draws as "not available", not as an error
/// the user can retry into.
@Riverpod(keepAlive: true)
HttpPaymentClient paymentClient(Ref ref) =>
    HttpPaymentClient(ref.watch(dioProvider));

/// One guard per app run, so a payment that succeeded stays un-submittable even if the
/// user navigates back to the screen (FR-REQ-07).
@Riverpod(keepAlive: true)
PaymentSubmissionGuard paymentSubmissionGuard(Ref ref) =>
    PaymentSubmissionGuard();

/// REQ-2's route — where REQ-1's review step hands off.
class PaymentRoute extends ConsumerStatefulWidget {
  const PaymentRoute({super.key, this.appointmentId, this.amountPhp = 0});

  final String? appointmentId;
  final int amountPhp;

  @override
  ConsumerState<PaymentRoute> createState() => _PaymentRouteState();
}

class _PaymentRouteState extends ConsumerState<PaymentRoute> {
  PaymentAttempt? _attempt;
  bool _submitting = false;
  bool _available = true;
  bool _acknowledged = false;

  Future<void> _handOff() async {
    final String? id = widget.appointmentId;
    if (id == null) return;

    final PaymentSubmissionGuard guard = ref.read(
      paymentSubmissionGuardProvider,
    );
    // The double-tap guard. The network half is FND-6's: a POST is not in the idempotent
    // allow-list, so the transport will never repeat it by itself (NFR-OFF-07).
    if (!guard.begin(id)) return;

    setState(() => _submitting = true);
    try {
      PaymentAttempt attempt = await ref.read(paymentClientProvider).start(id);
      if (!mounted) return;
      setState(() => _attempt = attempt);

      // WIR-15 — a gateway that has not settled is polled to resolution rather than left
      // on an indeterminate screen. The wait ends in `timedOut`, never in a guess: at that
      // moment nobody knows whether the money moved, and saying either thing would be
      // wrong half the time (`WN-046`).
      if (attempt.outcome.resolvesByPolling) {
        attempt = await ref.read(paymentClientProvider).awaitResolution(id);
        if (!mounted) return;
        setState(() => _attempt = attempt);
      }
      guard.end(id, succeeded: attempt.outcome.isPaid);
      _countForHelp(paid: attempt.outcome.isPaid);
    } on Object {
      // The gateway is not configured (INT-06). Not an error surface: the screen says
      // what is true and routes to support, rather than offering a retry that cannot
      // succeed.
      if (!mounted) return;
      setState(() => _available = false);
      guard.end(id, succeeded: false);
      _countForHelp(paid: false);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  /// SF-29 (MQA-8 F4): a second payment that does not go through brings help unasked.
  void _countForHelp({required bool paid}) {
    final SupportContextController support = ref.read(
      supportContextControllerProvider.notifier,
    );
    paid ? support.recordSuccess('payment') : support.recordFailure('payment');
  }

  Future<void> _checkAgain() async {
    final String? id = widget.appointmentId;
    if (id == null) return;
    // A `GET`, so it is safe to repeat — and it is not a second payment, which is what
    // the timeout screen's copy says.
    try {
      final PaymentAttempt attempt = await ref
          .read(paymentClientProvider)
          .status(id);
      if (mounted) setState(() => _attempt = attempt);
    } on Object {
      if (mounted) setState(() => _available = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final String? id = widget.appointmentId;
    return Scaffold(
      body: PaymentScreen(
        amountPhp: widget.amountPhp,
        attempt: _attempt,
        isAvailable: _available,
        isSubmitting: _submitting,
        canSubmit:
            id == null || !ref.read(paymentSubmissionGuardProvider).hasPaid(id),
        hasAcknowledgedPolicy: _acknowledged,
        onAcknowledgePolicy: (bool next) =>
            setState(() => _acknowledged = next),
        onBack: () => context.go(AppRoutes.home),
        onHandOff: _handOff,
        onRetry: () {
          setState(() => _attempt = null);
          _handOff();
        },
        onCheckAgain: _checkAgain,
        // DEL-1 owns document retrieval; the receipt lands with it.
        onViewReceipt: null,
        onGetHelp: () => context.go(AppRoutes.help),
      ),
    );
  }
}
