import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/features/payment/data/payment_client.dart';
import 'package:mobile/features/payment/domain/payment_outcome.dart';
import 'package:mobile/features/payment/presentation/screens/payment_screen.dart';

part 'payment_route.g.dart';

/// The payment endpoints. Refuses until the transport (`R-01`) and the merchant
/// configuration (INT-06) exist — two different gaps, and only one of them is ours.
@Riverpod(keepAlive: true)
PaymentClient paymentClient(Ref ref) => const UnavailablePaymentClient();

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
      final PaymentAttempt attempt = await ref
          .read(paymentClientProvider)
          .start(id);
      if (!mounted) return;
      setState(() => _attempt = attempt);
      guard.end(id, succeeded: attempt.outcome.isPaid);
    } on Object {
      // The gateway is not configured (INT-06). Not an error surface: the screen says
      // what is true and routes to support, rather than offering a retry that cannot
      // succeed.
      if (!mounted) return;
      setState(() => _available = false);
      guard.end(id, succeeded: false);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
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
