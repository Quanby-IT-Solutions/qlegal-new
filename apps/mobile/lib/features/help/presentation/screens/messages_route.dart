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
import 'package:mobile/features/messages/data/dm_events.dart';
import 'package:mobile/features/messages/data/new_message_peers.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/messages/presentation/screens/new_message_screen.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/help/presentation/screens/messages_screen.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/help/presentation/screens/support_chat_screen.dart';
import 'package:mobile/features/session/presentation/open_appointment_signing.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

/// QChat's live events (QC-2): the app's one realtime connection, which `MessageAlerts`
/// already holds for banners.
final Provider<DmEvents> dmEventsProvider = Provider<DmEvents>(
  (Ref ref) => ref.watch(messageAlertsProvider),
);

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

  /// The open thread's live messages (QC-2). Cancelled when the thread closes, which is
  /// also what takes the socket out of the conversation's room.
  StreamSubscription<DirectMessage>? _live;

  /// The conversation [_live] is for. Set **before** the thread is fetched, so a message
  /// arriving while the fetch is in flight is held in [_arrivedEarly] and merged, rather
  /// than lost between the fetch and the subscription.
  String? _liveFor;
  List<DirectMessage> _arrivedEarly = <DirectMessage>[];

  /// Conversation updates, so the list re-reads its rows while it is on screen (QC-2).
  StreamSubscription<String>? _updates;

  @override
  void initState() {
    super.initState();
    _updates = ref
        .read(dmEventsProvider)
        .conversationUpdates
        .listen((String _) => unawaited(_loadList(quiet: true, inPlace: true)));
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

  @override
  void dispose() {
    unawaited(_live?.cancel());
    unawaited(_updates?.cancel());
    super.dispose();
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
  ///
  /// [inPlace] keeps the rows where they are (QC-2). A conversation update arrives
  /// without the user asking, and a list that re-sorts itself then moves the row under
  /// their finger; a row new to the list goes on top, where a new conversation belongs.
  Future<void> _loadList({bool quiet = false, bool inPlace = false}) async {
    try {
      final List<DmConversation> rows = await ref
          .read(qChatProvider)
          .conversations();
      if (!mounted) return;
      setState(() {
        _conversations = inPlace ? _keepingOrder(rows) : rows;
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

  List<DmConversation> _keepingOrder(List<DmConversation> fresh) {
    final List<DmConversation>? shown = _conversations;
    if (shown == null) return fresh;
    final Map<String, DmConversation> byId = <String, DmConversation>{
      for (final DmConversation c in fresh) c.id: c,
    };
    final Set<String> shownIds = <String>{
      for (final DmConversation c in shown) c.id,
    };
    return <DmConversation>[
      for (final DmConversation c in fresh)
        if (!shownIds.contains(c.id)) c,
      for (final DmConversation c in shown)
        if (byId[c.id] case final DmConversation row) row,
    ];
  }

  /// Hears [conversationId]'s messages from now until the thread closes (QC-2).
  void _listen(String conversationId) {
    if (_liveFor == conversationId) return;
    _stopListening();
    _liveFor = conversationId;
    _live = ref
        .read(dmEventsProvider)
        .messagesIn(conversationId)
        .listen(_onLive);
  }

  void _stopListening() {
    unawaited(_live?.cancel());
    _live = null;
    _liveFor = null;
    _arrivedEarly = <DirectMessage>[];
  }

  void _onLive(DirectMessage message) {
    if (!mounted) return;
    // Still fetching this thread: hold it, and merge it when the fetch lands.
    if (_open?.id != _liveFor) {
      _arrivedEarly = withMessage(_arrivedEarly, message);
      return;
    }
    setState(() => _thread = withMessage(_thread, message));
    final String selfId = ref.read(currentProfileProvider).value?.id ?? '';
    if (message.senderId == selfId) return;
    // Read as it lands: the reader is looking at it. Without this the conversation stays
    // unread on the server, and the list shows a badge for a message already read.
    unawaited(_markRead(_liveFor!));
  }

  Future<void> _markRead(String conversationId) async {
    try {
      await ref.read(qChatProvider).markRead(conversationId);
      // NTF-23: the conversation's card in the centre is its unread state, and it just
      // changed.
      ref.invalidate(notificationCentreProvider);
    } on Object {
      // A read receipt that did not land is not worth interrupting a conversation for.
    }
  }

  Future<void> _openThread(DmConversation conversation) async {
    _listen(conversation.id);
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
      _stopListening();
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
      _thread = _arrivedEarly.fold(thread, withMessage);
      _arrivedEarly = <DirectMessage>[];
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
    await _markRead(conversation.id);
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
      // Once: the socket may already have delivered it to the room.
      setState(() => _thread = withMessage(_thread, sent));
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
          _stopListening();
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

/// [thread] with [message] in it exactly once, in time order (QC-2).
///
/// **One message, however many ways it arrives.** The socket delivers to the room, the
/// sender's own `send` returns it, and a refetch lists it; an id seen before is the same
/// message, never a second bubble. A later arrival goes after every message at or before
/// its time, so equal times keep the order they came in.
List<DirectMessage> withMessage(
  List<DirectMessage> thread,
  DirectMessage message,
) {
  if (thread.any((DirectMessage m) => m.id == message.id)) return thread;
  int at = thread.length;
  while (at > 0 && thread[at - 1].sentAt.isAfter(message.sentAt)) {
    at--;
  }
  return <DirectMessage>[...thread]..insert(at, message);
}
