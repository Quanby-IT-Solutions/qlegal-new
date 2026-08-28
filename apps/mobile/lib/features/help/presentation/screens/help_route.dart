import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/features/help/data/support_tickets.dart';
import 'package:mobile/features/help/domain/help_entry.dart';
import 'package:mobile/features/help/presentation/screens/help_screen.dart';
import 'package:mobile/features/help/presentation/screens/help_topic_screen.dart';
import 'package:mobile/features/help/presentation/screens/support_ticket_screen.dart';

part 'help_route.g.dart';

/// The support-ticket transport (WIR-4). **A real one** — `POST /tickets` is anonymous and
/// its handler reads only the request body, verified by reading the handler rather than the
/// decorator (`WN-069`).
@Riverpod(keepAlive: true)
SupportTickets supportTickets(Ref ref) =>
    HttpSupportTickets(ref.watch(dioProvider));

/// The Help tab, wired (SUP-1).
///
/// **Reads FND-4's providers rather than owning a second channel.** The hotline, the chat
/// opener and the dialler all come from `SupportScope`'s providers, so the number shown
/// here and the number the support sheet dials cannot diverge.
class HelpRoute extends ConsumerStatefulWidget {
  const HelpRoute({super.key, required this.onRefresher, this.fromPath});

  /// FR-SUP-05's How-it-works refresher — ONB-2's screen, not a second copy of it.
  final VoidCallback onRefresher;

  /// The screen the user came from, for FR-SUP-04's contextual entry.
  final String? fromPath;

  @override
  ConsumerState<HelpRoute> createState() => _HelpRouteState();
}

class _HelpRouteState extends ConsumerState<HelpRoute> {
  ({String title, String body})? _open;

  /// WIR-4 — the message-a-person path, alongside chat and the hotline.
  SupportTicketDraft? _ticket;
  SupportTicketReceipt? _receipt;
  bool _sending = false;
  bool _failed = false;
  bool _validate = false;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final bool isOffline = ref.watch(connectivityMonitorProvider).isOffline;
    final SupportContact contact = ref.watch(supportContactProvider);

    Future<void> chat() async {
      final SupportChatOpener? opener = ref.read(supportChatOpenerProvider);
      // INT-09 is unselected (open item #5). A null opener is a deliberate no-op, exactly
      // as `SupportScope` treats it — the hotline is the channel that works, and it is on
      // this screen too.
      if (opener == null) return;
      await opener(ref.read(supportContextControllerProvider));
    }

    void dial() {
      // A hotline that is not configured has no URI to dial. Calling the dialler with a
      // null target would open the phone app on nothing, which reads as the app failing.
      final Uri? target = contact.dialUri;
      if (target != null) ref.read(supportDiallerProvider)(target);
    }

    final SupportTicketDraft? ticket = _ticket;
    if (ticket != null) {
      return SupportTicketScreen(
        draft: ticket,
        receipt: _receipt,
        isSending: _sending,
        hasFailed: _failed,
        showValidation: _validate,
        onChanged: (SupportTicketDraft next) => _ticket = next,
        onBack: () => setState(() {
          _ticket = null;
          _receipt = null;
          _failed = false;
          _validate = false;
        }),
        onSend: () async {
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
                .submit(ticket);
            if (!mounted) return;
            setState(() {
              _sending = false;
              _receipt = receipt;
            });
          } on Object {
            // The draft is untouched, which is what the copy promises: "your message is
            // still here". Retry is the user's tap — `NetworkPolicy` refuses to auto-retry
            // a write, and a support message sent twice is two tickets.
            if (!mounted) return;
            setState(() {
              _sending = false;
              _failed = true;
            });
          }
        },
      );
    }

    final ({String title, String body})? open = _open;
    if (open != null) {
      return HelpTopicScreen(
        title: open.title,
        body: open.body,
        isOffline: isOffline,
        onChat: chat,
        onCall: dial,
        onBack: () => setState(() => _open = null),
      );
    }

    return HelpScreen(
      contact: contact,
      isOffline: isOffline,
      onChat: chat,
      onCall: dial,
      onRefresher: widget.onRefresher,
      contextualEntry: widget.fromPath == null
          ? null
          : HelpCatalogue.forPath(l10n, widget.fromPath!),
      onOpenTopic: (HelpEntry entry) =>
          setState(() => _open = (title: entry.title, body: entry.body)),
      onOpenFaq: (FaqItem item) =>
          setState(() => _open = (title: item.question, body: item.answer)),
      onLeaveMessage: () => setState(
        () => _ticket = SupportTicketDraft(
          // The only context attached automatically, and it names a **screen** rather than
          // a document or a person: a support form that quietly attaches context is a form
          // that leaks it.
          helpTopic: widget.fromPath == null
              ? null
              : RouteRegistry.byPath(widget.fromPath!)?.helpTopic,
        ),
      ),
    );
  }
}
