import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/data/session_runtime.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The in-session message panel (`WN-205`, FR-VID-05).
///
/// **The server, the client's data layer and the socket event all existed; nothing drew
/// them.** `GET/POST /sessions/{id}/messages` was implemented, `SessionRuntime.messages`
/// and `sendMessage` were written and had no caller, and `session:chat` was declared in
/// `LiveEvents` and never subscribed. So an ENP typed to a client who was never shown the
/// message and never told one had arrived — a silent one-way failure during a legal
/// proceeding, which is worse than the feature being visibly absent.
///
/// **A panel over the session rather than a route.** Navigating away would end the call
/// (`WN-201`), and a notarial act should not pause because someone asked a question.
class SessionChatPanel extends StatefulWidget {
  const SessionChatPanel({
    super.key,
    required this.messages,
    required this.onSend,
    required this.onClose,
    required this.selfUserId,
    this.isSending = false,
    this.failedToSend = false,
  });

  final List<SessionMessage> messages;

  /// Sends, and reports whether it went. The panel keeps the text on a false, because
  /// losing a sentence someone typed mid-notarisation is worse than the failed send.
  final Future<bool> Function(String body) onSend;

  final VoidCallback onClose;

  /// Which messages are the user's own. Compared by id rather than by name, because two
  /// people can share a name and a legal record must not attribute a line to the wrong one.
  final String selfUserId;

  final bool isSending;
  final bool failedToSend;

  @override
  State<SessionChatPanel> createState() => _SessionChatPanelState();
}

class _SessionChatPanelState extends State<SessionChatPanel> {
  final TextEditingController _draft = TextEditingController();
  final ScrollController _scroll = ScrollController();

  @override
  void dispose() {
    _draft.dispose();
    _scroll.dispose();
    super.dispose();
  }

  @override
  void didUpdateWidget(SessionChatPanel old) {
    super.didUpdateWidget(old);
    // A new message that arrives while the panel is open should be visible without the
    // user scrolling for it.
    if (widget.messages.length != old.messages.length) _toBottom();
  }

  void _toBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!_scroll.hasClients) return;
      _scroll.jumpTo(_scroll.position.maxScrollExtent);
    });
  }

  Future<void> _send() async {
    final String body = _draft.text.trim();
    if (body.isEmpty || widget.isSending) return;
    final bool sent = await widget.onSend(body);
    // Cleared only on success. A field emptied by a send that failed has thrown the
    // sentence away and told the user nothing.
    if (sent && mounted) _draft.clear();
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    return ColoredBox(
      color: theme.colorScheme.surface,
      child: SafeArea(
        child: Column(
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.symmetric(
                horizontal: AppSpacing.md,
                vertical: AppSpacing.sm,
              ),
              child: Row(
                children: <Widget>[
                  Expanded(
                    child: Row(
                      children: <Widget>[
                        const QIcon(QIcons.chat),
                        const SizedBox(width: AppSpacing.sm),
                        Expanded(
                          child: Text(
                            l10n.vidChatOpen,
                            style: theme.textTheme.titleMedium,
                          ),
                        ),
                      ],
                    ),
                  ),
                  QTapTarget(
                    child: IconButton(
                      onPressed: widget.onClose,
                      icon: const Icon(Icons.close),
                      tooltip: l10n.vidChatClose,
                    ),
                  ),
                ],
              ),
            ),
            Expanded(
              child: widget.messages.isEmpty
                  ? Center(
                      child: Padding(
                        padding: AppLayout.pagePadding,
                        child: Text(
                          l10n.vidChatEmpty,
                          textAlign: TextAlign.center,
                          style: theme.textTheme.bodyMedium,
                        ),
                      ),
                    )
                  : ListView.builder(
                      controller: _scroll,
                      padding: AppLayout.pagePadding,
                      itemCount: widget.messages.length,
                      itemBuilder: (BuildContext context, int i) => _Bubble(
                        message: widget.messages[i],
                        isMine:
                            widget.messages[i].senderId == widget.selfUserId,
                      ),
                    ),
            ),
            if (widget.failedToSend)
              Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: AppSpacing.md,
                  vertical: AppSpacing.xs,
                ),
                child: QStatusBadge(
                  label: l10n.vidChatFailed,
                  tone: QStatusTone.error,
                ),
              ),
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.md,
                0,
                AppSpacing.md,
                AppSpacing.md,
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: <Widget>[
                  Expanded(
                    child: TextField(
                      controller: _draft,
                      minLines: 1,
                      maxLines: 4,
                      textInputAction: TextInputAction.send,
                      onSubmitted: (_) => _send(),
                      decoration: InputDecoration(
                        labelText: l10n.vidChatHint,
                        border: const OutlineInputBorder(),
                      ),
                    ),
                  ),
                  const SizedBox(width: AppSpacing.sm),
                  QTapTarget(
                    // **Through `QSingleTap`, not only behind `isSending`.** That flag
                    // comes back from the parent on the *next* frame, so two taps inside
                    // one frame both passed it — and this posts into a legal record. The
                    // guard refuses the second in the same frame, which is the only thing
                    // that can; `isSending` still draws the state.
                    child: QSingleTap(
                      action: widget.isSending ? null : _send,
                      builder: (BuildContext context, VoidCallback? activate) =>
                          IconButton.filled(
                            // SF-08 — disabled while a send is in flight, so a second
                            // tap does not post the same sentence twice.
                            onPressed: activate,
                            icon: const Icon(Icons.send),
                            tooltip: l10n.vidChatSend,
                          ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// One message. Named and timed, because this is a record rather than a chat window.
class _Bubble extends StatelessWidget {
  const _Bubble({required this.message, required this.isMine});

  final SessionMessage message;
  final bool isMine;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.sm),
      child: Column(
        crossAxisAlignment: isMine
            ? CrossAxisAlignment.end
            : CrossAxisAlignment.start,
        children: <Widget>[
          // **The sender is named in words, never only by which side it sits on.** A
          // record of who said what cannot rest on alignment alone (SF-07).
          Text(
            message.senderName,
            style: theme.textTheme.labelSmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: AppSpacing.xxs),
          DecoratedBox(
            decoration: BoxDecoration(
              color: isMine
                  ? theme.colorScheme.primaryContainer
                  : theme.colorScheme.surfaceContainerHighest,
              borderRadius: AppRadius.mdAll,
            ),
            child: Padding(
              padding: const EdgeInsets.symmetric(
                horizontal: AppSpacing.sm,
                vertical: AppSpacing.xs,
              ),
              child: Text(message.body, style: theme.textTheme.bodyMedium),
            ),
          ),
        ],
      ),
    );
  }
}
