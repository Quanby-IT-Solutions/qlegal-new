import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/core/navigation/route_registry.dart';
import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/help/data/published_faq_content.dart';
import 'package:mobile/features/help/data/support_tickets.dart';
import 'package:mobile/features/help/domain/lawyer_faq.dart';
import 'package:mobile/features/help/domain/published_faq.dart';
import 'package:mobile/features/help/presentation/screens/support_chat_screen.dart';
import 'package:mobile/features/help/presentation/open_support_chat.dart';
import 'package:mobile/features/help/presentation/widgets/chat_opening_sheet.dart';
import 'package:mobile/features/help/domain/help_entry.dart';
import 'package:mobile/features/help/presentation/screens/help_screen.dart';
import 'package:mobile/features/help/presentation/screens/help_topic_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/how_it_works_screen.dart';
import 'package:mobile/features/help/presentation/screens/published_faq_answer_screen.dart';
import 'package:mobile/features/help/presentation/screens/published_faq_screen.dart';
import 'package:mobile/features/help/presentation/screens/support_ticket_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/core/navigation/app_router.dart';

part 'help_route.g.dart';

/// The support-ticket transport (WIR-4). **A real one** — `POST /tickets` is anonymous and
/// its handler reads only the request body, verified by reading the handler rather than the
/// decorator (`WN-069`).
@Riverpod(keepAlive: true)
SupportTickets supportTickets(Ref ref) =>
    HttpSupportTickets(ref.watch(dioProvider));

/// Messaging a person at QLegal (WIR-19). Reachable because of BEN-1.
@Riverpod(keepAlive: true)
QChat qChat(Ref ref) => HttpQChat(ref.watch(dioProvider));

/// Who is available to message right now.
///
/// **Asked, never assumed.** FR-SUP-01's criterion is that the chat control is never drawn
/// as available when it is not, and an empty support roster is a real state — a Sunday
/// evening, a team offline. Failing to ask is treated the same as nobody being there: the
/// hotline still works and is on the same screen.
@Riverpod(keepAlive: true)
Future<List<DmPeer>> supportPeers(Ref ref) async {
  try {
    return await ref.read(qChatProvider).supportPeers();
  } on Object {
    return const <DmPeer>[];
  }
}

/// The Help tab, wired (SUP-1).
///
/// **Reads FND-4's providers rather than owning a second channel.** The hotline, the chat
/// opener and the dialler all come from `SupportScope`'s providers, so the number shown
/// here and the number the support sheet dials cannot diverge.
class HelpRoute extends ConsumerStatefulWidget {
  const HelpRoute({super.key, this.fromPath});

  /// FR-SUP-05's How-it-works refresher — ONB-2's screen, not a second copy of it.

  /// The screen the user came from, for FR-SUP-04's contextual entry.
  final String? fromPath;

  @override
  ConsumerState<HelpRoute> createState() => _HelpRouteState();
}

class _HelpRouteState extends ConsumerState<HelpRoute> {
  ({String title, String body})? _open;

  /// FR-SUP-05 — the website's questions: whether the list is open, and which answer.
  ///
  /// Two fields rather than one stack, because closing an answer returns to the list and
  /// closing the list returns to Help — the same two steps the website's modal has. Held in
  /// state like every other Help surface rather than pushed as routes: Help is a tab, and
  /// `_open` established that its sub-surfaces live inside it.
  bool _browsingFaqs = false;
  PublishedFaq? _publishedFaq;

  /// FR-SUP-05 — "How NotarioPH works", shown where it stands.
  ///
  /// **Not a jump to `/onboarding/how-it-works`** (reported from a device: "it just
  /// redirects me back on the home screen"). That path is an Annex A screen, and rule 2 of
  /// `RouteRules` sends a signed-in user who lands on one to Home — so the row navigated
  /// and the redirect bounced it straight back, which reads as the button doing nothing.
  /// Help already shows its topics, answers and tickets in place; the refresher is one more.
  bool _refresher = false;

  /// WIR-4 — the message-a-person path, alongside chat and the hotline.
  SupportTicketDraft? _ticket;
  SupportTicketReceipt? _receipt;
  bool _sending = false;
  bool _failed = false;
  bool _validate = false;

  /// WIR-19 — whether a conversation is being opened right now (`WN-297`).
  ///
  /// Not drawn: [ChatOpeningSheet] is what the user sees while this is true. Kept as a
  /// plain field for that reason — a `setState` here would rebuild the screen behind the
  /// sheet to no visible effect.
  ///
  /// **The invariant is one opener at a time, and it is held here.** The control's own
  /// guard ([QSingleTap]) covers the taps that reach the row, but the row is not the only
  /// way in — the escalation button on a topic and on a published answer call the same
  /// opener — and a rebuild replaces the control while this State survives. Opening is a
  /// `POST` that creates a thread and a screen that gets pushed, so a second one running
  /// beside the first is a duplicate of both: a stack of identical conversation screens
  /// for the user, and a conversation opened per tap for the team answering them.
  bool _openingChat = false;

  /// WIR-19 — the open conversation, and what is in it.
  DmConversation? _conversation;
  List<DirectMessage> _thread = const <DirectMessage>[];
  bool _chatSending = false;
  bool _chatFailed = false;

  /// Arriving from another screen asks for Help itself (MQA-9 F1). Help is a tab and
  /// keeps its state, so Settings' "Contact us" landed on whatever answer was left open
  /// there. Only a change of origin resets it: a rebuild with the same one leaves an
  /// answer the user is reading where it is.
  @override
  void didUpdateWidget(HelpRoute oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.fromPath != null && widget.fromPath != oldWidget.fromPath) {
      _open = null;
      _browsingFaqs = false;
      _publishedFaq = null;
      _refresher = false;
    }
  }

  /// Whether something is drawn in place of Help itself.
  bool get _hasInnerSurface =>
      _ticket != null ||
      _conversation != null ||
      _refresher ||
      _publishedFaq != null ||
      _browsingFaqs ||
      _open != null;

  /// One step back, in the order [_surface] draws: what each surface's own Back does.
  void _stepBack() => setState(() {
    if (_ticket != null) {
      _ticket = null;
      _receipt = null;
      _failed = false;
      _validate = false;
    } else if (_conversation != null) {
      _conversation = null;
      _thread = const <DirectMessage>[];
      _chatFailed = false;
    } else if (_refresher) {
      _refresher = false;
    } else if (_publishedFaq != null) {
      _publishedFaq = null;
    } else if (_browsingFaqs) {
      _browsingFaqs = false;
    } else {
      _open = null;
    }
  });

  /// **The system Back steps out of what Help drew in place** (MQA-8, 10/29). Answers,
  /// lists, the ticket form and the chat are state, not routes, so Android's Back had
  /// nothing to pop and closed the app from inside an answer. Only Help itself lets the
  /// pop through.
  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !_hasInnerSurface,
    onPopInvokedWithResult: (bool didPop, Object? _) {
      if (!didPop && _hasInnerSurface) _stepBack();
    },
    child: _surface(context),
  );

  Widget _surface(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final bool isOffline = ref.watch(connectivityMonitorProvider).isOffline;
    final SupportContact contact = ref.watch(supportContactProvider);

    void dial() {
      // A hotline that is not configured has no URI to dial. Calling the dialler with a
      // null target would open the phone app on nothing, which reads as the app failing.
      final Uri? target = contact.dialUri;
      if (target != null) ref.read(supportDiallerProvider)(target);
    }

    Future<void> chat() async {
      // **One at a time** (`WN-297`). Spamming the chat control opened a conversation and
      // pushed a screen per tap, because nothing here said a previous tap was still
      // working. Refused rather than queued: the second tap means "this one did not
      // work", and answering it with a second conversation is the worst reading of it.
      if (_openingChat) return;
      _openingChat = true;
      try {
        // WIR-19 — the platform's own DM system, so INT-09's vendor selection is not
        // needed. **The wait is a surface, not a line above the menu** (`WN-297`): the
        // opening sheet says what is happening, owns the endings that are not a
        // conversation, and keeps the hotline and a retry in front of the user. It also
        // means the Help screen underneath cannot be tapped again while this runs. The
        // same function serves the support sheet's "Chat with us" (MQA-8 F3).
        await openSupportChat(
          context,
          chat: ref.read(qChatProvider),
          supportContext: ref.read(supportContextControllerProvider),
          onCall: contact.isConfigured ? dial : null,
        );
      } finally {
        // Released however it ended, including on the way out: a control left disabled by
        // a failed attempt is a channel the user has lost.
        _openingChat = false;
      }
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
            // **Attached to the account when there is one** (`WN-268`). The anonymous
            // route writes a ticket with no author, which leaves it out of the sender's
            // own list and leaves a reply no conversation to arrive in. A signed-out
            // caller — the ticket form is reachable before sign-in — still gets the
            // anonymous route, which is what it is for.
            final SupportTicketReceipt receipt = await ref
                .read(supportTicketsProvider)
                .submit(
                  ticket,
                  asSignedInUser: ref.read(hasValidSessionProvider),
                );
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

    final DmConversation? conversation = _conversation;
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

    // WIR-19 — drawn only when somebody is there. Absent while the roster loads: a card
    // that appears a second late is better than one that opens onto nobody.
    final bool isChatAvailable =
        ref.watch(supportPeersProvider).value?.isNotEmpty ?? false;

    if (_refresher) {
      return HowItWorksScreen(
        isRefresher: true,
        onBack: () => setState(() => _refresher = false),
      );
    }

    // The published answer sits above its list, which sits above Help: back steps down one
    // at a time rather than dropping the reader out of the FAQ entirely.
    final PublishedFaq? published = _publishedFaq;
    if (published != null) {
      return PublishedFaqAnswerScreen(
        entry: published,
        isOffline: isOffline,
        onChat: isChatAvailable ? chat : null,
        onCall: contact.isConfigured ? dial : null,
        relatedQuestion: (String id) => _publishedFaqById(id)?.question,
        onOpenRelated: (String id) {
          final PublishedFaq? related = _publishedFaqById(id);
          if (related != null) setState(() => _publishedFaq = related);
        },
        onBack: () => setState(() => _publishedFaq = null),
      );
    }

    if (_browsingFaqs) {
      return PublishedFaqScreen(
        categories: publishedFaqCategories,
        entries: publishedFaqs,
        onOpen: (PublishedFaq entry) => setState(() => _publishedFaq = entry),
        onBack: () => setState(() => _browsingFaqs = false),
      );
    }

    final ({String title, String body})? open = _open;
    if (open != null) {
      return HelpTopicScreen(
        title: open.title,
        body: open.body,
        isOffline: isOffline,
        onChat: isChatAvailable ? chat : null,
        onCall: contact.isConfigured ? dial : null,
        onBack: () => setState(() => _open = null),
      );
    }

    return HelpScreen(
      onOpenProfile: () => context.push(AppRoutes.settings),
      initials: QScreenHeader.initialsFrom(
        ref.watch(currentProfileProvider).value?.name,
      ),
      lawyerQuestions: ref.watch(currentProfileProvider).value?.isEnp == true
          ? lawyerCommonQuestions(publishedFaqs)
          : const <PublishedFaq>[],
      onOpenPublishedFaq: (PublishedFaq entry) =>
          setState(() => _publishedFaq = entry),
      contact: contact,
      isOffline: isOffline,
      isChatAvailable: isChatAvailable,
      onChat: chat,
      onCall: dial,
      onRefresher: () => setState(() => _refresher = true),
      contextualEntry: widget.fromPath == null
          ? null
          : HelpCatalogue.forPath(l10n, widget.fromPath!),
      onOpenTopic: (HelpEntry entry) =>
          setState(() => _open = (title: entry.title, body: entry.body)),
      onOpenFaq: (FaqItem item) =>
          setState(() => _open = (title: item.question, body: item.answer)),
      onBrowseQuestions: () => setState(() => _browsingFaqs = true),
      onLeaveMessage: () {
        // **Their own name and address, not a second chance to mistype them** (`WN-268`).
        // The queue identifies a sender by these two fields, and the form asked a
        // signed-in user to write out what the app already holds — so a typo was the only
        // identity the ticket carried. Prefilled rather than hidden: they stay editable,
        // because someone may want a reply somewhere other than their account address.
        //
        // Empty for a signed-out caller, who types them as before.
        final UserProfile? profile = ref.read(currentProfileProvider).value;
        setState(
          () => _ticket = SupportTicketDraft(
            name: profile?.name ?? '',
            email: profile?.email ?? '',
            // The only *context* attached automatically, and it names a **screen** rather
            // than a document or a person: a support form that quietly attaches context is
            // a form that leaks it.
            helpTopic: widget.fromPath == null
                ? null
                : RouteRegistry.byPath(widget.fromPath!)?.helpTopic,
          ),
        );
      },
    );
  }

  /// The published answer with this id, or null where the FAQ no longer has one.
  ///
  /// Null rather than a throw: a reference is only as current as the copy it was generated
  /// from, and a question removed from the website should quietly stop being offered rather
  /// than take the screen down.
  PublishedFaq? _publishedFaqById(String id) {
    for (final PublishedFaq entry in publishedFaqs) {
      if (entry.id == id) return entry;
    }
    return null;
  }

  /// Shows a conversation, and marks it read.
  ///
  /// Read is recorded on **opening**, not on sending: a user who reads a reply and does
  /// not answer has still read it, and leaving it unread would keep telling them about a
  /// message they have seen.
  /// Answers whether the message went; the composer keeps it when it did not.
  Future<bool> _send(String conversationId, String body) async {
    setState(() {
      _chatSending = true;
      _chatFailed = false;
    });
    try {
      final DirectMessage sent = await ref
          .read(qChatProvider)
          .send(conversationId, body);
      if (!mounted) return true;
      setState(() {
        _chatSending = false;
        _thread = <DirectMessage>[..._thread, sent];
      });
      return true;
    } on Object {
      // The text is still in the field, which is what the copy promises. Retry is the
      // user's tap: a support message sent twice is two conversations to answer.
      // (Until QC-5 the screen cleared the field on tap, before this answer existed,
      // so the promise did not hold; it now clears only when this answers true.)
      if (!mounted) return false;
      setState(() {
        _chatSending = false;
        _chatFailed = true;
      });
      return false;
    }
  }
}
