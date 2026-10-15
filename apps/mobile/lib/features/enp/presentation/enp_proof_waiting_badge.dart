import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/enp/data/enp_appointment_events.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';

/// "Proof submitted" on a request card, so a lawyer sees from the list that a client's
/// payment proof is waiting without opening the request.
///
/// It reads what the detail screen's [EnpExternalPaymentCard] reads: `GET
/// /appointments/{id}/booking-quote/payment`, whose `externalPayment.proofStatus` is
/// `submitted` while a receipt waits to be confirmed or rejected. The list rows carry no
/// payment fields, so this is the only source. It draws nothing when the payment is paid,
/// is not a direct payment, or cannot be read: the card then still says "Quoted".
class EnpProofWaitingBadge extends ConsumerStatefulWidget {
  const EnpProofWaitingBadge({
    super.key,
    required this.appointmentId,
    required this.badge,
  });

  /// The appointment that carries the payment: the record's own id for a booking, the
  /// review's `quoteAppointmentId` for a document review.
  final String appointmentId;

  /// Draws a label in the list's own badge style.
  final Widget Function(String label) badge;

  @override
  ConsumerState<EnpProofWaitingBadge> createState() => _State();
}

class _State extends ConsumerState<EnpProofWaitingBadge> {
  bool _waiting = false, _fetching = false;

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  @override
  void didUpdateWidget(EnpProofWaitingBadge old) {
    super.didUpdateWidget(old);
    if (old.appointmentId != widget.appointmentId) {
      _waiting = false;
      unawaited(_load());
    }
  }

  Future<void> _load() async {
    if (_fetching) return;
    _fetching = true;
    try {
      final status = await ref
          .read(enpAppointmentsClientProvider)
          .quotePaymentStatus(widget.appointmentId);
      final summary = status['externalPayment'];
      final waiting =
          status['paid'] != true &&
          summary is Map &&
          summary['proofStatus'] == 'submitted';
      if (mounted) setState(() => _waiting = waiting);
    } catch (_) {
      // Unreadable draws no extra badge; the card keeps its status.
    } finally {
      _fetching = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    // A proof arriving, or a decision made elsewhere, changes the badge.
    ref.listen(enpAppointmentEventsProvider, (_, next) {
      if (next is AsyncData<int>) unawaited(_load());
    });
    if (!_waiting) return const SizedBox.shrink();
    return KeyedSubtree(
      key: const Key('enp-proof-waiting-badge'),
      child: widget.badge(context.l10n.enpExtPayBadgeSubmitted),
    );
  }
}
