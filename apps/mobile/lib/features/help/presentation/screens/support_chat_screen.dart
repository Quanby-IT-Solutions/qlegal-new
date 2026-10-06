import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/brand/brand_assets.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/help/data/support_messages.dart';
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

  /// Who is on the other end, when the conversation has a named counterpart rather than
  /// the support desk. Null draws no name.
  final String? peerName;

  /// Opens a link found in a message. Answers whether it could be opened, so a link that
  /// goes nowhere says so instead of appearing to work. Null leaves links as plain text.
  final Future<bool> Function(Uri link)? onOpenLink;

  @override
  State<SupportChatScreen> createState() => _SupportChatScreenState();
}

class _SupportChatScreenState extends State<SupportChatScreen> {
  final TextEditingController _controller = TextEditingController();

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

  /// The reader's own scrolling is the only thing that decides whether the end is still
  /// being followed. A programmatic jump ends at the bottom and leaves it true, which is
  /// the same answer this arrives at.
  bool _noteReaderScrolled(ScrollNotification notification) {
    if (notification is ScrollEndNotification ||
        (notification is ScrollUpdateNotification &&
            notification.dragDetails != null)) {
      final ScrollMetrics metrics = notification.metrics;
      _atEnd = metrics.maxScrollExtent - metrics.pixels <= _followSlack;
    }
    return false;
  }

  /// How far from the bottom still counts as reading the end of the thread.
  static const double _followSlack = 80;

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
              // **The way out is pinned, and only the way out.** The thread opens on its
              // newest message, which scrolls the top of the conversation off the screen —
              // and with the back control up there it went with it, leaving a long thread
              // with no visible way back (SF-03: no unreachable control). The row is what
              // is held: a fixed icon beside a fixed-height lockup, so it costs the same
              // at 310% as at 100%. The heading below it is text, and text that grows is
              // the thing that must be allowed to scroll.
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppLayout.pageGutter,
                  AppSpacing.xl,
                  AppLayout.pageGutter,
                  0,
                ),
                child: QReadableWidth(
                  child: Row(
                    children: <Widget>[
                      QBackControl(
                        label: l10n.commonBack,
                        onPressed: widget.onBack,
                        showLabel: false,
                      ),
                      // Centred on the page rather than on what is left of it, so the
                      // back control's width is held again on the far side.
                      Expanded(
                        child: Center(
                          child: QBrandLockup(
                            height: AppSizing.brandLockupHeight,
                            semantics: QImageSemantics.informative(
                              l10n.appTitle,
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(width: AppSizing.minTouchTarget),
                    ],
                  ),
                ),
              ),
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
                      // region as tall as a label, a three-line field and a button — a fade that long
                      // prints whole messages through the composer. The band keeps its soft top edge
                      // and goes solid from the label down.
                      primaryAction: ColoredBox(
                        color: theme.colorScheme.surface,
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
                      // The heading scrolls with the thread; the row above it does not.
                      padding: AppLayout.pagePadding.copyWith(
                        top: AppSpacing.xs,
                      ),
                      children: <Widget>[
                        Semantics(
                          header: true,
                          child: Text(
                            widget.peerName?.trim().isNotEmpty ?? false
                                ? widget.peerName!.trim()
                                : l10n.supChatTitle,
                            style: theme.textTheme.displaySmall,
                          ),
                        ),
                        const SizedBox(height: AppSpacing.md),

                        if (widget.messages.isEmpty)
                          // Never an unexplained blank (FR-GEN-09): an empty thread invites the
                          // first message rather than looking broken.
                          Text(
                            l10n.supChatEmpty,
                            style: theme.textTheme.bodyLarge,
                          )
                        else
                          for (final DirectMessage message in widget.messages)
                            _Bubble(
                              message: message,
                              now: DateTime.now(),
                              isMine:
                                  widget.selfId.isNotEmpty &&
                                  message.senderId == widget.selfId,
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
  });

  final DirectMessage message;
  final bool isMine;
  final DateTime now;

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

    final Widget bubble = Semantics(
      // One node per message: who said it, what they said, and when.
      label: '$who. ${message.content}. ${PhFormats.time(message.sentAt)}',
      excludeSemantics: true,
      child: QCard(
        tone: isMine ? QCardTone.tinted : QCardTone.surface,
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
            Text(message.content, style: theme.textTheme.bodyLarge),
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
          Text(
            PhFormats.time(message.sentAt),
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: AppSpacing.xxs),
          LayoutBuilder(
            builder: (BuildContext context, BoxConstraints constraints) => Row(
              mainAxisAlignment: isMine
                  ? MainAxisAlignment.end
                  : MainAxisAlignment.start,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                if (!isMine) ...<Widget>[
                  QImageSemantics.decorative().wrap(
                    SizedBox.square(
                      dimension: AppSizing.iconLg,
                      child: Image.asset(
                        BrandAssets.mark,
                        fit: BoxFit.contain,
                        excludeFromSemantics: true,
                      ),
                    ),
                  ),
                  const SizedBox(width: AppSpacing.xs),
                ],
                ConstrainedBox(
                  constraints: BoxConstraints(
                    maxWidth: constraints.maxWidth * _share,
                  ),
                  child: bubble,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
