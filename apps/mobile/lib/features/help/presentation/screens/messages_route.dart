import 'dart:async';
import 'dart:io';
import 'dart:typed_data';

import 'package:mobile/features/onboarding/presentation/email_confirmation.dart';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_pdf_viewer_screen.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/documents/presentation/document_providers.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/messages/data/dm_events.dart';
import 'package:mobile/features/messages/data/dm_outbox.dart';
import 'package:mobile/features/messages/data/message_filter.dart';
import 'package:mobile/features/messages/data/new_message_peers.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/messages/presentation/screens/new_message_screen.dart'
    show NewMessageSheet;
import 'package:mobile/features/messages/presentation/widgets/peer_profile_sheet.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/help/presentation/screens/messages_screen.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/help/presentation/screens/support_chat_screen.dart';
import 'package:mobile/features/session/presentation/open_appointment_signing.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/core/navigation/page_transitions.dart';

/// The content filter's terms, fetched once and kept (QC-5).
///
/// A failed fetch is an error here, read as no terms by the screen, so it never holds a
/// message back; it is asked again the next time a thread opens.
final FutureProvider<List<DmFilterTerm>> dmFilterTermsProvider =
    FutureProvider<List<DmFilterTerm>>(
      (Ref ref) => ref.watch(qChatProvider).filterTerms(),
    );

/// QChat's live events (QC-2): the app's one realtime connection, which `MessageAlerts`
/// already holds for banners.
final Provider<DmEvents> dmEventsProvider = Provider<DmEvents>(
  (Ref ref) => ref.watch(messageAlertsProvider),
);

/// Messages the user wrote that the server does not have yet (QC-10). App-wide, so a
/// message held while offline still goes when its thread is closed.
final Provider<DmOutbox> dmOutboxProvider = Provider<DmOutbox>((Ref ref) {
  final DmOutbox outbox = DmOutbox(
    send: (String conversationId, String body) =>
        ref.read(qChatProvider).send(conversationId, body),
    connectivity: ref.watch(connectivityMonitorProvider),
    recent: (String conversationId) async =>
        (await ref.read(qChatProvider).messages(conversationId)).items,
    selfId: () => ref.read(currentProfileProvider).value?.id ?? '',
  );
  ref.onDispose(outbox.dispose);
  return outbox;
});

/// How many conversations have messages the user has not read (QC-9, PAL-120).
///
/// **Conversations, not messages** (MQA-13, decided 11/9 by Miguel). Home's Messages card
/// said "6 unread" while the Notifications badge, one entry per conversation, said 2:
/// two numbers for one inbox. The user opens conversations, so that is what both count.
/// Read from the server's own per-conversation `unreadCount`, never counted here. Asked again whenever a conversation
/// changes or a read is reported on the live connection, and by a thread that has just
/// marked itself read.
final FutureProvider<int> unreadConversationsProvider = FutureProvider<int>((
  Ref ref,
) async {
  // PAL-111: an unconfirmed address is refused every message route with a 403, so the
  // count is zero without asking. Watched, so confirming the address re-runs this.
  if (ref.watch(isEmailUnconfirmedProvider)) return 0;
  final DmEvents events = ref.watch(dmEventsProvider);
  final List<StreamSubscription<Object>> subs = <StreamSubscription<Object>>[
    events.conversationUpdates.listen((String _) => ref.invalidateSelf()),
    events.reads.listen((DmRead _) => ref.invalidateSelf()),
  ];
  ref.onDispose(() {
    for (final StreamSubscription<Object> sub in subs) {
      unawaited(sub.cancel());
    }
  });
  final List<DmConversation> rows = await ref
      .watch(qChatProvider)
      .conversations();
  return rows.where((DmConversation c) => c.unreadCount > 0).length;
});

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
/// Vencent: true while a QChat conversation is open inside the Messages tab, so the
/// app shell hides its bottom nav bar and only the composer sits at the bottom.
final NotifierProvider<QChatThreadOpen, bool> qchatThreadOpenProvider =
    NotifierProvider<QChatThreadOpen, bool>(QChatThreadOpen.new);

class QChatThreadOpen extends Notifier<bool> {
  @override
  bool build() => false;

  void set(bool open) {
    if (state != open) state = open;
  }
}

class MessagesRoute extends ConsumerStatefulWidget {
  const MessagesRoute({
    super.key,
    required this.onBack,
    this.conversationId,
    this.showListBack = true,
  });

  /// Whether the conversation list draws its Back control (VD-26 hides it on the tab).
  final bool showListBack;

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

  /// The outbox this screen draws held messages from, and its sent messages (QC-10).
  late final DmOutbox _outbox = ref.read(dmOutboxProvider);
  StreamSubscription<(String, DirectMessage)>? _outboxSent;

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

  /// The picker's support contacts. Null while they load.
  List<DmPeer>? _supportPeers;
  bool _supportFailed = false;

  /// VD-45: the support contacts behind the list's contacts strip. Null until loaded;
  /// a failed load leaves the desks drawn but not tappable unless a thread exists.
  List<DmPeer>? _stripSupport;

  /// A conversation with a picked person is being opened (inside the new-message sheet).
  bool _opening = false;

  /// The open thread's live messages (QC-2). Cancelled when the thread closes, which is
  /// also what takes the socket out of the conversation's room.
  StreamSubscription<DirectMessage>? _live;

  /// The conversation [_live] is for. Set **before** the thread is fetched, so a message
  /// arriving while the fetch is in flight is held in [_arrivedEarly] and merged, rather
  /// than lost between the fetch and the subscription.
  String? _liveFor;
  List<DirectMessage> _arrivedEarly = <DirectMessage>[];

  /// The other person's latest read of [_liveFor] heard while its fetch was in flight
  /// (QC-6), applied when the fetch lands, as [_arrivedEarly] is.
  DmRead? _readEarly;

  /// Reads, so the open thread can say which of the user's messages were seen (QC-6).
  StreamSubscription<DmRead>? _reads;

  /// Paging back through the open thread (QC-4).
  bool _hasOlder = false;
  String? _olderCursor;
  bool _loadingOlder = false;
  bool _olderFailed = false;

  /// An attachment is uploading, and what there is to say about the last one (QC-3).
  bool _uploading = false;
  String? _notice;

  /// Conversation updates, so the list re-reads its rows while it is on screen (QC-2).
  StreamSubscription<String>? _updates;

  @override
  void initState() {
    super.initState();
    _updates = ref
        .read(dmEventsProvider)
        .conversationUpdates
        .listen((String _) => unawaited(_loadList(quiet: true, inPlace: true)));
    _reads = ref.read(dmEventsProvider).reads.listen(_onRead);
    _outbox.addListener(_onOutboxChanged);
    unawaited(_loadStripSupport());
    _outboxSent = _outbox.sent.listen(((String, DirectMessage) e) {
      if (!mounted || e.$1 != _open?.id) return;
      setState(() => _thread = withMessage(_thread, e.$2));
    });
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

  /// Publishes whether a conversation is open, after the frame so the shell is not
  /// rebuilt during this build.
  void _publishThreadOpen(bool open) {
    WidgetsBinding.instance.addPostFrameCallback((Duration _) {
      if (!mounted && open) return;
      try {
        ref.read(qchatThreadOpenProvider.notifier).set(mounted && open);
      } on Object {
        // The provider scope is gone with the screen.
      }
    });
  }

  /// The provider scope, kept from [didChangeDependencies]: `context` must not be
  /// looked up in dispose.
  ProviderContainer? _scope;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _scope = ProviderScope.containerOf(context, listen: false);
  }

  @override
  void dispose() {
    // Leaving Messages with a conversation open brings the shell nav back.
    final ProviderContainer? container = _scope;
    scheduleMicrotask(() {
      try {
        container?.read(qchatThreadOpenProvider.notifier).set(false);
      } on Object {
        // The scope is gone too.
      }
    });
    unawaited(_live?.cancel());
    unawaited(_updates?.cancel());
    unawaited(_reads?.cancel());
    unawaited(_outboxSent?.cancel());
    _outbox.removeListener(_onOutboxChanged);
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
    _readEarly = null;
  }

  void _onOutboxChanged() {
    if (mounted) setState(() {});
  }

  /// [message] is on the server: a held copy of it is not a second message (QC-10).
  void _reconcile(String conversationId, DirectMessage message) =>
      _outbox.reconcile(
        message,
        conversationId: conversationId,
        selfId: ref.read(currentProfileProvider).value?.id ?? '',
      );

  void _onRead(DmRead read) {
    if (!mounted || read.conversationId != _liveFor) return;
    final String selfId = ref.read(currentProfileProvider).value?.id ?? '';
    if (read.readerUserId == selfId) return;
    // Still fetching this thread: keep the latest, and apply it when the fetch lands.
    if (_open?.id != _liveFor) {
      if (_readEarly == null || read.readAt.isAfter(_readEarly!.readAt)) {
        _readEarly = read;
      }
      return;
    }
    final List<DirectMessage> next = withPeerRead(
      _thread,
      read,
      selfId: selfId,
    );
    if (!identical(next, _thread)) setState(() => _thread = next);
  }

  void _onLive(DirectMessage message) {
    if (!mounted) return;
    // Still fetching this thread: hold it, and merge it when the fetch lands.
    if (_open?.id != _liveFor) {
      _arrivedEarly = withMessage(_arrivedEarly, message);
      return;
    }
    setState(() => _thread = withMessage(_thread, message));
    _reconcile(_liveFor!, message);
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
      // changed. So did Home's count (QC-9).
      ref
        ..invalidate(notificationCentreProvider)
        ..invalidate(unreadConversationsProvider);
    } on Object {
      // A read receipt that did not land is not worth interrupting a conversation for.
    }
  }

  /// ENP moved-not-removed: header ⋯ → Mark all read (All + Archived lists).
  Future<void> _markAllRead() async {
    final List<DmConversation> unread =
        (_conversations ?? const <DmConversation>[])
            .where((DmConversation c) => c.hasUnread)
            .toList();
    if (unread.isEmpty) return;
    final QChat chat = ref.read(qChatProvider);
    for (final DmConversation c in unread) {
      try {
        await chat.markRead(c.id);
      } on Object {
        // Keep going; a single failed receipt must not block the rest.
      }
    }
    if (!mounted) return;
    ref
      ..invalidate(notificationCentreProvider)
      ..invalidate(unreadConversationsProvider);
    await _loadList(quiet: true, inPlace: true);
  }

  Future<void> _openThread(DmConversation conversation) async {
    _listen(conversation.id);
    // **Guarded, because this is the path with nothing behind it** (`WN-261`). Arriving
    // from a notification opens the thread and never loads the list, so an unread throw
    // here left `_open` and `_conversations` both null — and `build` answers that with the
    // loading view. A stale conversation id, a dropped connection or a refusal produced a
    // screen that said "Just a moment" for as long as the user was willing to wait.
    final DmMessagePage page;
    try {
      page = await ref.read(qChatProvider).messages(conversation.id);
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
      _thread = _arrivedEarly.fold(page.items, withMessage);
      // A message held as failed may have reached the server after all (QC-10).
      for (final DirectMessage m in _thread) {
        _reconcile(conversation.id, m);
      }
      if (_readEarly case final DmRead read) {
        _thread = withPeerRead(
          _thread,
          read,
          selfId: ref.read(currentProfileProvider).value?.id ?? '',
        );
      }
      _readEarly = null;
      _hasOlder = page.hasMore;
      _olderCursor = page.nextCursor;
      _loadingOlder = false;
      _olderFailed = false;
      _arrivedEarly = <DirectMessage>[];
      _failure = null;
      _notice = null;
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
    // A word list that failed to load is asked for again with the next thread. After the
    // fetch, never before: this runs from `initState` on a deep link, where touching
    // the provider scope is an error (found by NTF11-T01).
    if (ref.read(dmFilterTermsProvider).hasError) {
      ref.invalidate(dmFilterTermsProvider);
    }
    await _markRead(conversation.id);
  }

  /// Sends [body]; answers whether it went, so the composer keeps a message that did
  /// not (QC-5).
  Future<bool> _send(String conversationId, String body) async {
    final AppL10n l10n = context.l10n;
    setState(() {
      _sending = true;
      _notice = null;
    });
    try {
      // **Through the outbox, so a failed send is never lost** (QC-10). Sent, it comes
      // back and goes into the thread; held (offline, or failed with a connection), it
      // is drawn in the thread with its state and the composer is free again.
      final DirectMessage? sent = await _outbox.submit(conversationId, body);
      if (!mounted) return true;
      // Once: the socket may already have delivered it to the room.
      if (sent != null) setState(() => _thread = withMessage(_thread, sent));
      return true;
    } on MessageBlocked catch (blocked) {
      // Named, not "something went wrong": the user can fix this one (QC-5).
      if (mounted) {
        setState(
          () => _notice = blocked.terms.isEmpty
              ? l10n.msgBlockedSentUnnamed
              : l10n.msgBlockedSent(quotedTerms(blocked.terms)),
        );
      }
      return false;
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Future<void> _loadStripSupport() async {
    try {
      final List<DmPeer> peers = await ref.read(qChatProvider).supportPeers();
      if (mounted) setState(() => _stripSupport = peers);
    } on Object {
      // The strip still draws its desks; only opening a desk with no thread needs them.
    }
  }

  /// The contacts strip (VD-45): the four support desks first, in order, then the other
  /// party of each conversation, newest first, never the user themself and never a desk
  /// twice.
  List<MessagesStripContact> _stripContacts(
    String? selfId,
    List<DmConversation> rows,
  ) {
    final List<DmPeer> support = _stripSupport ?? const <DmPeer>[];
    final List<MessagesStripContact> out = <MessagesStripContact>[];
    for (final (String key, String label, List<String> _)
        in messagesStripDesks) {
      DmConversation? conv;
      for (final DmConversation c in rows) {
        if (messagesStripDeskFor(c.peerNameFor(selfId)) == key) {
          conv = c;
          break;
        }
      }
      DmPeer? peer;
      for (final DmPeer p in support) {
        if (messagesStripDeskFor(p.name) == key) {
          peer = p;
          break;
        }
      }
      VoidCallback? tap;
      if (conv != null) {
        final DmConversation target = conv;
        tap = () => unawaited(_openThread(target));
      } else if (peer != null) {
        final DmPeer target = peer;
        tap = () => unawaited(_startWith(target));
      }
      out.add(MessagesStripContact(key: key, label: label, onTap: tap));
    }
    final Set<String> seen = <String>{};
    for (final DmConversation c in rows) {
      if (c.isArchived) continue;
      final String? peerId = c.peerIdFor(selfId);
      if (peerId != null && peerId == selfId) continue;
      final String name = c.peerNameFor(selfId)?.trim() ?? '';
      if (name.isEmpty || messagesStripDeskFor(name) != null) continue;
      if (!seen.add(peerId ?? c.id)) continue;
      out.add(
        MessagesStripContact(
          key: peerId ?? c.id,
          // Vencent: only the first given name under the avatar.
          label: messagesStripFirstName(name),
          onTap: () => unawaited(_openThread(c)),
        ),
      );
    }
    return out;
  }

  Future<void> _startPicking() async {
    setState(() {
      _supportPeers = null;
      _supportFailed = false;
      _opening = false;
    });
    unawaited(_loadSupportPeers());
    await showModalBottomSheet<void>(
      context: context,
      useRootNavigator: true,
      useSafeArea: true,
      isScrollControlled: true,
      showDragHandle: true,
      backgroundColor: Theme.of(context).colorScheme.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(
          top: Radius.circular(AppRadius.sheet),
        ),
      ),
      builder: (BuildContext sheet) {
        // Rebuild when support peers / opening state change while the sheet is up.
        return StatefulBuilder(
          builder: (BuildContext context, StateSetter setSheet) {
            // Keep the sheet's local setter in sync with route setState callers.
            void sync(VoidCallback fn) {
              setState(fn);
              setSheet(() {});
            }

            return SizedBox(
              height: MediaQuery.sizeOf(context).height * 0.85,
              child: NewMessageSheet(
                supportPeers: _supportPeers,
                supportFailed: _supportFailed,
                notaries: workedWithPeers(
                  ref.watch(documentListControllerProvider).value?.documents ??
                      const <DocumentSummary>[],
                  selfId: ref.watch(currentProfileProvider).value?.id,
                  conversations: _conversations ?? const <DmConversation>[],
                ),
                isOpening: _opening,
                onRetrySupport: () {
                  sync(() {
                    _supportPeers = null;
                    _supportFailed = false;
                  });
                  unawaited(
                    _loadSupportPeers().then((_) {
                      if (mounted) setSheet(() {});
                    }),
                  );
                },
                onPick: (DmPeer peer) async {
                  await _startWith(peer);
                  // Stay on the sheet when open failed so the user can retry another peer.
                  if (_failure == null && sheet.mounted) {
                    Navigator.of(sheet).pop();
                  } else if (mounted) {
                    setSheet(() {});
                  }
                },
              ),
            );
          },
        );
      },
    );
    if (mounted) setState(() => _opening = false);
  }

  Future<void> _loadSupportPeers() async {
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
    // The list's own copy when it holds one, so the chat says everything the server said
    // about it, the person's verified state among it (QC-DEV-3). A copy built from the
    // picker row only knows a name, and QC-7 reads a missing answer as "not verified".
    DmConversation conversation =
        _held(existing) ??
        DmConversation(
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
    setState(() => _opening = false);
    await _openThread(conversation);
  }

  /// The conversation the list holds under [id], or null when it holds none.
  DmConversation? _held(String id) {
    if (id.isEmpty) return null;
    for (final DmConversation c in _conversations ?? const <DmConversation>[]) {
      if (c.id == id) return c;
    }
    return null;
  }

  /// The next older page of the open thread (QC-4), asked with the oldest id held.
  ///
  /// A failure keeps everything already on screen and offers a retry; it never empties
  /// the thread or sends the reader back to the end.
  ///
  /// After a failure only [retry] asks again: the drag that reached the top keeps
  /// reporting it until the screen redraws, and each report would be another request
  /// for a page that just failed.
  Future<void> _loadOlder({bool retry = false}) async {
    final String? conversationId = _open?.id;
    final String? cursor = _olderCursor;
    if (conversationId == null || cursor == null || !_hasOlder) return;
    if (_loadingOlder || (_olderFailed && !retry)) return;
    setState(() {
      _loadingOlder = true;
      _olderFailed = false;
    });
    try {
      final DmMessagePage page = await ref
          .read(qChatProvider)
          .messages(conversationId, before: cursor);
      if (!mounted || _open?.id != conversationId) return;
      setState(() {
        _thread = page.items.fold(_thread, withMessage);
        _hasOlder = page.hasMore;
        _olderCursor = page.nextCursor;
      });
    } on Object {
      if (mounted && _open?.id == conversationId) {
        setState(() => _olderFailed = true);
      }
    } finally {
      if (mounted) setState(() => _loadingOlder = false);
    }
  }

  /// The draft check for the screen, built once per set of terms so the screen can tell
  /// when the terms changed (QC-5). Null while there are none: nothing to warn about.
  List<String> Function(String draft)? _blockedTermsIn(
    List<DmFilterTerm> terms,
  ) {
    if (terms.isEmpty) return null;
    if (!identical(terms, _checkedTerms)) {
      _checkedTerms = terms;
      _check = (String draft) => blockedTermsIn(draft, terms);
    }
    return _check;
  }

  List<DmFilterTerm>? _checkedTerms;
  List<String> Function(String draft)? _check;

  /// Attaches a photo or a file and sends it as its own message (QC-3).
  ///
  /// **Sent the way web sends one**: a message whose text is the file's name, carrying
  /// the file, and nothing else. Whatever the user has typed stays in the composer for
  /// its own Send, so a refused or failed attachment cannot take it with it.
  Future<void> _attach(BuildContext context, String conversationId) async {
    final AppL10n l10n = context.l10n;
    final DocumentSource? source = await showModalBottomSheet<DocumentSource>(
      context: context,
      builder: (BuildContext sheet) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            ListTile(
              leading: const Icon(Icons.photo_camera_outlined),
              title: Text(l10n.docSourcePhotosTitle),
              onTap: () => Navigator.of(sheet).pop(DocumentSource.photos),
            ),
            ListTile(
              leading: const Icon(Icons.folder_open_outlined),
              title: Text(l10n.docSourceFileTitle),
              onTap: () => Navigator.of(sheet).pop(DocumentSource.deviceFile),
            ),
          ],
        ),
      ),
    );
    if (source == null || !mounted) return;
    setState(() => _notice = null);

    final DocumentChoice choice = await ref
        .read(documentPickerProvider)
        .choose(source);
    if (!mounted) return;
    final ChosenDocument file;
    switch (choice) {
      case DocumentChoiceCancelled():
        return;
      case DocumentChoiceUnavailable():
        setState(() => _notice = l10n.docSourceUnavailable);
        return;
      case final ChosenDocument chosen:
        file = chosen;
    }

    // Judged here, before a byte leaves the phone.
    switch (DmAttachmentRules.check(file)) {
      case DmAttachmentRefusal.unsupported:
        setState(() => _notice = l10n.msgAttachUnsupported);
        return;
      case DmAttachmentRefusal.tooLarge:
        setState(
          () => _notice = l10n.msgAttachTooLarge(
            '${DmAttachmentRules.maxBytes ~/ (1024 * 1024)} MB',
          ),
        );
        return;
      case null:
        break;
    }

    setState(() => _uploading = true);
    try {
      final QChat chat = ref.read(qChatProvider);
      final String fileUrl = await chat.uploadAttachment(conversationId, file);
      final DirectMessage sent = await chat.send(
        conversationId,
        file.displayName,
        fileUrl: fileUrl,
      );
      if (!mounted) return;
      setState(() => _thread = withMessage(_thread, sent));
    } on Object {
      if (mounted) setState(() => _notice = l10n.msgAttachFailed);
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  /// Opens an attachment in full (QC-3): a PDF in the app's own viewer, a picture on
  /// its own screen, and anything else (a Word document) handed to the share sheet,
  /// since the app has no viewer for it.
  Future<void> _openAttachment(
    BuildContext context,
    DirectMessage message,
  ) async {
    final String? id = message.fileObjectId;
    if (id == null) return;
    final AppL10n l10n = context.l10n;
    final String name = message.attachmentName ?? l10n.msgAttachmentUnnamed;
    final NavigatorState navigator = Navigator.of(context);
    final ScaffoldMessengerState? messenger = ScaffoldMessenger.maybeOf(
      context,
    );
    final Uint8List bytes;
    try {
      bytes = await ref.read(qChatProvider).attachment(id);
    } on Object {
      messenger?.showSnackBar(
        SnackBar(content: Text(l10n.msgAttachmentOpenFailed)),
      );
      return;
    }
    if (!mounted) return;

    if (message.isImageAttachment) {
      await navigator.push(
        QPage.imperative<void>(
          builder: (BuildContext page) => _AttachmentImagePage(
            bytes: bytes,
            name: name,
            onBack: () => Navigator.of(page).pop(),
          ),
        ),
      );
      return;
    }
    if (name.toLowerCase().endsWith('.pdf')) {
      final Directory dir = await (await getTemporaryDirectory()).createTemp(
        'qchat-',
      );
      try {
        final File local = File('${dir.path}/attachment.pdf');
        await local.writeAsBytes(bytes, flush: true);
        if (!mounted) return;
        await navigator.push(
          QPage.imperative<void>(
            builder: (BuildContext page) => Scaffold(
              body: NotarizedPdfViewerScreen(
                path: local.path,
                title: name,
                onBack: () => Navigator.of(page).pop(),
              ),
            ),
          ),
        );
      } finally {
        await dir.delete(recursive: true);
      }
      return;
    }
    await SharePlus.instance.share(
      ShareParams(
        files: <XFile>[XFile.fromData(bytes)],
        fileNameOverrides: <String>[name.replaceAll(RegExp(r'[/\\]'), '_')],
      ),
    );
  }

  /// Opens [open]'s other participant's profile (QC-7), or null while the thread does not
  /// know who that is yet (a deep link, before the list arrives).
  VoidCallback? _profileOpener(BuildContext context, DmConversation open) {
    final String selfId = ref.watch(currentProfileProvider).value?.id ?? '';
    final String? peerId = open.peerIdFor(selfId);
    if (selfId.isEmpty || peerId == null || peerId == selfId) return null;
    return () => unawaited(
      PeerProfileSheet.show(
        context,
        load: () => ref.read(qChatProvider).peerProfile(peerId),
      ),
    );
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

  /// Back from a thread drawn in place of the list: to the list.
  void _closeThread() {
    _stopListening();
    setState(() {
      _open = null;
      _thread = const <DirectMessage>[];
    });
    // A conversation started from the picker is not in the list yet.
    unawaited(_loadList(quiet: true));
  }

  /// Whether Android's Back belongs to a thread drawn in place of the list.
  ///
  /// A thread opened from a notification is the route's whole purpose, so Back leaves it.
  /// The new-message picker is a modal sheet and owns its own Back.
  bool get _holdsBack => _open != null && widget.conversationId == null;

  /// **Android's Back steps out of the thread first** (MQA-7, 10/29). The thread is drawn
  /// in place of the list, so the system Back would otherwise pop the whole route.
  @override
  Widget build(BuildContext context) {
    _publishThreadOpen(_open != null);
    return PopScope(
      canPop: !_holdsBack,
      onPopInvokedWithResult: (bool didPop, Object? _) {
        if (didPop || !_holdsBack) return;
        _closeThread();
      },
      child: _scaffold(context),
    );
  }

  Widget _scaffold(BuildContext context) => Scaffold(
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
        peerVerified: open.peerVerifiedFor(
          ref.watch(currentProfileProvider).value?.id,
        ),
        onOpenProfile: _profileOpener(context, open),
        pending: _outbox.pendingFor(open.id),
        onRetryPending: (String localId) => _outbox.retry(localId),
        messages: _thread,
        // WIR-11's profile, the only place the app knows its own user id. Empty while it
        // loads: everything then reads as incoming, which is the safer way to be wrong.
        selfId: ref.watch(currentProfileProvider).value?.id ?? '',
        isSending: _sending,
        // **Deliberately still `unawaited`** (`WN-291`). `_attach` hands off to the OS
        // picker, which sometimes never answers — and `QSingleTap` releases only on the
        // action's `Future`, so handing it one would hold Attach shut for the rest of the
        // conversation. The sheet in front of the picker is what keeps a second tap out.
        onAttach: () => unawaited(_attach(context, open.id)),
        blockedTermsIn: _blockedTermsIn(
          ref.watch(dmFilterTermsProvider).value ?? const <DmFilterTerm>[],
        ),
        hasOlder: _hasOlder,
        isLoadingOlder: _loadingOlder,
        olderFailed: _olderFailed,
        // Not a tap — the list reaching its top. There is no control to hold.
        onReachTop: () => unawaited(_loadOlder()),
        onRetryOlder: () => _loadOlder(retry: true),
        isUploading: _uploading,
        notice: _notice,
        loadAttachment: (String id) => ref.read(qChatProvider).attachment(id),
        onOpenAttachment: (DirectMessage message) =>
            _openAttachment(context, message),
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
              await openAppointmentSigning(
                context,
                ref,
                target.appointmentId,
                documentFileId: target.documentFileId,
                role: target.role,
              );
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
          _closeThread();
        },
      );
    }

    if (_failure case final QFailure failure?) {
      return QErrorView(
        failure: failure,
        onRetry: () => (_retry ?? _loadList)(),
        // SF-26 — a recovery that is not a retry, so an offline load has somewhere to go.
        alternativeLabel: context.l10n.commonBack,
        onAlternative: widget.onBack,
      );
    }

    final List<DmConversation>? rows = _conversations;
    if (rows == null) return QLoadingView.standard(context);

    final bool isEnp = ref.watch(currentProfileProvider).value?.isEnp == true;
    return MessagesScreen(
      conversations: rows,
      selfId: ref.watch(currentProfileProvider).value?.id,
      onOpen: (DmConversation c) => _openThread(c),
      onBack: widget.onBack,
      showBack: widget.showListBack,
      compactGutters: isEnp,
      onRefresh: _loadList,
      onNewMessage: _startPicking,
      onMarkAllRead: isEnp ? () => unawaited(_markAllRead()) : null,
      stripContacts: _stripContacts(
        ref.watch(currentProfileProvider).value?.id,
        rows,
      ),
    );
  }
}

/// A picture attachment, on its own screen (QC-3).
class _AttachmentImagePage extends StatelessWidget {
  const _AttachmentImagePage({
    required this.bytes,
    required this.name,
    required this.onBack,
  });

  final Uint8List bytes;
  final String name;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Padding(
            padding: const EdgeInsets.all(AppLayout.pageGutter),
            child: QBackControl(
              label: context.l10n.commonBack,
              onPressed: onBack,
            ),
          ),
          Expanded(
            child: InteractiveViewer(
              child: Center(child: Image.memory(bytes, semanticLabel: name)),
            ),
          ),
        ],
      ),
    ),
  );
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

/// [thread] after [read] (QC-6): the reader of [selfId]'s messages has seen every one sent
/// at or before [DmRead.readAt].
///
/// **Only the other person's read marks anything.** The user's own read arrives too (they
/// are in the conversation's room), and it says nothing about whether their messages were
/// seen. Incoming messages and platform notes are never marked: "seen" is a statement
/// about what the user sent. The same list comes back when nothing changes, so a second
/// delivery of the same read does not rebuild the thread.
List<DirectMessage> withPeerRead(
  List<DirectMessage> thread,
  DmRead read, {
  required String selfId,
}) {
  if (selfId.isEmpty || read.readerUserId == selfId) return thread;
  bool changed = false;
  final List<DirectMessage> next = List<DirectMessage>.of(thread);
  for (int i = 0; i < next.length; i++) {
    final DirectMessage m = next[i];
    if (m.isRead || m.isSystem || m.senderId != selfId) continue;
    if (m.sentAt.isAfter(read.readAt)) continue;
    next[i] = m.asRead();
    changed = true;
  }
  return changed ? next : thread;
}
