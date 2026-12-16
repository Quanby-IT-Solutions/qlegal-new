import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/messages/presentation/qchat_strings.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';
import 'package:mobile/features/messages/presentation/widgets/peer_profile_sheet.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Mobile's Messages surface (`WN-260`) — web's `/messages`, on a phone.
///
/// **The conversation used to be a state of the Help screen.** A notification about a
/// message opened Help, so a notary writing to a client about their own deed arrived
/// filed beside the hotline and the FAQ, and the only way back into the thread was a Chat
/// control that opens a conversation with *the first available support peer* — which need
/// not be the person who wrote. Web has had a Messages page all along; this is the same
/// destination at the same address.
///
/// The list only. Opening one is the caller's, and the thread it opens is
/// `SupportChatScreen` — the same widget Help already uses, because two chat surfaces
/// would be two places for a message to look different.
class MessagesScreen extends StatefulWidget {
  const MessagesScreen({
    super.key,
    required this.conversations,
    required this.selfId,
    required this.onOpen,
    required this.onBack,
    this.onRefresh,
    this.onNewMessage,
    this.onMarkAllRead,
    this.showBack = true,
    this.compactGutters = false,
  });

  /// VD-26: QChat is a tab, so its list draws no Back when nothing is under it.
  final bool showBack;

  /// ENP (R-14): 16 dp gutters. Client keeps [AppLayout.pageGutter].
  final bool compactGutters;

  /// Newest activity first, as the client sorts them.
  final List<DmConversation> conversations;

  /// Whose view this is, so the row names the *other* party (web's `getPeerName`).
  final String? selfId;

  final void Function(DmConversation conversation) onOpen;
  final VoidCallback onBack;

  /// Pull to refresh. Null where the caller has nothing to re-read.
  final Future<void> Function()? onRefresh;

  /// Starts a conversation with someone new (QC-1). Null draws no control.
  final VoidCallback? onNewMessage;

  /// ENP moved-not-removed: Mark all read from the header ⋯ (All + Archived).
  final VoidCallback? onMarkAllRead;

  @override
  State<MessagesScreen> createState() => _MessagesScreenState();
}

class _MessagesScreenState extends State<MessagesScreen> {
  AppL10n get l10n => context.l10n;

  String _query = '';

  /// False = All (non-archived); true = Archived. Matches web's All / Archived segment.
  bool _archivedOnly = false;

  List<DmConversation> get _visible {
    final String q = _query.trim().toLowerCase();
    return widget.conversations.where((DmConversation c) {
      // Web: All hides archived for Superadmin; Archived shows only archived threads.
      if (_archivedOnly ? !c.isArchived : c.isArchived) return false;
      if (q.isEmpty) return true;
      final String peer = (c.peerNameFor(widget.selfId) ?? '').toLowerCase();
      return peer.contains(q) ||
          (c.safePreview ?? '').toLowerCase().contains(q);
    }).toList();
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final List<DmConversation> visible = _visible;
    final List<DmConversation> all = widget.conversations;
    final VoidCallback onBack = widget.onBack;
    final VoidCallback? onNewMessage = widget.onNewMessage;
    final String? selfId = widget.selfId;
    final bool showBack = widget.showBack;
    // ENP chrome only when route sets compactGutters (isEnp). Client showBack
    // must keep QBackControl + headline title + body New message (5116cc6ad).
    final bool enpChrome = widget.compactGutters;
    final bool enpPushedHeader =
        showBack && enpChrome && onNewMessage != null;
    final bool hasUnread = all.any((DmConversation c) => c.hasUnread);
    final VoidCallback? onMarkAllRead = widget.onMarkAllRead;

    return QAnalyticsStep(
      flow: 'messages',
      step: 'conversation_list',
      index: 1,
      count: 1,
      child: Material(
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: QRefreshable(
            onRefresh: widget.onRefresh ?? () async {},
            // A `ListView`, never a `SingleChildScrollView` — see `QRefreshable`'s doc
            // comment for why (the iOS refresh-jitter fix).
            child: ListView(
              // Always scrollable, or a short list cannot be pulled.
              physics: const AlwaysScrollableScrollPhysics(),
              padding: AppLayout.behindBottomBar(
                context,
                EdgeInsets.symmetric(
                  // R-14: ENP uses 16 dp; client unchanged at pageGutter.
                  horizontal: widget.compactGutters
                      ? AppLayout.compactPageGutter
                      : AppLayout.pageGutter,
                  vertical: AppSpacing.xl,
                ),
              ),
              // See `QRefreshable.unboundedCacheExtent` — without it a control below the
              // fold can drop out of the semantics tree (SF-03).
              scrollCacheExtent: QRefreshable.unboundedCacheExtent,
              // One opaque page child, not an itemised list — see `QRefreshable`'s doc
              // comment for what leaving indexing on does to the semantics tree.
              addSemanticIndexes: false,
              children: <Widget>[
                QReadableWidth(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      if (showBack && enpChrome) ...<Widget>[
                        QPageHeader.pushed(
                          title: l10n.msgTitle,
                          onBack: onBack,
                          trailing: enpPushedHeader
                              ? Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: <Widget>[
                                    if (onMarkAllRead != null)
                                      QHeaderOverflowButton(
                                        key: const Key('qchat-header-more'),
                                        tooltip: l10n.enpNbMenuTooltip,
                                        onSelected: (String value) {
                                          if (value == 'mark_all') {
                                            onMarkAllRead();
                                          }
                                        },
                                        itemBuilder: (BuildContext _) =>
                                            <PopupMenuEntry<String>>[
                                          PopupMenuItem<String>(
                                            value: 'mark_all',
                                            enabled: hasUnread,
                                            child: Text(l10n.enpPagesMarkAllRead),
                                          ),
                                        ],
                                      ),
                                    QHeaderIconButton(
                                      icon: Icons.edit_outlined,
                                      tooltip: l10n.enpChatNewMessageTooltip,
                                      onPressed: onNewMessage,
                                    ),
                                  ],
                                )
                              : null,
                        ),
                        const SizedBox(height: AppSpacing.md),
                      ] else ...<Widget>[
                        if (showBack) ...<Widget>[
                          QBackControl(
                            label: l10n.commonBack,
                            onPressed: onBack,
                          ),
                          const SizedBox(height: AppSpacing.xs),
                        ],
                        Semantics(
                          header: true,
                          child: Text(
                            l10n.msgTitle,
                            style: theme.textTheme.headlineMedium,
                          ),
                        ),
                        const SizedBox(height: AppSpacing.md),
                      ],
                      if (onNewMessage != null && !enpPushedHeader) ...<Widget>[
                        QButton.secondary(
                          label: l10n.msgNewMessage,
                          icon: Icons.edit_outlined,
                          onPressed: onNewMessage,
                          analyticsAction: 'new_message_opened',
                        ),
                        const SizedBox(height: AppSpacing.md),
                      ],

                      if (all.isNotEmpty) ...<Widget>[
                        QSearchFilterBar(
                          hint: QChatStrings.searchHint(l10n),
                          onChanged: (String v) => setState(() => _query = v),
                        ),
                        const SizedBox(height: AppSpacing.xs),
                        SegmentedButton<bool>(
                          key: const Key('qchat-segments'),
                          showSelectedIcon: false,
                          segments: <ButtonSegment<bool>>[
                            ButtonSegment<bool>(
                              value: false,
                              label: Text(QChatStrings.segmentAll(l10n)),
                            ),
                            ButtonSegment<bool>(
                              value: true,
                              label: Text(QChatStrings.segmentArchived(l10n)),
                            ),
                          ],
                          selected: <bool>{_archivedOnly},
                          onSelectionChanged: (Set<bool> s) =>
                              setState(() => _archivedOnly = s.first),
                        ),
                        const SizedBox(height: AppSpacing.sm),
                      ],

                      if (all.isEmpty)
                        QGuidanceSlot(
                          title: l10n.msgEmptyTitle,
                          message: l10n.msgEmptyBody,
                        )
                      else if (visible.isEmpty)
                        QGuidanceSlot(
                          key: const Key('qchat-no-match'),
                          message: _archivedOnly && _query.trim().isEmpty
                              ? QChatStrings.noArchived(l10n)
                              : QChatStrings.noMatch(l10n),
                          action: QButton.secondary(
                            label: QChatStrings.clearFilters(l10n),
                            onPressed: () async => setState(() {
                              _query = '';
                              _archivedOnly = false;
                            }),
                          ),
                        )
                      else
                        for (final DmConversation conversation in visible)
                          Padding(
                            padding: const EdgeInsets.only(
                              bottom: AppSpacing.xs,
                            ),
                            child: _ConversationRow(
                              conversation: conversation,
                              selfId: selfId,
                              onOpen: () => widget.onOpen(conversation),
                            ),
                          ),
                      const SizedBox(height: AppSpacing.xl),
                    ],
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

String _friendlyChatPreview(
  String? raw, {
  required String fallback,
  required String attachmentLabel,
}) {
  final String preview = raw?.trim() ?? '';
  if (preview.isEmpty) return fallback;

  String shortLabel(String token) {
    final String id = token
        .replaceAll(RegExp(r'\.(pdf|docx?)$', caseSensitive: false), '')
        .replaceAll(RegExp(r'[\s\-_]'), '');
    if (id.isEmpty) return attachmentLabel;
    final String short = id.length <= 6 ? id : id.substring(id.length - 6);
    return '$attachmentLabel · $short';
  }

  // ENP-004: redact UUID / long-hex tokens *inside* a longer QChat preview
  // (e.g. "Notarized document ready <uuid> Notarization mode: …").
  String cleaned = preview.replaceAllMapped(
    RegExp(
      r'\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-'
      r'[0-9a-fA-F]{4}-[0-9a-fA-F]{12}(?:\.(?:pdf|docx?))?\b',
      caseSensitive: false,
    ),
    (Match m) => shortLabel(m.group(0)!),
  );
  cleaned = cleaned.replaceAllMapped(
    RegExp(r'\b[0-9a-fA-F]{20,}(?:\.(?:pdf|docx?))?\b', caseSensitive: false),
    (Match m) => shortLabel(m.group(0)!),
  );

  final String stripped = cleaned
      .replaceAll(RegExp(r'\.(pdf|docx?)$', caseSensitive: false), '')
      .trim();
  final String hex = stripped.replaceAll(RegExp(r'[\s\-_]'), '');
  if (hex.length >= 20 && RegExp(r'^[0-9a-fA-F]+$').hasMatch(hex)) {
    return shortLabel(cleaned);
  }
  return cleaned;
}

class _ConversationRow extends StatelessWidget {
  const _ConversationRow({
    required this.conversation,
    required this.selfId,
    required this.onOpen,
  });

  final DmConversation conversation;
  final String? selfId;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final bool unread = conversation.hasUnread;
    final bool verified = conversation.peerVerifiedFor(selfId);
    final String peer =
        conversation.peerNameFor(selfId) ?? l10n.notMessageFromUnknown;
    // Masked (MQA-7 F1): a notarized document's message carries its PDF password.
    // N-09: never show a raw file-object id as the list preview.
    final String preview = _friendlyChatPreview(
      conversation.safePreview,
      fallback: l10n.msgNoPreview,
      // ENP-004: Document · last6 (same short-title style as appointments).
      attachmentLabel: l10n.enpApptsDocument,
    );
    final String? stamp = conversation.lastMessageAt == null
        ? null
        : PhFormats.dateTime(conversation.lastMessageAt!);

    // One node per row, the unread state **in words**: a count drawn as a badge is a
    // second visual channel and reaches no screen reader (SF-07, SF-30).
    final String announcement = QSemantics.spoken(<String>[
      peer,
      if (verified) l10n.msgPeerVerified,
      if (unread) l10n.msgUnreadBadge(conversation.unreadCount),
      preview,
      ?stamp,
    ]);

    // At large text the badge cannot share the row with the name and preview without
    // squeezing them to a few letters a line, so it moves under them and the text
    // gets the full width (SF-03).
    final bool stacked = MediaQuery.textScalerOf(context).scale(1) > 1.3;
    final Widget? badge = unread
        ? QStatusBadge(
            label: l10n.msgUnreadBadge(conversation.unreadCount),
            tone: QStatusTone.inProgress,
            // The tone's rotating arrows read as "loading" (MQA, 2026-10-30); unread
            // mail is not something in progress.
            icon: Icons.mark_chat_unread_outlined,
            wordSafe: true,
          )
        : null;

    return QSoftCard(
      onTap: onOpen,
      semanticLabel: announcement,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          ExcludeSemantics(
            child: Container(
              width: AppSizing.minTouchTarget,
              height: AppSizing.minTouchTarget,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: theme.colorScheme.surfaceContainerLowest,
                borderRadius: AppRadius.mdAll,
              ),
              child: Stack(
                clipBehavior: Clip.none,
                children: <Widget>[
                  Icon(
                    Icons.chat_bubble_outline,
                    color: theme.colorScheme.primary,
                  ),
                  if (unread)
                    Positioned(
                      key: const Key('qchat-unread-dot'),
                      right: -2,
                      top: -2,
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          color: theme.colorScheme.primary,
                          shape: BoxShape.circle,
                          border: Border.all(
                            color: theme.colorScheme.surfaceContainerLowest,
                            width: 1.5,
                          ),
                        ),
                        child: const SizedBox.square(dimension: 10),
                      ),
                    ),
                ],
              ),
            ),
          ),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                QWordSafeText(
                  peer,
                  style: theme.textTheme.titleMedium?.copyWith(
                    fontWeight: unread ? FontWeight.w700 : FontWeight.w600,
                  ),
                ),
                if (verified) ...<Widget>[
                  const SizedBox(height: AppSpacing.xxs),
                  const PeerVerifiedBadge(),
                ],
                const SizedBox(height: AppSpacing.xxs),
                // **The preview belongs here and not in a notification.** On this screen
                // the reader has already opened Messages; on a lock screen they have not,
                // which is the whole of FR-NOT-06's argument and why the card withholds it.
                // **Reading size, wrapped** (MQA-13 Q). Previews are server messages
                // that carry file names; with no floor the word-safe text shrank the
                // whole preview until one identifier fit (about 11 pt on an iPhone SE,
                // `1106-81`). An identifier that needs more than a small reduction now
                // wraps at the size the user chose, and four lines are enough to
                // recognise a conversation.
                QWordSafeText(
                  preview,
                  style: theme.textTheme.bodyMedium,
                  minScale: 0.85,
                  maxLines: 4,
                ),
                if (stamp != null) ...<Widget>[
                  const SizedBox(height: AppSpacing.xxs),
                  QWordSafeText(
                    stamp,
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ],
                if (stacked && badge != null) ...<Widget>[
                  const SizedBox(height: AppSpacing.xs),
                  badge,
                ],
              ],
            ),
          ),
          if (!stacked && badge != null) ...<Widget>[
            const SizedBox(width: AppSpacing.xs),
            badge,
          ],
        ],
      ),
    );
  }
}
