import 'dart:async';
import 'dart:typed_data';

import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:intl/intl.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/features/help/presentation/screens/messages_screen.dart'
    show
        MessagesPlaceholderAvatar,
        messagesFieldFill,
        messagesHairline,
        messagesMuted,
        messagesOutgoingBlue;
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/messages/data/dm_outbox.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/session/presentation/open_appointment_signing.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// A conversation with a person at QLegal (WIR-19, FR-SUP-01, FR-SUP-02).
class SupportChatScreen extends StatefulWidget {
  const SupportChatScreen({
    super.key,
    required this.messages,
    required this.selfId,
    required this.onSend,
    required this.onBack,
    this.isSending = false,
    this.hasFailed = false,
    this.peerName,
    this.peerVerified = false,
    this.peerPhotoUrl,
    this.onOpenProfile,
    this.pending = const <OutgoingMessage>[],
    this.onRetryPending,
    this.onOpenLink,
    this.onAttach,
    this.isUploading = false,
    this.notice,
    this.loadAttachment,
    this.onOpenAttachment,
    this.onReachTop,
    this.onRetryOlder,
    this.blockedTermsIn,
    this.hasOlder = false,
    this.isLoadingOlder = false,
    this.olderFailed = false,
  });

  final List<DirectMessage> messages;

  /// Whose messages line up on the right. Empty when unknown, in which case everything
  /// reads as incoming — which is the safer way to be wrong: a reply mistaken for your own
  /// words is worse than your own words mistaken for a reply.
  final String selfId;

  /// Sends [body]; answers whether it went. The composer is cleared only when it did, so
  /// a refused or failed message keeps its text (QC-5).
  final Future<bool> Function(String body) onSend;
  final VoidCallback onBack;
  final bool isSending;
  final bool hasFailed;

  /// Who is on the other end, when the conversation has a named counterpart rather than
  /// the support desk. Null draws no name.
  final String? peerName;

  /// The other person's identity is verified (QC-7): a badge under the heading. False
  /// draws nothing, never an "unverified" mark.
  final bool peerVerified;

  /// The other person's profile photo, when QChat has one. Null draws the no-photo
  /// placeholder. DmConversation carries no photo URL today, so this is null for now.
  final String? peerPhotoUrl;

  /// Opens the other person's profile (QC-7). Null hides the control, as on a thread
  /// whose participants are not known yet.
  final VoidCallback? onOpenProfile;

  /// The user's messages the server does not have yet, drawn after the thread with their
  /// state (QC-10): sending, waiting for a connection, or not sent with Try again.
  final List<OutgoingMessage> pending;
  final void Function(String localId)? onRetryPending;

  /// Opens a link found in a message. Answers whether it could be opened, so a link that
  /// goes nowhere says so instead of appearing to work. Null leaves links as plain text.
  final Future<bool> Function(Uri link)? onOpenLink;

  /// Attaches a photo or a file (QC-3). Null draws no control.
  final VoidCallback? onAttach;

  /// An attachment is uploading.
  final bool isUploading;

  /// Something to say about an attachment: refused, or failed to send. Shown where a
  /// failed send is, and never clears what the user has typed.
  final String? notice;

  /// Fetches an attachment's bytes, to draw a picture inline.
  final Future<Uint8List> Function(String fileObjectId)? loadAttachment;

  /// Opens a message's attachment in full.
  final void Function(DirectMessage message)? onOpenAttachment;

  /// Asks for the next older page when the reader reaches the top (QC-4).
  final VoidCallback? onReachTop;

  /// Asks again after a failed older page. Null draws no retry.
  final VoidCallback? onRetryOlder;

  /// The terms a draft would be refused for (QC-5). Null, or an empty answer, never
  /// holds a message back: the server's refusal is the fallback.
  final List<String> Function(String draft)? blockedTermsIn;

  /// Whether an older page exists. False draws nothing at the top and asks for nothing.
  final bool hasOlder;
  final bool isLoadingOlder;

  /// The last older page failed; a retry is offered at the top.
  final bool olderFailed;

  @override
  State<SupportChatScreen> createState() => _SupportChatScreenState();
}

class _SupportChatScreenState extends State<SupportChatScreen> {
  final TextEditingController _controller = TextEditingController();

  /// What the draft would be refused for, as the user types it (QC-5).
  List<String> _blocked = const <String>[];

  @override
  void initState() {
    super.initState();
    _controller.addListener(_checkDraft);
  }

  @override
  void dispose() {
    _controller
      ..removeListener(_checkDraft)
      ..dispose();
    _scroll.dispose();
    super.dispose();
  }

  void _checkDraft() {
    final List<String> blocked =
        widget.blockedTermsIn?.call(_controller.text) ?? const <String>[];
    // VD-45: the round Send follows the draft, so rebuild on every change.
    if (blocked.join('\u0000') == _blocked.join('\u0000')) {
      setState(() {});
      return;
    }
    setState(() => _blocked = blocked);
  }

  Future<void> _submit() async {
    final String body = _controller.text.trim();
    if (body.isEmpty) return;
    if (await widget.onSend(body) && mounted) _controller.clear();
  }

  /// The thread's own scroll position, because a conversation does not open at the top.
  final ScrollController _scroll = ScrollController();

  /// Whether the view is following the end of the thread.
  ///
  /// Starts true — a conversation opens on its newest message, not its oldest — and goes
  /// false the moment the reader scrolls away from the bottom, so someone re-reading
  /// something further up is not yanked back by a reply landing underneath them.
  bool _atEnd = true;

  /// Takes the view to the end of the thread, when it is following it.
  ///
  /// **Driven by the metrics, not by the message count** (which is what a first attempt
  /// used, and it did nothing). `QFormLayout` measures its pinned composer *after* the
  /// first frame and only then reserves its height as scroll padding — so on the frame a
  /// thread is built there is nothing to scroll yet, and a jump taken then is a jump to
  /// zero. Following the metrics catches that second frame, and the keyboard opening,
  /// and a reply arriving, without this screen having to know which of them happened.
  ///
  /// Jumped rather than animated: this is a starting position, not a movement, and
  /// animating it would scroll the history past the reader's eyes for no reason (SF-31).
  void _follow() {
    if (!_atEnd) return;
    WidgetsBinding.instance.addPostFrameCallback((Duration _) {
      if (!mounted || !_scroll.hasClients) return;
      final ScrollPosition position = _scroll.position;
      if (!position.hasContentDimensions) return;
      // Already there. Also what stops the loop: a jump changes the metrics, which
      // notifies, which lands back here.
      if (position.maxScrollExtent - position.pixels < 0.5) return;
      position.jumpTo(position.maxScrollExtent);
    });
  }

  @override
  void didUpdateWidget(SupportChatScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    // The terms may arrive after the user has started typing.
    if (oldWidget.blockedTermsIn != widget.blockedTermsIn) {
      _blocked =
          widget.blockedTermsIn?.call(_controller.text) ?? const <String>[];
    }
    // **The message under the reader's eye does not move when an older page goes in**
    // (QC-4). The page lands above what is on screen and nothing below it changes, so
    // holding the distance from the bottom holds the view. Only the insert is held: the
    // spinner and the retry are meant to be seen, and holding them too put them above
    // the top of the screen for a reader already there. Following the end needs no
    // help: `_follow` already keeps it there.
    final bool topChanged =
        oldWidget.messages.isNotEmpty &&
        widget.messages.isNotEmpty &&
        oldWidget.messages.first.id != widget.messages.first.id;
    if (!topChanged || _atEnd || !_scroll.hasClients) return;
    final ScrollPosition before = _scroll.position;
    if (!before.hasContentDimensions) return;
    final double fromBottom = before.maxScrollExtent - before.pixels;
    WidgetsBinding.instance.addPostFrameCallback((Duration _) {
      if (!mounted || !_scroll.hasClients) return;
      final ScrollPosition after = _scroll.position;
      after.jumpTo(
        (after.maxScrollExtent - fromBottom).clamp(
          after.minScrollExtent,
          after.maxScrollExtent,
        ),
      );
    });
  }

  /// How close to the top counts as reaching it.
  static const double _topSlack = 200;

  /// The reader's own scrolling is the only thing that decides whether the end is still
  /// being followed. A programmatic jump ends at the bottom and leaves it true, which is
  /// the same answer this arrives at.
  bool _noteReaderScrolled(ScrollNotification notification) {
    if (notification is ScrollEndNotification ||
        (notification is ScrollUpdateNotification &&
            notification.dragDetails != null)) {
      final ScrollMetrics metrics = notification.metrics;
      _atEnd = metrics.maxScrollExtent - metrics.pixels <= _followSlack;
      // Near the top: the next older page, once. Not while one is loading or has just
      // failed, and never when there is none (QC-4).
      if (widget.hasOlder &&
          !widget.isLoadingOlder &&
          !widget.olderFailed &&
          metrics.pixels - metrics.minScrollExtent <= _topSlack) {
        widget.onReachTop?.call();
      }
    }
    return false;
  }

  /// How far from the bottom still counts as reading the end of the thread.
  static const double _followSlack = 80;

  /// The composer (VD-45): the attach icon QChat supports, a light-grey pill field, and a
  /// round Send that is brand blue once there is something to send. No GIF or voice
  /// buttons: QChat has neither.
  ///
  /// **A blocked draft keeps Send's reason on screen** (SF-08), under the row.
  Widget _composer(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final bool blocked = _blocked.isNotEmpty;
    final bool hasText = _controller.text.trim().isNotEmpty;
    final bool canSend = hasText && !blocked && !widget.isSending;
    // An empty draft sends nothing (`_submit` returns), so Send stays tappable when
    // empty and only a blocked draft or a send in flight holds it.
    final VoidCallback? onSendTap = blocked || widget.isSending
        ? null
        : () => unawaited(_submit());
    final Color muted = theme.colorScheme.onSurfaceVariant;

    final Widget field = TextField(
      key: const Key('qchat-composer-field'),
      controller: _controller,
      minLines: 1,
      maxLines: 4,
      textCapitalization: TextCapitalization.sentences,
      keyboardType: TextInputType.multiline,
      style: theme.textTheme.bodyLarge,
      decoration: InputDecoration(
        hintText: l10n.vidChatHint,
        hintStyle: theme.textTheme.bodyLarge?.copyWith(color: messagesMuted),
        filled: true,
        fillColor: messagesFieldFill,
        isDense: true,
        contentPadding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.md,
          vertical: 12,
        ),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppRadius.pill),
          borderSide: BorderSide.none,
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppRadius.pill),
          borderSide: BorderSide.none,
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppRadius.pill),
          borderSide: BorderSide.none,
        ),
      ),
    );

    final Widget send = Semantics(
      button: true,
      enabled: onSendTap != null,
      label: widget.isSending ? l10n.supChatSending : l10n.supChatSend,
      excludeSemantics: true,
      onTap: onSendTap,
      child: Tooltip(
        message: l10n.supChatSend,
        child: Material(
          key: const Key('qchat-send'),
          color: canSend || widget.isSending
              ? messagesOutgoingBlue
              : AppSemanticColors.disabledSurface,
          shape: const CircleBorder(),
          child: InkWell(
            customBorder: const CircleBorder(),
            onTap: onSendTap,
            child: SizedBox.square(
              dimension: AppSizing.minTouchTarget,
              child: widget.isSending
                  ? const Padding(
                      padding: EdgeInsets.all(13),
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: AppPalette.white,
                      ),
                    )
                  : Icon(
                      Icons.send_rounded,
                      color: canSend ? AppPalette.white : muted,
                    ),
            ),
          ),
        ),
      ),
    );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        Row(
          crossAxisAlignment: CrossAxisAlignment.end,
          children: <Widget>[
            if (widget.onAttach != null) ...<Widget>[
              IconButton(
                tooltip: l10n.msgAttach,
                iconSize: AppSizing.iconMd,
                constraints: const BoxConstraints(
                  minWidth: AppSizing.minTouchTarget,
                  minHeight: AppSizing.minTouchTarget,
                ),
                // Not while one is already on its way: the second would race the first
                // into the thread.
                onPressed: widget.isUploading ? null : widget.onAttach,
                icon: Icon(Icons.attach_file, color: theme.colorScheme.primary),
              ),
              const SizedBox(width: AppSpacing.xs),
            ],
            Expanded(
              child: Semantics(label: l10n.supChatField, child: field),
            ),
            const SizedBox(width: AppSpacing.xs),
            send,
          ],
        ),
        if (blocked) ...<Widget>[
          const SizedBox(height: AppSpacing.xs),
          Semantics(
            liveRegion: true,
            child: Text(
              l10n.msgBlockedDraft(quotedTerms(_blocked)),
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.error,
              ),
            ),
          ),
        ],
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String? seenId = seenMarkerId(widget.messages, widget.selfId);
    final String peerTitle = widget.peerName?.trim().isNotEmpty ?? false
        ? widget.peerName!.trim()
        : l10n.supChatTitle;

    // Vencent (follow-up 2): the thread is pure white, header, canvas and composer.
    // QFormLayout paints its pinned composer band with the theme surface (#FAFBFC),
    // so the thread's theme makes that surface white too.
    final ThemeData white = theme.copyWith(
      colorScheme: theme.colorScheme.copyWith(surface: AppPalette.white),
    );
    return Theme(
      data: white,
      child: QAnalyticsStep(
        flow: 'help',
        step: 'support_chat',
        index: 1,
        count: 1,
        child: Material(
          color: AppPalette.white,
          // **The thread fills the screen and the composer sits at the bottom of it.**
          //
          // It used to be one scroll view holding the whole conversation with the composer
          // as its last item, which put a two-message thread and its "Send" button in the
          // top half of the phone with nothing below them — the screen read as half-drawn,
          // and the reply box moved every time a message arrived.
          //
          // `QFormLayout` is the house answer to exactly this and already carries the
          // reasons the earlier shape was chosen over a plain `Expanded`: the content area
          // is full-height and always scrollable, the composer is pinned over it with its
          // height reserved as scroll padding, it rides above the keyboard inset (SF-13),
          // and it is capped at `maxPinnedFraction` with a scroll of its own — which is what
          // keeps the 310% guard rail standing, where the composer alone is taller than the
          // viewport (NFR-LOC-01). DES-22's readable-width cap comes with it (`WN-242`).
          child: SafeArea(
            bottom: false,
            child: Column(
              children: <Widget>[
                // VD-45: a compact centred header, as the reference draws it: back on the
                // left, the other person's avatar over their name in the middle, and on the
                // right only the profile control QChat has (QC-7). No call button: QChat has
                // no calls.
                Padding(
                  padding: const EdgeInsets.fromLTRB(
                    AppLayout.pageGutter,
                    AppSpacing.xs,
                    AppLayout.pageGutter,
                    AppSpacing.xs,
                  ),
                  child: Row(
                    children: <Widget>[
                      SizedBox(
                        width: AppSizing.minTouchTarget,
                        child: QBackControl(
                          label: l10n.commonBack,
                          onPressed: widget.onBack,
                          showLabel: false,
                        ),
                      ),
                      Expanded(
                        child: _ProfileHeaderButton(
                          onTap: widget.onOpenProfile,
                          label: l10n.msgProfileOpen,
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: <Widget>[
                              MessagesPlaceholderAvatar(
                                key: const Key('qchat-thread-avatar'),
                                size: 46,
                                photoUrl: widget.peerPhotoUrl,
                              ),
                              const SizedBox(height: AppSpacing.xxs),
                              Semantics(
                                header: true,
                                child: Text(
                                  peerTitle,
                                  key: const Key('qchat-thread-title'),
                                  textAlign: TextAlign.center,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: theme.textTheme.titleSmall?.copyWith(
                                    fontWeight: FontWeight.w700,
                                    color: theme.colorScheme.onSurface,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      // Balances the back control so the avatar and name stay centred.
                      const SizedBox(width: AppSizing.minTouchTarget),
                    ],
                  ),
                ),
                const Divider(height: 1, thickness: 1, color: messagesHairline),
                Expanded(
                  child: NotificationListener<ScrollMetricsNotification>(
                    onNotification: (ScrollMetricsNotification _) {
                      _follow();
                      return false;
                    },
                    child: NotificationListener<ScrollNotification>(
                      onNotification: _noteReaderScrolled,
                      child: QFormLayout(
                        contentController: _scroll,
                        // **Opaque, unlike a form's action band.** `QFormLayout` fades its pinned region
                        // into the surface over the first third of its height, which is enough when the
                        // thing behind it is the tail of a paragraph. Here the thread scrolls under a
                        // region as tall as a label and a growing field — a fade that long prints
                        // whole messages through the composer. The band keeps its soft top edge
                        // and goes solid from the label down.
                        primaryAction: DecoratedBox(
                          decoration: const BoxDecoration(
                            color: AppPalette.white,
                            border: Border(
                              top: BorderSide(color: messagesHairline),
                            ),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            mainAxisSize: MainAxisSize.min,
                            children: <Widget>[
                              if (widget.hasFailed) ...<Widget>[
                                Semantics(
                                  liveRegion: true,
                                  child: QCard(
                                    tone: QCardTone.tinted,
                                    child: Text(
                                      l10n.supChatFailed,
                                      style: theme.textTheme.bodyMedium,
                                    ),
                                  ),
                                ),
                                const SizedBox(height: AppSpacing.sm),
                              ],
                              if (widget.notice
                                  case final String notice) ...<Widget>[
                                Semantics(
                                  liveRegion: true,
                                  child: QCard(
                                    tone: QCardTone.tinted,
                                    child: Text(
                                      notice,
                                      style: theme.textTheme.bodyMedium,
                                    ),
                                  ),
                                ),
                                const SizedBox(height: AppSpacing.sm),
                              ],
                              if (widget.isUploading) ...<Widget>[
                                Semantics(
                                  liveRegion: true,
                                  child: Row(
                                    children: <Widget>[
                                      const SizedBox.square(
                                        dimension: AppSizing.iconMd,
                                        child: CircularProgressIndicator(
                                          strokeWidth: 2,
                                        ),
                                      ),
                                      const SizedBox(width: AppSpacing.sm),
                                      Expanded(
                                        child: Text(
                                          l10n.msgAttachSending,
                                          style: theme.textTheme.bodyMedium,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                const SizedBox(height: AppSpacing.sm),
                              ],
                              _composer(context),
                            ],
                          ),
                        ),
                        // The heading scrolls with the thread; the row above it does not.
                        padding: AppLayout.pagePadding.copyWith(
                          top: AppSpacing.xs,
                        ),
                        children: <Widget>[
                          if (widget.isLoadingOlder)
                            Semantics(
                              liveRegion: true,
                              label: l10n.msgOlderLoading,
                              child: const Padding(
                                padding: EdgeInsets.only(bottom: AppSpacing.md),
                                child: Center(
                                  child: CircularProgressIndicator(),
                                ),
                              ),
                            )
                          else if (widget.olderFailed &&
                              widget.onRetryOlder != null)
                            Padding(
                              padding: const EdgeInsets.only(
                                bottom: AppSpacing.md,
                              ),
                              child: QGuidanceSlot(
                                message: l10n.msgOlderFailed,
                                action: QButton.secondary(
                                  label: l10n.shellRetryAction,
                                  onPressed: widget.onRetryOlder,
                                ),
                              ),
                            ),

                          if (widget.messages.isEmpty && widget.pending.isEmpty)
                            // Never an unexplained blank (FR-GEN-09): an empty thread invites the
                            // first message rather than looking broken.
                            Text(
                              l10n.supChatEmpty,
                              style: theme.textTheme.bodyLarge,
                            )
                          else
                            for (final (int i, DirectMessage message)
                                in widget.messages.indexed) ...<Widget>[
                              // VD-45: one centred, muted day/time header per group of
                              // messages, instead of a time over every bubble.
                              if (i == 0 ||
                                  chatGroupBreak(
                                    widget.messages[i - 1].sentAt,
                                    message.sentAt,
                                  ))
                                _DayHeader(at: message.sentAt),
                              _Bubble(
                                seen: message.id == seenId,
                                message: message,
                                loadAttachment: widget.loadAttachment,
                                onOpenAttachment: widget.onOpenAttachment,
                                onOpenLink: widget.onOpenLink,
                                now: DateTime.now(),
                                isMine:
                                    widget.selfId.isNotEmpty &&
                                    message.senderId == widget.selfId,
                              ),
                            ],
                          for (final OutgoingMessage held in widget.pending)
                            _PendingBubble(
                              message: held,
                              onRetry: widget.onRetryPending == null
                                  ? null
                                  : () => widget.onRetryPending!(held.localId),
                            ),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// One message, as the reference draws them: the time above, the brand mark beside an
/// incoming one, and nothing beside your own — the side of the screen already says it is
/// yours.
///
/// **The name is still spoken even where it is not drawn.** The reference leaves sender
/// names out and lets alignment carry them, which a screen reader cannot see; the node's
/// label keeps "who" in front of "what" so a listener never loses track of who is talking.
class _Bubble extends StatelessWidget {
  const _Bubble({
    required this.message,
    required this.isMine,
    required this.now,
    this.seen = false,
    this.loadAttachment,
    this.onOpenAttachment,
    this.onOpenLink,
  });

  final DirectMessage message;

  /// Opens an in-app link the message carries ([SupportChatScreen.onOpenLink]).
  final Future<bool> Function(Uri link)? onOpenLink;
  final Future<Uint8List> Function(String fileObjectId)? loadAttachment;
  final void Function(DirectMessage message)? onOpenAttachment;
  final bool isMine;
  final DateTime now;

  /// Draws "Seen" under this message: it is the newest of the user's own that the other
  /// person has read (QC-6, [seenMarkerId]).
  final bool seen;

  /// The widest a bubble may get, so a reply never runs the full width and stops reading
  /// as one side of a conversation.
  static const double _share = 0.82;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String who = message.isSystem
        ? l10n.supChatNoteFrom
        : (isMine ? l10n.reqReviewYou : message.senderName);

    // MQA-13 (`1106-82`): a signing or lobby link is a page in this app, not text to read.
    // It leaves the words and becomes a button under the bubble, opened through the
    // app's own entry ([SupportChatScreen.onOpenLink]); any other link stays as written.
    final ({String? text, List<(Uri, AppointmentLinkKind)> links}) parsed =
        onOpenLink == null
        ? (text: message.caption, links: const <(Uri, AppointmentLinkKind)>[])
        : inAppLinksOf(message.caption);
    final String? caption = parsed.text;
    final String? ticket = message.ticketReference == null
        ? null
        : l10n.msgTicketReference(message.ticketReference!);
    final String attachmentName =
        message.attachmentName ?? l10n.msgAttachmentUnnamed;
    final Widget? attachment = message.hasAttachment
        ? _Attachment(
            message: message,
            name: attachmentName,
            load: loadAttachment,
            onOpen: onOpenAttachment == null
                ? null
                : () => onOpenAttachment!(message),
          )
        : null;

    final Widget bubble = Semantics(
      // One node per message: who said it, what they said, and when.
      label: QSemantics.spoken(<String>[
        who,
        if (caption != null && caption.trim().isNotEmpty) caption,
        if (attachment != null) l10n.msgAttachmentLabel(attachmentName),
        ?ticket,
        PhFormats.time(message.sentAt),
        if (seen) l10n.msgSeen,
      ]),
      excludeSemantics: true,
      // One node still, so the attachment is opened from it rather than from a second
      // node that would read the file name twice.
      button: attachment != null && onOpenAttachment != null,
      onTap: attachment != null && onOpenAttachment != null
          ? () => onOpenAttachment!(message)
          : null,
      child: _BubbleSurface(
        isMine: isMine,
        isSystem: message.isSystem,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            // A platform notice presented as something a person typed is a message the
            // user will reply to and get no answer, so system notes keep their label.
            if (message.isSystem) ...<Widget>[
              Text(who, style: theme.textTheme.labelMedium),
              const SizedBox(height: AppSpacing.xxs),
            ],
            if (caption != null && caption.trim().isNotEmpty)
              Text(caption, style: theme.textTheme.bodyLarge),
            if (attachment != null) ...<Widget>[
              if (caption != null && caption.trim().isNotEmpty)
                const SizedBox(height: AppSpacing.xs),
              attachment,
            ],
            // QC-8: the one reference that lets either side find the ticket again. Not a
            // link: the app has a form for raising a ticket, and no screen that shows one.
            if (ticket != null) ...<Widget>[
              const SizedBox(height: AppSpacing.xs),
              QStatusBadge(
                label: ticket,
                tone: QStatusTone.neutral,
                wordSafe: true,
              ),
            ],
          ],
        ),
      ),
    );

    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.sm),
      child: Column(
        crossAxisAlignment: isMine
            ? CrossAxisAlignment.end
            : CrossAxisAlignment.start,
        children: <Widget>[
          LayoutBuilder(
            builder: (BuildContext context, BoxConstraints constraints) => Row(
              mainAxisAlignment: isMine
                  ? MainAxisAlignment.end
                  : MainAxisAlignment.start,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                ConstrainedBox(
                  constraints: BoxConstraints(
                    maxWidth: constraints.maxWidth * _share,
                  ),
                  child: bubble,
                ),
              ],
            ),
          ),
          // Outside the bubble's one semantics node, so each is its own button.
          for (final (Uri link, AppointmentLinkKind kind)
              in parsed.links) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            QButton.secondary(
              label: switch (kind) {
                AppointmentLinkKind.signing => l10n.msgOpenSigningPage,
                AppointmentLinkKind.lobby => l10n.msgOpenLobby,
              },
              icon: switch (kind) {
                AppointmentLinkKind.signing => Icons.draw_outlined,
                AppointmentLinkKind.lobby => Icons.meeting_room_outlined,
              },
              fullWidth: false,
              analyticsAction: 'message_in_app_link_opened',
              onPressed: () => onOpenLink!(link),
            ),
          ],
          if (seen) ...<Widget>[
            const SizedBox(height: AppSpacing.xxs),
            // Already spoken as part of the message's own label.
            ExcludeSemantics(
              child: Text(
                l10n.msgSeen,
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// A message of the user's the server does not have yet (QC-10).
///
/// **Drawn as theirs, with its state in words under it**, so text that did not send is
/// still on screen to be sent again rather than gone. Spoken as one node: who, what, and
/// where it stands; Try again is its own control.
class _PendingBubble extends StatelessWidget {
  const _PendingBubble({required this.message, this.onRetry});

  final OutgoingMessage message;
  final VoidCallback? onRetry;

  static const double _share = 0.82;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String status = switch (message.state) {
      OutgoingState.sending => l10n.msgPendingSending,
      OutgoingState.waiting => l10n.msgPendingWaiting,
      OutgoingState.failed => l10n.msgPendingFailed,
    };
    final bool failed = message.state == OutgoingState.failed;
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.sm),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: <Widget>[
          LayoutBuilder(
            builder: (BuildContext context, BoxConstraints constraints) =>
                Align(
                  alignment: Alignment.centerRight,
                  child: ConstrainedBox(
                    constraints: BoxConstraints(
                      maxWidth: constraints.maxWidth * _share,
                    ),
                    child: Semantics(
                      label: QSemantics.spoken(<String>[
                        l10n.reqReviewYou,
                        message.body,
                        status,
                      ]),
                      excludeSemantics: true,
                      child: _BubbleSurface(
                        isMine: true,
                        child: Text(
                          message.body,
                          style: theme.textTheme.bodyLarge?.copyWith(
                            color: AppPalette.white,
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
          ),
          const SizedBox(height: AppSpacing.xxs),
          ExcludeSemantics(
            child: Text(
              status,
              textAlign: TextAlign.end,
              style: theme.textTheme.bodySmall?.copyWith(
                color: failed
                    ? theme.colorScheme.error
                    : theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ),
          if (failed && onRetry != null)
            QButton.tertiary(
              label: l10n.msgPendingRetry,
              icon: Icons.refresh,
              onPressed: onRetry,
              analyticsAction: 'message_retry',
            ),
        ],
      ),
    );
  }
}

/// A message's attachment (QC-3): a picture drawn inline, anything else a named row.
///
/// **Fetched with the session, not by address.** The file route needs the user's
/// token, so a plain network image would be refused; the bytes come through the same
/// client as every other request. Fetched once per bubble, not on every rebuild.
class _Attachment extends StatefulWidget {
  const _Attachment({
    required this.message,
    required this.name,
    required this.load,
    required this.onOpen,
  });

  final DirectMessage message;
  final String name;
  final Future<Uint8List> Function(String fileObjectId)? load;
  final VoidCallback? onOpen;

  @override
  State<_Attachment> createState() => _AttachmentState();
}

class _AttachmentState extends State<_Attachment> {
  Future<Uint8List>? _image;

  @override
  void initState() {
    super.initState();
    final String? id = widget.message.fileObjectId;
    if (widget.message.isImageAttachment && id != null && widget.load != null) {
      _image = widget.load!(id);
    }
  }

  @override
  Widget build(BuildContext context) {
    final Future<Uint8List>? image = _image;
    final Widget content = image == null
        ? _row(context)
        : FutureBuilder<Uint8List>(
            future: image,
            builder: (BuildContext context, AsyncSnapshot<Uint8List> shot) {
              final Uint8List? bytes = shot.data;
              if (bytes != null) {
                return ClipRRect(
                  borderRadius: AppRadius.mdAll,
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxHeight: 240),
                    child: Image.memory(
                      bytes,
                      fit: BoxFit.contain,
                      excludeFromSemantics: true,
                      // A file that is not the picture its name says is still a file.
                      errorBuilder: (BuildContext context, Object _, _) =>
                          _row(context),
                    ),
                  ),
                );
              }
              if (shot.hasError) return _row(context);
              return const SizedBox(
                height: AppSizing.illustrationMd,
                child: Center(child: CircularProgressIndicator()),
              );
            },
          );
    if (widget.onOpen == null) return content;
    return Semantics(
      button: true,
      child: InkWell(
        onTap: widget.onOpen,
        borderRadius: AppRadius.mdAll,
        child: content,
      ),
    );
  }

  Widget _row(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return ConstrainedBox(
      constraints: const BoxConstraints(minHeight: AppSizing.minTouchTarget),
      child: Row(
        children: <Widget>[
          Icon(
            widget.message.isImageAttachment
                ? Icons.image_outlined
                : Icons.insert_drive_file_outlined,
            color: theme.colorScheme.primary,
          ),
          const SizedBox(width: AppSpacing.xs),
          Flexible(
            child: Text(
              widget.name,
              style: theme.textTheme.bodyLarge?.copyWith(
                decoration: TextDecoration.underline,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Terms as the user reads them in a sentence: each in quotes, comma-separated (QC-5).
String quotedTerms(List<String> terms) =>
    terms.map((String t) => '"$t"').join(', ');

/// The one message that carries "Seen" (QC-6): the newest of [selfId]'s own messages the
/// other person has read, or null when none has been.
///
/// **One marker, not one per message.** Every message before a read one was read too, so
/// marking each would repeat the same fact down the whole thread. A newer message of the
/// user's that is not read yet keeps the marker where it is, which is the answer to "how
/// far have they got".
String? seenMarkerId(List<DirectMessage> messages, String selfId) {
  if (selfId.isEmpty) return null;
  for (final DirectMessage m in messages.reversed) {
    if (m.isRead && !m.isSystem && m.senderId == selfId) return m.id;
  }
  return null;
}

/// A message's text with its in-app links taken out, and those links in order (MQA-13).
///
/// Only links [appointmentLinkFrom] names (a signing page, a session lobby) are taken;
/// any other URL stays in the text as written. Blank lines left behind are collapsed, and
/// text that was nothing but a link comes back null.
@visibleForTesting
({String? text, List<(Uri, AppointmentLinkKind)> links}) inAppLinksOf(
  String? caption,
) {
  if (caption == null || caption.isEmpty) {
    return (text: caption, links: const <(Uri, AppointmentLinkKind)>[]);
  }
  final List<(Uri, AppointmentLinkKind)> links = <(Uri, AppointmentLinkKind)>[];
  final String text = caption.replaceAllMapped(RegExp(r'https?://\S+'), (
    Match match,
  ) {
    final String raw = match[0]!.replaceFirst(RegExp(r'[.,;:)]+$'), '');
    final Uri? uri = Uri.tryParse(raw);
    final AppointmentLink? target = uri == null
        ? null
        : appointmentLinkFrom(uri);
    if (uri == null || target == null) return match[0]!;
    links.add((uri, target.kind));
    return match[0]!.substring(raw.length);
  });
  if (links.isEmpty) return (text: caption, links: links);
  final String tidy = text
      .split('\n')
      .map((String line) => line.trimRight())
      .join('\n')
      .replaceAll(RegExp(r'\n{3,}'), '\n\n')
      .trim();
  return (text: tidy.isEmpty ? null : tidy, links: links);
}

/// A message bubble (VD-45): outgoing in the brand blue with white text, incoming in light
/// grey with dark text, and a system note as a clean white card with a hairline border.
class _BubbleSurface extends StatelessWidget {
  const _BubbleSurface({
    required this.isMine,
    required this.child,
    this.isSystem = false,
  });

  final bool isMine;
  final bool isSystem;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final Color background = isSystem
        ? AppPalette.white
        : (isMine ? messagesOutgoingBlue : messagesFieldFill);
    final Color foreground = isMine && !isSystem
        ? AppPalette.white
        : theme.colorScheme.onSurface;
    return Container(
      key: Key(
        isSystem
            ? 'qchat-bubble-system'
            : (isMine ? 'qchat-bubble-out' : 'qchat-bubble-in'),
      ),
      padding: const EdgeInsets.symmetric(horizontal: 15, vertical: 10),
      decoration: BoxDecoration(
        color: background,
        // Vencent (follow-up 2): 20px corners, with the corner nearest the sender's
        // side at 4px, as the mockup draws it.
        borderRadius: isSystem
            ? BorderRadius.circular(16)
            : BorderRadius.only(
                topLeft: const Radius.circular(20),
                topRight: const Radius.circular(20),
                bottomLeft: Radius.circular(isMine ? 20 : 4),
                bottomRight: Radius.circular(isMine ? 4 : 20),
              ),
        border: isSystem ? Border.all(color: messagesHairline) : null,
      ),
      child: DefaultTextStyle.merge(
        style: TextStyle(color: foreground),
        child: IconTheme.merge(
          data: IconThemeData(color: foreground),
          child: child,
        ),
      ),
    );
  }
}

/// Whether [next] starts a new time group: another Manila day, or more than an hour on.
bool chatGroupBreak(DateTime previous, DateTime next) {
  final DateTime a = PhFormats.toManila(previous);
  final DateTime b = PhFormats.toManila(next);
  if (a.year != b.year || a.month != b.month || a.day != b.day) return true;
  return next.difference(previous).abs() > const Duration(hours: 1);
}

/// The centred muted group header, "Today 3:17 PM" (VD-45).
class _DayHeader extends StatelessWidget {
  const _DayHeader({required this.at});

  final DateTime at;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final DateTime t = PhFormats.toManila(at);
    final DateTime n = PhFormats.toManila(DateTime.now());
    final int days = DateTime.utc(
      n.year,
      n.month,
      n.day,
    ).difference(DateTime.utc(t.year, t.month, t.day)).inDays;
    final String day = days <= 0
        ? l10n.requestsDateToday
        : days == 1
        ? l10n.enpApptsYesterday
        : days < 7
        ? DateFormat.EEEE('en').format(t)
        : PhFormats.date(at);
    return Padding(
      padding: const EdgeInsets.only(top: AppSpacing.xs, bottom: AppSpacing.sm),
      child: Center(
        child: Text(
          '$day ${PhFormats.time(at)}',
          key: const Key('qchat-day-header'),
          style: theme.textTheme.bodySmall?.copyWith(
            fontSize: 12,
            color: messagesMuted,
          ),
        ),
      ),
    );
  }
}

/// The circular initials avatar in the chat header.

/// Vencent (follow-up 2): the centred avatar and name open the other person's profile
/// when it can be opened (QC-7), replacing the info icon on the right. The key stays
/// qchat-thread-profile, and it is drawn only when the profile is openable.
class _ProfileHeaderButton extends StatelessWidget {
  const _ProfileHeaderButton({
    required this.onTap,
    required this.label,
    required this.child,
  });

  final VoidCallback? onTap;
  final String label;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    if (onTap == null) return child;
    return Semantics(
      button: true,
      label: label,
      onTap: onTap,
      child: Tooltip(
        message: label,
        child: InkWell(
          key: const Key('qchat-thread-profile'),
          borderRadius: AppRadius.mdAll,
          onTap: onTap,
          child: child,
        ),
      ),
    );
  }
}
