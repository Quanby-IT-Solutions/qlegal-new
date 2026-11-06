import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/features/help/data/support_tickets.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/help/presentation/screens/support_ticket_screen.dart';

/// The support message form on its own route, open to anyone (MQA-13 V).
///
/// **Why it exists.** Signed out, the help sheet had nothing to act on: no hotline while
/// open item #9 is unanswered, and chat needs a session. The user SF-29 offers that sheet
/// to is the one whose sign-in keeps failing. `/help` is session-gated, so the form it
/// carries could not be reached; this route draws the same [SupportTicketScreen] outside
/// it. The server takes the message without a session (`POST /tickets`) and answers with
/// a reference, which the screen shows.
///
/// The sending rules are Help's own (`help_route.dart`): attached to the account when
/// there is one (`WN-268`), the anonymous route otherwise; never retried automatically,
/// because a support message sent twice is two tickets; the draft kept on failure.
class SupportMessageRoute extends ConsumerStatefulWidget {
  const SupportMessageRoute({super.key});

  @override
  ConsumerState<SupportMessageRoute> createState() =>
      _SupportMessageRouteState();
}

class _SupportMessageRouteState extends ConsumerState<SupportMessageRoute> {
  SupportTicketDraft _draft = const SupportTicketDraft();
  SupportTicketReceipt? _receipt;
  bool _sending = false;
  bool _failed = false;
  bool _validate = false;

  void _leave() {
    if (context.canPop()) {
      context.pop();
    } else {
      context.go(AppRoutes.login);
    }
  }

  Future<void> _send() async {
    final SupportTicketDraft ticket = _draft;
    if (!ticket.isComplete) {
      setState(() => _validate = true);
      return;
    }
    setState(() {
      _sending = true;
      _failed = false;
    });
    try {
      final SupportTicketReceipt receipt = await ref
          .read(supportTicketsProvider)
          .submit(ticket, asSignedInUser: ref.read(hasValidSessionProvider));
      if (!mounted) return;
      setState(() {
        _sending = false;
        _receipt = receipt;
      });
    } on Object {
      if (!mounted) return;
      setState(() {
        _sending = false;
        _failed = true;
      });
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SupportTicketScreen(
      draft: _draft,
      receipt: _receipt,
      isSending: _sending,
      hasFailed: _failed,
      showValidation: _validate,
      onChanged: (SupportTicketDraft next) => _draft = next,
      onBack: _leave,
      onSend: _send,
    ),
  );
}
