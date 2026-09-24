import 'dart:async';

import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/help/data/support_messages.dart';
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
    this.onOpenLink,
  });

  final List<DirectMessage> messages;

  /// Whose messages line up on the right. Empty when unknown, in which case everything
  /// reads as incoming — which is the safer way to be wrong: a reply mistaken for your own
  /// words is worse than your own words mistaken for a reply.
  final String selfId;

  final void Function(String body) onSend;
  final VoidCallback onBack;
  final bool isSending;
  final bool hasFailed;

  /// Who the conversation is with (`WN-266`).
  ///
  /// **The screen never said.** It was headed "Message us" whoever was at the other end —
  /// support, or the notary writing about your own deed — above a thread and a box to type
  /// in. A person cannot judge what to write, or whether to trust what they are reading,
  /// without knowing who they are talking to; web's thread has carried the peer's name and
  /// initials in its header all along.
  ///
  /// Null where the app genuinely does not know yet, which keeps the generic heading
  /// rather than inventing an attribution.
  final String? peerName;

  /// Opens a web link a message carries (`WN-271`).
  ///
  /// **Because the server sends links as prose.** A signing request arrives as "Open this
  /// link to sign:" and a bare URL — composed for an email, where it is clickable. Here it
  /// was plain `Text`: not tappable, not selectable, so the one action the message exists
  /// to offer could not be taken on a phone.
  ///
  /// Null where the caller has no way to open one, which draws no control rather than one
  /// that would do nothing.
  final Future<bool> Function(Uri link)? onOpenLink;

  @override
  State<SupportChatScreen> createState() => _SupportChatScreenState();
}

class _SupportChatScreenState extends State<SupportChatScreen> {
  final TextEditingController _controller = TextEditingController();

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'help',
      step: 'support_chat',
      index: 1,
      count: 1,
      child: Material(
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          // **One scroll view, not a fixed column with a pinned composer.** At 310% the
          // composer alone is taller than the screen, and an `Expanded` list above it
          // cannot shrink far enough to make room — the whole page scrolls instead, which
          // is what NFR-LOC-01 asks for at every scale.
          child: SingleChildScrollView(
            padding: AppLayout.pagePadding,
            // DES-22 (`WN-242`).
            child: QReadableWidth(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  QBackControl(
                    label: l10n.commonBack,
                    onPressed: widget.onBack,
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  if (widget.peerName case final String peer?)
                    // Web's own header: initials beside the name. One semantic node, so a
                    // screen reader announces who this is rather than an unlabelled
                    // monogram followed by a name.
                    Semantics(
                      header: true,
                      label: peer,
                      excludeSemantics: true,
                      child: Row(
                        children: <Widget>[
                          Container(
                            height: AppSizing.minTouchTarget,
                            width: AppSizing.minTouchTarget,
                            alignment: Alignment.center,
                            decoration: BoxDecoration(
                              color: theme.colorScheme.primaryContainer,
                              shape: BoxShape.circle,
                            ),
                            child: Text(
                              QScreenHeader.initialsFrom(peer) ?? '',
                              style: theme.textTheme.labelMedium?.copyWith(
                                color: theme.colorScheme.primary,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                          const SizedBox(width: AppSpacing.sm),
                          Expanded(
                            child: Text(
                              peer,
                              style: theme.textTheme.headlineSmall,
                            ),
                          ),
                        ],
                      ),
                    )
                  else
                    Semantics(
                      header: true,
                      child: Text(
                        l10n.supChatTitle,
                        style: theme.textTheme.headlineMedium,
                      ),
                    ),
                  const SizedBox(height: AppSpacing.md),

                  if (widget.messages.isEmpty)
                    // Never an unexplained blank (FR-GEN-09): an empty thread invites the
                    // first message rather than looking broken.
                    Text(l10n.supChatEmpty, style: theme.textTheme.bodyLarge)
                  else
                    for (final DirectMessage message in widget.messages)
                      _Bubble(
                        message: message,
                        isMine:
                            widget.selfId.isNotEmpty &&
                            message.senderId == widget.selfId,
                        onOpenLink: widget.onOpenLink,
                      ),

                  const SizedBox(height: AppSpacing.md),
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
                  QTextField(
                    label: l10n.supChatField,
                    controller: _controller,
                    maxLines: 3,
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  // **`isLoading`, not a null `onPressed`.** Nulling the callback swapped the
                  // label by hand and left the button *disabled with no reason given*, which
                  // is the one thing `QButton` asserts against (SF-08) — so sending a support
                  // message threw on the very next build and put a red screen in front of
                  // someone who was already asking for help.
                  //
                  // The busy state exists for this: `_enabled` is false while it is set, so
                  // the double-submit this guarded against is still guarded, and the spinner
                  // and `loadingLabel` say so in words rather than by going grey.
                  QButton.primary(
                    label: l10n.supChatSend,
                    isLoading: widget.isSending,
                    loadingLabel: l10n.supChatSending,
                    onPressed: () {
                      final String body = _controller.text.trim();
                      if (body.isEmpty) return;
                      widget.onSend(body);
                      _controller.clear();
                    },
                    analyticsAction: 'support_message_sent',
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _Bubble extends StatefulWidget {
  const _Bubble({
    required this.message,
    required this.isMine,
    required this.onOpenLink,
  });

  final DirectMessage message;
  final bool isMine;
  final Future<bool> Function(Uri link)? onOpenLink;

  @override
  State<_Bubble> createState() => _BubbleState();
}

class _BubbleState extends State<_Bubble> {
  /// Set when the launcher declined, so the message names the alternative (SF-26).
  bool _failed = false;

  /// Hands the link to the platform, and says so when it will not go.
  Future<void> _open(Uri link) async {
    final bool opened = await widget.onOpenLink!(link);
    if (!mounted) return;
    setState(() => _failed = !opened);
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final DirectMessage message = widget.message;
    final String who = message.isSystem
        ? l10n.supChatNoteFrom
        : (widget.isMine ? l10n.reqReviewYou : message.senderName);
    // The message is shown exactly as sent — this only *adds* a way to act on it.
    final Uri? link = widget.onOpenLink == null
        ? null
        : firstLinkIn(message.content);

    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.sm),
      child: Align(
        alignment: widget.isMine ? Alignment.centerRight : Alignment.centerLeft,
        child: Semantics(
          // One node per message: who said it and what they said. Two fragments read
          // separately is how a screen-reader user loses track of who is speaking.
          label: '$who. ${message.content}',
          excludeSemantics: true,
          child: QCard(
            tone: widget.isMine ? QCardTone.tinted : QCardTone.surface,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(who, style: theme.textTheme.labelMedium),
                const SizedBox(height: AppSpacing.xxs),
                Text(message.content, style: theme.textTheme.bodyLarge),
                if (link != null) ...<Widget>[
                  const SizedBox(height: AppSpacing.sm),
                  QButton.secondary(
                    // **Named for what it does** (`WN-272`). A link naming an appointment
                    // opens that appointment in the app; anything else leaves for the
                    // browser, and a control that says "Open link" for both would
                    // describe neither.
                    label: signingAppointmentIdFrom(link) != null
                        ? l10n.supChatOpenSigning
                        : l10n.supChatOpenLink,
                    icon: signingAppointmentIdFrom(link) != null
                        ? Icons.draw_outlined
                        : Icons.open_in_new,
                    onPressed: () => unawaited(_open(link)),
                    analyticsAction: 'support_chat_open_link',
                  ),
                ],
                if (_failed) ...<Widget>[
                  const SizedBox(height: AppSpacing.xxs),
                  Semantics(
                    liveRegion: true,
                    child: Text(
                      l10n.supChatLinkFailed,
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: theme.colorScheme.error,
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}
