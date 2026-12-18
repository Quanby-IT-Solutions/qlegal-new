import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import 'package:mobile/core/theme/app_colors.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/home/presentation/widgets/directory_cards.dart'
    show BlankProfilePainter, DirectoryPhotoFill;
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/messages/presentation/qchat_strings.dart';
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
    this.showBack = true,
    this.compactGutters = false,
    this.stripContacts = const <MessagesStripContact>[],
  });

  /// VD-26: QChat is a tab, so its list draws no Back when nothing is under it.
  final bool showBack;

  /// ENP (R-14): 16 dp gutters. Client keeps [AppLayout.pageGutter].
  final bool compactGutters;

  /// VD-45: the contacts strip under the search. Empty draws no strip.
  final List<MessagesStripContact> stripContacts;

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

  final TextEditingController _search = TextEditingController();

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  void _clearFilters() {
    _search.clear();
    setState(() {
      _query = '';
      _archivedOnly = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final List<DmConversation> visible = _visible;
    final List<DmConversation> all = widget.conversations;
    final VoidCallback? onNewMessage = widget.onNewMessage;
    final String? selfId = widget.selfId;
    final bool showBack = widget.showBack;
    final double gutter = widget.compactGutters
        ? AppLayout.compactPageGutter
        : AppLayout.pageGutter;
    final bool archivedAvailable = all.any((DmConversation c) => c.isArchived);

    return QAnalyticsStep(
      flow: 'messages',
      step: 'conversation_list',
      index: 1,
      count: 1,
      child: Material(
        color: AppPalette.white,
        child: SafeArea(
          bottom: false,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              // VD-45: one clean row, as the reference draws it: the search field and the
              // compose icon beside it. No title, logo, scanner or bell.
              Padding(
                padding: EdgeInsets.fromLTRB(
                  gutter,
                  AppSpacing.xs,
                  gutter,
                  AppSpacing.xs,
                ),
                child: Row(
                  children: <Widget>[
                    if (showBack)
                      QBackControl(
                        label: l10n.commonBack,
                        onPressed: widget.onBack,
                        showLabel: false,
                      ),
                    Expanded(child: _searchField(context)),
                    if (onNewMessage != null) ...<Widget>[
                      const SizedBox(width: AppSpacing.xxs),
                      Semantics(
                        button: true,
                        label: l10n.msgNewMessage,
                        excludeSemantics: true,
                        onTap: onNewMessage,
                        child: Tooltip(
                          message: l10n.msgNewMessage,
                          child: Material(
                            key: const Key('qchat-new-message'),
                            color: messagesFieldFill,
                            shape: const CircleBorder(),
                            child: InkWell(
                              customBorder: const CircleBorder(),
                              onTap: onNewMessage,
                              child: SizedBox.square(
                                dimension: AppSizing.minTouchTarget,
                                child: Icon(
                                  Icons.edit_square,
                                  size: 24,
                                  color: theme.colorScheme.onSurface,
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              if (widget.stripContacts.isNotEmpty)
                _ContactsStrip(contacts: widget.stripContacts),
              const Divider(
                key: Key('qchat-top-divider'),
                height: 1,
                thickness: 1,
                color: messagesHairline,
              ),
              Expanded(
                child: QRefreshable(
                  onRefresh: widget.onRefresh ?? () async {},
                  child: ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: AppLayout.behindBottomBar(
                      context,
                      const EdgeInsets.symmetric(vertical: AppSpacing.xs),
                    ),
                    scrollCacheExtent: QRefreshable.unboundedCacheExtent,
                    addSemanticIndexes: false,
                    children: <Widget>[
                      if (archivedAvailable || _archivedOnly)
                        Padding(
                          padding: EdgeInsets.fromLTRB(
                            gutter,
                            AppSpacing.xs,
                            gutter,
                            AppSpacing.xs,
                          ),
                          child: Align(
                            alignment: Alignment.centerLeft,
                            child: SegmentedButton<bool>(
                              key: const Key('qchat-segments'),
                              showSelectedIcon: false,
                              segments: <ButtonSegment<bool>>[
                                ButtonSegment<bool>(
                                  value: false,
                                  label: Text(QChatStrings.segmentAll(l10n)),
                                ),
                                ButtonSegment<bool>(
                                  value: true,
                                  label: Text(
                                    QChatStrings.segmentArchived(l10n),
                                  ),
                                ),
                              ],
                              selected: <bool>{_archivedOnly},
                              onSelectionChanged: (Set<bool> s) =>
                                  setState(() => _archivedOnly = s.first),
                            ),
                          ),
                        ),
                      if (all.isEmpty)
                        Padding(
                          padding: EdgeInsets.all(gutter),
                          child: QGuidanceSlot(
                            title: l10n.msgEmptyTitle,
                            message: l10n.msgEmptyBody,
                          ),
                        )
                      else if (visible.isEmpty)
                        Padding(
                          padding: EdgeInsets.all(gutter),
                          child: QGuidanceSlot(
                            key: const Key('qchat-no-match'),
                            message: _archivedOnly && _query.trim().isEmpty
                                ? QChatStrings.noArchived(l10n)
                                : QChatStrings.noMatch(l10n),
                            action: QButton.secondary(
                              label: QChatStrings.clearFilters(l10n),
                              onPressed: () async => _clearFilters(),
                            ),
                          ),
                        )
                      else
                        for (final DmConversation conversation in visible)
                          _ConversationRow(
                            conversation: conversation,
                            selfId: selfId,
                            gutter: gutter,
                            onOpen: () => widget.onOpen(conversation),
                          ),
                      const SizedBox(height: AppSpacing.xl),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _searchField(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final BorderRadius radius = BorderRadius.circular(AppRadius.pill);
    return SizedBox(
      height: AppSizing.minTouchTarget,
      child: ValueListenableBuilder<TextEditingValue>(
        valueListenable: _search,
        builder: (BuildContext context, TextEditingValue value, _) => TextField(
          key: const Key('q-search-field'),
          controller: _search,
          onChanged: (String v) => setState(() => _query = v),
          textInputAction: TextInputAction.search,
          style: theme.textTheme.bodyLarge,
          decoration: InputDecoration(
            hintText: context.l10n.clientFilterSearch,
            hintStyle: theme.textTheme.bodyLarge?.copyWith(
              color: messagesMuted,
            ),
            filled: true,
            fillColor: messagesFieldFill,
            prefixIcon: const Icon(Icons.search, color: messagesMuted),
            suffixIcon: value.text.isEmpty
                ? null
                : IconButton(
                    key: const Key('qchat-search-clear'),
                    tooltip: context.l10n.clientFilterClear,
                    icon: const Icon(Icons.close, color: messagesMuted),
                    onPressed: () {
                      _search.clear();
                      setState(() => _query = '');
                    },
                  ),
            contentPadding: EdgeInsets.zero,
            border: OutlineInputBorder(
              borderRadius: radius,
              borderSide: BorderSide.none,
            ),
            enabledBorder: OutlineInputBorder(
              borderRadius: radius,
              borderSide: BorderSide.none,
            ),
            focusedBorder: OutlineInputBorder(
              borderRadius: radius,
              borderSide: BorderSide(
                color: theme.colorScheme.primary,
                width: AppSizing.borderWidthSelected,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// The horizontal contacts strip under the search (VD-45), Messenger-style: a circular
/// initials avatar with a short centred label under it. No online dot: QChat has no
/// presence data, and a dot that is always green would be made up.
class _ContactsStrip extends StatelessWidget {
  const _ContactsStrip({required this.contacts});

  final List<MessagesStripContact> contacts;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return SizedBox(
      key: const Key('qchat-contacts-strip'),
      height:
          72 +
          MediaQuery.textScalerOf(context).scale(12) * 1.15 +
          AppSpacing.xs * 2,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.md,
          vertical: AppSpacing.xs,
        ),
        itemCount: contacts.length,
        separatorBuilder: (BuildContext _, int _) =>
            const SizedBox(width: AppSpacing.sm),
        itemBuilder: (BuildContext context, int index) {
          final MessagesStripContact c = contacts[index];
          final Widget tile = SizedBox(
            width: 84,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                // Vencent (follow-up 2): a green dot at the bottom-right of every
                // strip avatar. QChat has no presence data, so it is always drawn.
                Stack(
                  clipBehavior: Clip.none,
                  children: <Widget>[
                    const MessagesPlaceholderAvatar(size: 56),
                    Positioned(
                      right: 0,
                      bottom: 0,
                      child: Container(
                        key: Key('qchat-strip-online-${c.key}'),
                        width: 14,
                        height: 14,
                        decoration: BoxDecoration(
                          color: const Color(0xFF22C55E),
                          shape: BoxShape.circle,
                          border: Border.all(color: AppPalette.white, width: 2),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.xxs),
                Text(
                  c.label,
                  key: Key('qchat-strip-${c.key}'),
                  textAlign: TextAlign.center,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.bodySmall?.copyWith(
                    fontSize: 12,
                    height: 1.15,
                    color: theme.colorScheme.onSurface,
                  ),
                ),
              ],
            ),
          );
          if (c.onTap == null) {
            return Semantics(
              label: c.label,
              excludeSemantics: true,
              child: tile,
            );
          }
          return Semantics(
            button: true,
            label: c.label,
            excludeSemantics: true,
            onTap: c.onTap,
            child: InkWell(
              borderRadius: AppRadius.mdAll,
              onTap: c.onTap,
              child: tile,
            ),
          );
        },
      ),
    );
  }
}

/// A circular avatar with the person's initials on a soft brand tint.
/// The avatar for a QChat contact (VD-45 follow-up, Vencent): QChat sends no profile
/// pictures, so this is always the ENP no-photo placeholder from the directory (the
/// #DCE6FA background with the #F7F9FD person figure), clipped to a circle. No text
/// initials.
class MessagesPlaceholderAvatar extends StatelessWidget {
  const MessagesPlaceholderAvatar({
    super.key,
    required this.size,
    this.photoUrl,
  });

  final double size;

  /// A real profile photo, when there is one; it fills the circle. Null, empty or a
  /// failed load draws the no-photo placeholder.
  final String? photoUrl;

  @override
  Widget build(BuildContext context) {
    const Widget placeholder = CustomPaint(
      key: Key('qchat-avatar-placeholder'),
      painter: BlankProfilePainter(),
      child: SizedBox.expand(),
    );
    final String? url = DirectoryPhotoFill.resolve(photoUrl);
    return ExcludeSemantics(
      child: ClipOval(
        child: SizedBox.square(
          dimension: size,
          child: url == null
              ? placeholder
              : Image.network(
                  url,
                  key: const Key('qchat-avatar-photo'),
                  fit: BoxFit.cover,
                  errorBuilder: (_, _, _) => placeholder,
                ),
        ),
      ),
    );
  }
}

/// One person in the horizontal contacts strip under the Messages search (VD-45).
///
/// Built by the route from real data only: the support contacts the server lists for this
/// user, and the other party of each conversation. [onTap] is null when the app has no real
/// thread or contact to open for this person, and the tile is then drawn but not tappable.
class MessagesStripContact {
  const MessagesStripContact({
    required this.key,
    required this.label,
    this.onTap,
  });

  /// Stable identity for keys: the desk key for a support desk, else the peer id.
  final String key;
  final String label;
  final VoidCallback? onTap;
}

/// The one-line label under a person's avatar in the contacts strip: their first given
/// name, skipping honourifics ("Atty. Maria Santos" is "Maria").
String messagesStripFirstName(String name) {
  const Set<String> honorifics = <String>{
    'atty',
    'atty.',
    'attorney',
    'dr',
    'dr.',
    'mr',
    'mr.',
    'ms',
    'ms.',
    'mrs',
    'mrs.',
    'engr',
    'engr.',
  };
  final List<String> words = name
      .trim()
      .split(RegExp(r'\s+'))
      .where((String w) => w.isNotEmpty)
      .toList();
  for (final String w in words) {
    if (!honorifics.contains(w.toLowerCase())) return w;
  }
  return name.trim();
}

/// The support desks the strip leads with, in the order asked for (VD-45).
///
/// Matched on the names the server gives support contacts (`support-peer-display.ts`):
/// "QLegal Tech Team", "QLegal Accounting", "QLegal Sales" and, for the ENA / notarial
/// admin, "Electronic Notarial Admin".
const List<(String, String, List<String>)> messagesStripDesks =
    <(String, String, List<String>)>[
      ('tech', 'Tech Team', <String>['qlegal tech team']),
      ('accounting', 'Accounting', <String>['qlegal accounting']),
      ('sales', 'Sales', <String>['qlegal sales']),
      (
        'ena',
        'ENA',
        <String>[
          'ena',
          'electronic notarial admin',
          'electronic notary administrator',
        ],
      ),
    ];

/// Which leading desk [name] is, or null for anyone else.
String? messagesStripDeskFor(String? name) {
  final String n = (name ?? '').trim().toLowerCase();
  if (n.isEmpty) return null;
  for (final (String key, String _, List<String> names) in messagesStripDesks) {
    if (names.contains(n)) return key;
  }
  return null;
}

/// The list stamp, as short as the reference draws it: the time today, the weekday within
/// the past week, otherwise the date.
String messagesListStamp(DateTime at, {DateTime? now}) {
  final DateTime t = PhFormats.toManila(at);
  final DateTime n = PhFormats.toManila(now ?? DateTime.now());
  final DateTime day = DateTime.utc(t.year, t.month, t.day);
  final DateTime today = DateTime.utc(n.year, n.month, n.day);
  final int days = today.difference(day).inDays;
  if (days <= 0) return PhFormats.time(at);
  if (days < 7) return DateFormat.EEEE('en').format(t);
  return PhFormats.date(at);
}

/// Whether a preview names a file rather than words, so the row can mark it with a small
/// attachment icon. The list only has the preview text, so this reads the text.
bool messagesPreviewIsAttachment(String preview) {
  final String p = preview.trim();
  if (p == DirectMessage.sharedFilePlaceholder) return true;
  return RegExp(
    r'^[\w.\- ()\[\]]+\.(png|jpe?g|gif|webp|bmp|pdf|docx?|xlsx?|txt|heic)$',
    caseSensitive: false,
  ).hasMatch(p);
}

/// The light grey fill of the search field, incoming bubbles and the composer pill.
const Color messagesFieldFill = Color(0xFFF1F3F6);

/// Hairline under the top bar and the chat header.
const Color messagesHairline = Color(0xFFE5E7EB);

/// Muted grey for previews, stamps and placeholders.
const Color messagesMuted = Color(0xFF6B7280);

String _friendlyChatPreview(
  String? raw, {
  required String fallback,
  required String attachmentLabel,
}) {
  final String preview = raw?.trim() ?? '';
  if (preview.isEmpty) return fallback;
  // ENP-004: replace the *whole* UUID(+suffix) / bare-hex token, not a tail segment.
  final String cleaned = enpRedactRawIdsInText(
    preview,
    attachmentLabel: attachmentLabel,
  );
  // Whole preview is still a lone raw id (no surrounding copy).
  if (enpLooksLikeRawFileId(cleaned)) {
    return enpFriendlyDocumentLabel(cleaned, fallback: attachmentLabel);
  }
  return cleaned;
}

class _ConversationRow extends StatelessWidget {
  const _ConversationRow({
    required this.conversation,
    required this.selfId,
    required this.onOpen,
    required this.gutter,
  });

  final DmConversation conversation;
  final String? selfId;
  final VoidCallback onOpen;
  final double gutter;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final bool unread = conversation.hasUnread;
    final String peer =
        conversation.peerNameFor(selfId) ?? l10n.notMessageFromUnknown;
    // Masked (MQA-7 F1): a notarized document's message carries its PDF password.
    // N-09: never show a raw file-object id as the list preview.
    final String preview = _friendlyChatPreview(
      conversation.safePreview,
      fallback: l10n.msgNoPreview,
      attachmentLabel: l10n.enpApptsDocument,
    );
    final String? stamp = conversation.lastMessageAt == null
        ? null
        : messagesListStamp(conversation.lastMessageAt!);
    final bool attachment = messagesPreviewIsAttachment(preview);

    // One node per row, the unread state **in words** (SF-07, SF-30).
    final String announcement = QSemantics.spoken(<String>[
      peer,
      if (unread) l10n.msgUnreadBadge(conversation.unreadCount),
      preview,
      ?stamp,
    ]);

    final TextStyle? nameStyle = theme.textTheme.titleMedium?.copyWith(
      fontSize: 16,
      fontWeight: unread ? FontWeight.w700 : FontWeight.w600,
      color: theme.colorScheme.onSurface,
    );
    final TextStyle? previewStyle = theme.textTheme.bodyMedium?.copyWith(
      fontWeight: unread ? FontWeight.w600 : FontWeight.w400,
      color: unread ? theme.colorScheme.onSurface : messagesMuted,
    );

    // VD-45: a flat white row, no card, no divider.
    return Semantics(
      key: Key('qchat-row-${conversation.id}'),
      button: true,
      label: announcement,
      excludeSemantics: true,
      onTap: onOpen,
      child: InkWell(
        onTap: onOpen,
        child: Padding(
          padding: EdgeInsets.symmetric(horizontal: gutter, vertical: 12),
          child: Row(
            children: <Widget>[
              MessagesPlaceholderAvatar(size: 48),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Row(
                      children: <Widget>[
                        // Vencent: the name is always one row, cut with an ellipsis.
                        Flexible(
                          child: Text(
                            peer,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: nameStyle,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 2),
                    Row(
                      children: <Widget>[
                        if (attachment) ...<Widget>[
                          Icon(
                            Icons.attach_file,
                            size: 14,
                            color: previewStyle?.color,
                          ),
                          const SizedBox(width: 2),
                        ],
                        Expanded(
                          // Vencent: the preview is always one row, cut with an ellipsis.
                          child: Text(
                            preview,
                            key: const Key('qchat-row-preview'),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: previewStyle,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(width: AppSpacing.xs),
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  if (stamp != null)
                    Text(
                      stamp,
                      style: theme.textTheme.bodySmall?.copyWith(
                        fontSize: 12,
                        color: messagesMuted,
                      ),
                    ),
                  if (unread) ...<Widget>[
                    const SizedBox(height: AppSpacing.xxs),
                    Container(
                      key: const Key('qchat-unread-dot'),
                      constraints: const BoxConstraints(
                        minWidth: 20,
                        minHeight: 20,
                      ),
                      padding: const EdgeInsets.symmetric(horizontal: 6),
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: theme.colorScheme.primary,
                        borderRadius: BorderRadius.circular(AppRadius.pill),
                      ),
                      child: Text(
                        '${conversation.unreadCount}',
                        style: theme.textTheme.labelSmall?.copyWith(
                          color: AppPalette.white,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Vencent's outgoing bubble and Send blue for the conversation (#1E5BD8).
const Color messagesOutgoingBlue = Color(0xFF1E5BD8);
