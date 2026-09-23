import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/features/help/data/support_messages.dart';
import 'package:mobile/features/help/data/support_tickets.dart';
import 'package:mobile/features/help/presentation/screens/support_chat_screen.dart';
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

/// Messaging a person at QLegal (WIR-19). Reachable because of BEN-1.
@Riverpod(keepAlive: true)
SupportMessages supportMessages(Ref ref) =>
    HttpSupportMessages(ref.watch(dioProvider));

/// Who is available to message right now.
///
/// **Asked, never assumed.** FR-SUP-01's criterion is that the chat control is never drawn
/// as available when it is not, and an empty support roster is a real state — a Sunday
/// evening, a team offline. Failing to ask is treated the same as nobody being there: the
/// hotline still works and is on the same screen.
@Riverpod(keepAlive: true)
Future<List<SupportPeer>> supportPeers(Ref ref) async {
  try {
    return await ref.read(supportMessagesProvider).peers();
  } on Object {
    return const <SupportPeer>[];
  }
}

/// The Help tab, wired (SUP-1).
///
/// **Reads FND-4's providers rather than owning a second channel.** The hotline, the chat
/// opener and the dialler all come from `SupportScope`'s providers, so the number shown
/// here and the number the support sheet dials cannot diverge.
class HelpRoute extends ConsumerStatefulWidget {
  const HelpRoute({
    super.key,
    required this.onRefresher,
    this.fromPath,
    this.conversationId,
  });

  /// FR-SUP-05's How-it-works refresher — ONB-2's screen, not a second copy of it.
  final VoidCallback onRefresher;

  /// The screen the user came from, for FR-SUP-04's contextual entry.
  final String? fromPath;

  /// A conversation to open straight away (`WN-255`).
  ///
  /// **Set when the user followed a reply.** A notification about a message that landed
  /// them on the channel menu was asking them to find their own way back to the thread it
  /// was about — and the Chat control there opens a conversation with the first available
  /// peer, which need not be the one who replied. Null for every other way in, which
  /// leaves the menu exactly as it was.
  final String? conversationId;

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

  /// WIR-19 — the open conversation, and what is in it.
  SupportConversation? _conversation;
  List<DirectMessage> _thread = const <DirectMessage>[];
  bool _chatSending = false;
  bool _chatFailed = false;

  @override
  void initState() {
    super.initState();
    _openNamedConversation();
  }

  /// Opens the conversation the deep link named, if it named one.
  ///
  /// **Also on update, not only on mount.** Help is a shell branch, so a second
  /// notification followed while this screen is already open changes the query without
  /// rebuilding the state — and the user would watch a tap do nothing for the second time.
  @override
  void didUpdateWidget(HelpRoute oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.conversationId != oldWidget.conversationId) {
      _openNamedConversation();
    }
  }

  void _openNamedConversation() {
    final String id = widget.conversationId?.trim() ?? '';
    if (id.isEmpty || _conversation?.id == id) return;
    // Only the id is needed: `_openThread` reads the thread from the server and the chat
    // screen sends by id. Nothing here invents a conversation that does not exist — an id
    // the server does not know answers with a failure, not with an empty thread presented
    // as a real one.
    unawaited(_openThread(SupportConversation(id: id)));
  }

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final bool isOffline = ref.watch(connectivityMonitorProvider).isOffline;
    final SupportContact contact = ref.watch(supportContactProvider);

    Future<void> chat() async {
      // WIR-19 — the platform's own DM system, so INT-09's vendor selection is not needed.
      // Nobody available is a real answer and not an error: the conversation does not
      // open, and the hotline on this same screen is the channel that still works.
      final PlatformSupportChat platform = PlatformSupportChat(
        ref.read(supportMessagesProvider),
      );
      try {
        final SupportConversation? conversation = await platform.start(
          ref.read(supportContextControllerProvider),
        );
        if (conversation == null) {
          _sayUnavailable();
          return;
        }
        await _openThread(conversation);
      } on Object {
        _sayUnavailable();
      }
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

    final SupportConversation? conversation = _conversation;
    if (conversation != null) {
      return SupportChatScreen(
        messages: _thread,
        // WIR-11's profile, which is the only place the app knows its own user id. Empty
        // while it loads: everything then reads as incoming, which is the safer way to be
        // wrong — a reply mistaken for your own words is worse than the reverse.
        selfId: ref.watch(currentProfileProvider).value?.id ?? '',
        isSending: _chatSending,
        hasFailed: _chatFailed,
        onSend: (String body) => _send(conversation.id, body),
        onBack: () => setState(() {
          _conversation = null;
          _thread = const <DirectMessage>[];
          _chatFailed = false;
        }),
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
      // WIR-19 — drawn only when somebody is there. Absent while the roster loads: a card
      // that appears a second late is better than one that opens onto nobody.
      isChatAvailable:
          ref.watch(supportPeersProvider).value?.isNotEmpty ?? false,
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

  /// Shows a conversation, and marks it read.
  ///
  /// Read is recorded on **opening**, not on sending: a user who reads a reply and does
  /// not answer has still read it, and leaving it unread would keep telling them about a
  /// message they have seen.
  Future<void> _openThread(SupportConversation conversation) async {
    final List<DirectMessage> thread = await ref
        .read(supportMessagesProvider)
        .messages(conversation.id);
    if (!mounted) return;
    setState(() {
      _conversation = conversation;
      _thread = thread;
    });
    try {
      await ref.read(supportMessagesProvider).markRead(conversation.id);
    } on Object {
      // A read receipt that did not land is not worth interrupting a conversation for.
    }
  }

  Future<void> _send(String conversationId, String body) async {
    setState(() {
      _chatSending = true;
      _chatFailed = false;
    });
    try {
      final DirectMessage sent = await ref
          .read(supportMessagesProvider)
          .send(conversationId, body);
      if (!mounted) return;
      setState(() {
        _chatSending = false;
        _thread = <DirectMessage>[..._thread, sent];
      });
    } on Object {
      // The text is still in the field, which is what the copy promises. Retry is the
      // user's tap: a support message sent twice is two conversations to answer.
      if (!mounted) return;
      setState(() {
        _chatSending = false;
        _chatFailed = true;
      });
    }
  }

  /// Says nobody is on chat, on this screen, where the hotline also is.
  ///
  /// Its own method so the `BuildContext` is read after the `mounted` check on this State
  /// rather than across an await inside `build`.
  void _sayUnavailable() {
    if (!mounted) return;
    ScaffoldMessenger.maybeOf(
      context,
    )?.showSnackBar(SnackBar(content: Text(context.l10n.supChatUnavailable)));
  }
}
