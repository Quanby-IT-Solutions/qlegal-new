import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/messages/data/new_message_peers.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/messages/presentation/screens/new_message_screen.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/help/presentation/screens/messages_screen.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/help/presentation/screens/support_chat_screen.dart';
import 'package:mobile/features/session/presentation/open_appointment_signing.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

/// The Messages surface, wired (`WN-260`).
///
/// **One screen with two states, the way web's page has two.** With no conversation named
/// it lists them; with one named — which is how a notification arrives — it opens that
/// thread directly. The thread is `SupportChatScreen`, the same widget Help uses, so a
/// message looks the same wherever it is read.
///
/// A conversation named in the query is opened **without being looked up in the list**: a
/// notification may arrive for a conversation the list has not been fetched for yet, and
/// making the user wait for a list they did not ask for to read a message they did is the
/// delay this route exists to remove.
class MessagesRoute extends ConsumerStatefulWidget {
  const MessagesRoute({super.key, required this.onBack, this.conversationId});

  final VoidCallback onBack;

  /// The conversation to open on arrival, from `?conversation=`.
  final String? conversationId;

  @override
  ConsumerState<MessagesRoute> createState() => _MessagesRouteState();
}

class _MessagesRouteState extends ConsumerState<MessagesRoute> {
  /// The open thread, or null while the list is showing.
  DmConversation? _open;
  List<DirectMessage> _thread = const <DirectMessage>[];
  bool _sending = false;
  bool _failed = false;

  /// The list, once asked for. Null until then — distinct from an empty list, which is a
  /// real answer and renders the empty state.
  List<DmConversation>? _conversations;

  /// What went wrong, and what trying again would mean (`WN-261`).
  ///
  /// **Both, because the screen has two ways in.** Arriving with a conversation named
  /// never loads the list, so a failure there cannot be recovered by loading one — retry
  /// has to mean *open that thread again*. Holding only the failure would give the user a
  /// button that retried the wrong thing.
  QFailure? _failure;
  Future<void> Function()? _retry;

  /// The New message picker is showing (QC-1).
  bool _picking = false;

  /// The picker's support contacts. Null while they load.
  List<DmPeer>? _supportPeers;
  bool _supportFailed = false;

  /// A conversation with a picked person is being opened.
  bool _opening = false;

  @override
  void initState() {
    super.initState();
    final String id = widget.conversationId?.trim() ?? '';
    if (id.isNotEmpty) {
      unawaited(_openThread(DmConversation(id: id)));
      // **In parallel, and only for the name** (`WN-266`). A deep link carries an id and
      // nothing else, so the thread would open headed "Message us" with no indication of
      // who is at the other end. The list is what knows the participants; it is fetched
      // alongside rather than before, because waiting on a list the user did not ask for
      // to read a message they did is the delay this route exists to remove.
      unawaited(_loadList(quiet: true));
    } else {
      unawaited(_loadList());
    }
  }

  /// A second notification followed while this screen is open changes the query without
  /// rebuilding the state, so the switch is handled here as well as on mount.
  @override
  void didUpdateWidget(MessagesRoute oldWidget) {
    super.didUpdateWidget(oldWidget);
    final String id = widget.conversationId?.trim() ?? '';
    if (id.isEmpty || id == oldWidget.conversationId?.trim()) return;
    if (_open?.id == id) return;
    unawaited(_openThread(DmConversation(id: id)));
  }

  /// Fetches the conversation list.
  ///
  /// [quiet] is for the parallel fetch behind an already-open thread: its only job is to
  /// name the peer, and a failure there must not replace a thread the user is reading
  /// with an error about a list they never asked for.
  Future<void> _loadList({bool quiet = false}) async {
    try {
      final List<DmConversation> rows = await ref
          .read(qChatProvider)
          .conversations();
      if (!mounted) return;
      setState(() {
        _conversations = rows;
        if (!quiet) _failure = null;
        // Fill in the participants behind the open thread, if this is the one.
        final DmConversation? open = _open;
        if (open != null && open.participantNames.isEmpty) {
          for (final DmConversation row in rows) {
            if (row.id == open.id) {
              _open = row;
              break;
            }
          }
        }
      });
    } on Object catch (error) {
      if (!mounted || quiet) return;
      setState(() {
        _failure = FailureMapper.map(error);
        _retry = _loadList;
      });
    }
  }

  Future<void> _openThread(DmConversation conversation) async {
    // **Guarded, because this is the path with nothing behind it** (`WN-261`). Arriving
    // from a notification opens the thread and never loads the list, so an unread throw
    // here left `_open` and `_conversations` both null — and `build` answers that with the
    // loading view. A stale conversation id, a dropped connection or a refusal produced a
    // screen that said "Just a moment" for as long as the user was willing to wait.
    final List<DirectMessage> thread;
    try {
      thread = await ref.read(qChatProvider).messages(conversation.id);
    } on Object catch (error) {
      if (!mounted) return;
      final QFailure failure = FailureMapper.map(error);
      // **A conversation the server says is gone takes its notification with it**
      // (`WN-263`). The card was stored when the message arrived and nothing else would
      // ever clear it: the inbox is a record of events, and a deleted conversation raises
      // no event. Left alone it is a row that 404s on every tap and every retry, for
      // good. Derived cards need no help — they come from `unread()`, which simply stops
      // listing it.
      if (failure.kind == FailureKind.notFound) {
        unawaited(
          ref
              .read(notificationCentreProvider.notifier)
              .forgetConversation(conversation.id),
        );
      }
      setState(() {
        _failure = failure;
        // Retrying means opening *this* thread again. Loading the list instead would
        // answer a failed message with a different screen.
        _retry = () => _openThread(conversation);
      });
      return;
    }
    if (!mounted) return;
    setState(() {
      _open = conversation;
      _thread = thread;
      _failure = null;
      // A send that failed in a thread the user has now left is not this thread's state.
      _failed = false;
    });
    // NTF-11: the thread is on screen, so a banner for it on the lock screen is stale.
    // Every way into a conversation ends here (the list, a centre card, a banner tap), so
    // this is the one place it is cleared. Same id the banner was shown under, since the
    // plugin keys on its hash.
    unawaited(
      ref
          .read(notificationPresenterProvider)
          .dismiss(supportConversationNotificationId(conversation.id)),
    );
    try {
      await ref.read(qChatProvider).markRead(conversation.id);
      // NTF-23: the conversation's card in the centre is its unread state, and it just
      // changed.
      ref.invalidate(notificationCentreProvider);
    } on Object {
      // A read receipt that did not land is not worth interrupting a conversation for.
    }
  }

  Future<void> _send(String conversationId, String body) async {
    setState(() {
      _sending = true;
      _failed = false;
    });
    try {
      final DirectMessage sent = await ref
          .read(qChatProvider)
          .send(conversationId, body);
      if (!mounted) return;
      setState(() => _thread = <DirectMessage>[..._thread, sent]);
    } on Object {
      if (mounted) setState(() => _failed = true);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  void _startPicking() {
    setState(() => _picking = true);
    unawaited(_loadSupportPeers());
  }

  Future<void> _loadSupportPeers() async {
    setState(() {
      _supportPeers = null;
      _supportFailed = false;
    });
    try {
      final List<DmPeer> peers = await ref.read(qChatProvider).supportPeers();
      if (!mounted) return;
      setState(() => _supportPeers = peers);
    } on Object {
      if (mounted) setState(() => _supportFailed = true);
    }
  }

  /// Opens the conversation with [peer] (QC-1).
  ///
  /// **An existing conversation is reopened, never duplicated.** The server's `open` gets
  /// or creates, so asking it would be safe too; not asking is one request fewer and is the
  /// same rule `PlatformSupportChat.start` follows (`WN-269`). The peer's name is carried
  /// in, so the thread is headed with who it is with before the list catches up.
  Future<void> _startWith(DmPeer peer) async {
    final String existing = peer.existingConversationId?.trim() ?? '';
    DmConversation conversation = DmConversation(
      id: existing,
      participantIds: <String>[peer.id],
      participantNames: <String>[peer.name],
    );
    if (existing.isEmpty) {
      setState(() => _opening = true);
      try {
        final DmConversation opened = await ref
            .read(qChatProvider)
            .open(peer.id);
        conversation = opened.participantNames.isEmpty
            ? DmConversation(
                id: opened.id,
                participantIds: <String>[peer.id],
                participantNames: <String>[peer.name],
              )
            : opened;
      } on Object catch (error) {
        if (!mounted) return;
        setState(() {
          _opening = false;
          _failure = FailureMapper.map(error);
          _retry = () => _startWith(peer);
        });
        return;
      }
    }
    if (!mounted) return;
    setState(() {
      _opening = false;
      _picking = false;
    });
    await _openThread(conversation);
  }

  /// The name the server put on the first message that is not the reader's own.
  ///
  /// A fallback for the moment a deep link has opened a thread and the list has not
  /// arrived: the messages already name their sender, so the header need not wait.
  String? _senderOfFirstIncoming() {
    final String selfId = ref.read(currentProfileProvider).value?.id ?? '';
    for (final DirectMessage message in _thread) {
      if (message.senderId == selfId) continue;
      final String name = message.senderName.trim();
      if (name.isNotEmpty) return name;
    }
    return null;
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    // **A `Scaffold`, so this route has somewhere to put a message** (`WN-274`). The
    // screens below are bare `Material`s and the page wrapper is a `ColoredBox`, so
    // nothing here was ever registered with the `ScaffoldMessenger` — and
    // `showSnackBar` asserts on that rather than doing nothing.
    //
    // **The `Builder` is the other half** (`WN-275`). `Scaffold.maybeOf` searches
    // *upwards*, and this `State`'s own context sits above the `Scaffold` it just built —
    // so the guard still found nothing and every sentence went to the log instead of the
    // screen. The body needs a context from beneath it.
    body: Builder(builder: _body),
  );

  Widget _body(BuildContext context) {
    final DmConversation? open = _open;
    if (open != null) {
      return SupportChatScreen(
        // Who this is, in order of how much the app can trust it: the conversation's own
        // participants, then the name the server put on an incoming message, then nothing
        // — which keeps the generic heading rather than inventing an attribution.
        peerName:
            open.peerNameFor(ref.watch(currentProfileProvider).value?.id) ??
            _senderOfFirstIncoming(),
        messages: _thread,
        // WIR-11's profile, the only place the app knows its own user id. Empty while it
        // loads: everything then reads as incoming, which is the safer way to be wrong.
        selfId: ref.watch(currentProfileProvider).value?.id ?? '',
        isSending: _sending,
        hasFailed: _failed,
        // **A signing link goes through the app, not the browser** (`WN-272`). The URL
        // names an appointment — `…/ien/{appointmentId}/…` — and the app already has it,
        // so following one runs the same entry the documents list runs: the
        // acknowledgement is checked, a missing document is named, and the signer link is
        // resolved *now* rather than reused from a message that may be days old.
        //
        // Anything else is an ordinary outbound link and is handed to the platform.
        onOpenLink: (Uri link) async {
          final AppointmentLink? target = appointmentLinkFrom(link);
          if (target == null) {
            return launchUrl(link, mode: LaunchMode.externalApplication);
          }
          if (!mounted) return false;
          switch (target.kind) {
            case AppointmentLinkKind.signing:
              await openAppointmentSigning(context, ref, target.appointmentId);
            case AppointmentLinkKind.lobby:
              // The session lobby is a screen this app owns outright — no provider page
              // at the end of it, so the link never needs a browser.
              context.push(AppRoutes.sessionLobbyFor(target.appointmentId));
          }
          // Handled in-app: there is no launcher outcome to report, and the entry has
          // already said whatever there was to say.
          return true;
        },
        onSend: (String body) => _send(open.id, body),
        onBack: () {
          // Back from a thread goes to the list, unless the thread *was* the destination —
          // arriving from a notification and landing on a list the user never asked for
          // would be a back button that goes forward.
          if (widget.conversationId != null) {
            widget.onBack();
            return;
          }
          setState(() {
            _open = null;
            _thread = const <DirectMessage>[];
            _failed = false;
          });
          // A conversation started from the picker is not in the list yet.
          unawaited(_loadList(quiet: true));
        },
      );
    }

    if (_failure case final QFailure failure?) {
      return QErrorView(
        failure: failure,
        onRetry: () => unawaited((_retry ?? _loadList)()),
        // SF-26 — a recovery that is not a retry, so an offline load has somewhere to go.
        alternativeLabel: context.l10n.commonBack,
        onAlternative: widget.onBack,
      );
    }

    if (_picking) {
      return NewMessageScreen(
        supportPeers: _supportPeers,
        supportFailed: _supportFailed,
        notaries: workedWithPeers(
          ref.watch(documentListControllerProvider).value?.documents ??
              const <DocumentSummary>[],
          selfId: ref.watch(currentProfileProvider).value?.id,
          conversations: _conversations ?? const <DmConversation>[],
        ),
        isOpening: _opening,
        onPick: (DmPeer peer) => unawaited(_startWith(peer)),
        onRetrySupport: () => unawaited(_loadSupportPeers()),
        onBack: () => setState(() => _picking = false),
      );
    }

    final List<DmConversation>? rows = _conversations;
    if (rows == null) return QLoadingView.standard(context);

    return MessagesScreen(
      conversations: rows,
      selfId: ref.watch(currentProfileProvider).value?.id,
      onOpen: (DmConversation c) => unawaited(_openThread(c)),
      onBack: widget.onBack,
      onRefresh: _loadList,
      onNewMessage: _startPicking,
    );
  }
}
