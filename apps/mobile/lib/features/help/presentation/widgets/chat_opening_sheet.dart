import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/motion_policy.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Where the user waits while a support conversation is opened (`WN-297`, FR-SUP-01).
///
/// **The wait is a surface, not a line of text.** Opening a chat is two requests — who is
/// on the roster, then the conversation itself — and until this sheet existed the only sign
/// of them was a spinner above the Help menu. A wait that reads as nothing happening is a
/// control that gets pressed again, which is how the same tap opened a conversation per
/// press and filed one "Opened from help" note per conversation. Standing in front of the
/// screen is the honest shape: the user is waiting on us, and nothing else on Help will
/// help them until this resolves.
///
/// **It owns all three endings, because two of them used to be a snackbar.** Nobody on the
/// roster is a real state (FR-SUP-01) and a dropped request is a likely one; both were
/// announced in a message that slid away on its own, leaving the user on a screen whose
/// chat row still looked ready. Here each ending keeps the hotline — the channel that
/// still works (SF-26) — and the failure keeps a retry, in the place the user is already
/// looking.
class ChatOpeningSheet extends StatefulWidget {
  const ChatOpeningSheet({
    super.key,
    required this.open,
    required this.onDismiss,
    required this.onOpened,
    this.onCall,
  });

  /// Opens the conversation. Answers null when nobody is available to message, and throws
  /// as the client does when the request does not go through. Called again by the retry.
  final Future<DmConversation?> Function() open;

  /// Leaves the wait without a conversation.
  final VoidCallback onDismiss;

  /// The conversation is open: the sheet is done and the thread is the next surface.
  final void Function(DmConversation conversation) onOpened;

  /// Rings the hotline. Null where none is configured — FND-4's rule, so the sheet never
  /// draws a call control that would dial nothing.
  final VoidCallback? onCall;

  /// Shows the sheet and answers the conversation that was opened, or null when the user
  /// left, nobody was available, or it could not be opened.
  ///
  /// Dismissible, because a wait the user cannot leave is worse than one they can: the
  /// request carries on either way, and the next attempt reuses whatever it created.
  static Future<DmConversation?> show(
    BuildContext context, {
    required Future<DmConversation?> Function() open,
    VoidCallback? onCall,
  }) => showModalBottomSheet<DmConversation>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (BuildContext sheet) => ChatOpeningSheet(
      open: open,
      onCall: onCall == null
          ? null
          : () {
              Navigator.of(sheet).pop();
              onCall();
            },
      onDismiss: () => Navigator.of(sheet).pop(),
      onOpened: (DmConversation conversation) =>
          Navigator.of(sheet).pop(conversation),
    ),
  );

  @override
  State<ChatOpeningSheet> createState() => _ChatOpeningSheetState();
}

/// Where the wait ended up.
enum _Stage {
  /// The requests are in flight.
  opening,

  /// Nobody is on the support roster — a real answer, and not an error.
  unavailable,

  /// The request did not go through.
  failed,
}

class _ChatOpeningSheetState extends State<ChatOpeningSheet> {
  _Stage _stage = _Stage.opening;

  @override
  void initState() {
    super.initState();
    _attempt();
  }

  Future<void> _attempt() async {
    setState(() => _stage = _Stage.opening);
    try {
      final DmConversation? conversation = await widget.open();
      if (!mounted) return;
      if (conversation == null) {
        setState(() => _stage = _Stage.unavailable);
        return;
      }
      widget.onOpened(conversation);
    } on Object {
      if (!mounted) return;
      setState(() => _stage = _Stage.failed);
    }
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final bool isOpening = _stage == _Stage.opening;

    final String title = switch (_stage) {
      _Stage.opening => l10n.helpChatOpeningTitle,
      _Stage.unavailable => l10n.helpChatUnavailableTitle,
      _Stage.failed => l10n.helpChatFailedTitle,
    };
    final String body = switch (_stage) {
      _Stage.opening => l10n.helpChatOpeningBody,
      // **The way forward, not the heading again.** The title already says nobody is on
      // chat; which sentence follows it depends on whether this install has a hotline to
      // offer — FND-4 leaves it unset on some environments, and promising a call there
      // would be the one thing worse than saying nothing.
      _Stage.unavailable =>
        widget.onCall == null
            ? l10n.helpChatUnavailableMessageBody
            : l10n.helpChatUnavailableCallBody,
      _Stage.failed => l10n.helpChatFailedBody,
    };

    return SafeArea(
      // **Scrolls, because a sheet does not grow past the glass.** At 200% text the
      // failure state is a title, three lines and three controls; without this the sheet
      // overflows on a 667pt phone rather than letting the user reach the actions (SF-03).
      child: SingleChildScrollView(
        child: QReadableWidth(
          // The drag handle already pads the top; `lg` all round would double it.
          child: Padding(
            padding: const EdgeInsets.fromLTRB(
              AppSpacing.lg,
              AppSpacing.xs,
              AppSpacing.lg,
              AppSpacing.lg,
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Center(child: _Mark(stage: _stage)),
                const SizedBox(height: AppSpacing.md),

                // **One live region over the pair** (SF-30). The title and the body change
                // together, and announcing them as two regions reads the sheet out twice.
                Semantics(
                  liveRegion: true,
                  container: true,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Semantics(
                        header: true,
                        child: Text(
                          title,
                          style: theme.textTheme.headlineSmall,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.xs),
                      Text(body, style: theme.textTheme.bodyLarge),
                    ],
                  ),
                ),
                const SizedBox(height: AppSpacing.xl),

                // **The first action is the likeliest answer to the state, and there is
                // only ever one primary** (DES-28). A dropped request wants another go;
                // an empty roster wants the phone, because trying again will find the same
                // empty roster. While opening there is nothing to offer yet — the
                // conversation may be a second away — so only the way out is drawn.
                if (_stage == _Stage.failed) ...<Widget>[
                  QButton.primary(
                    label: l10n.shellRetryAction,
                    // The sheet stays up and runs the open again, so a retry costs a tap
                    // rather than finding the control on the screen underneath.
                    onPressed: _attempt,
                    analyticsAction: 'help_chat_wait_retry',
                  ),
                  const SizedBox(height: AppSpacing.xs),
                ],
                if (!isOpening)
                  if (widget.onCall case final VoidCallback call?) ...<Widget>[
                    if (_stage == _Stage.failed)
                      QButton.secondary(
                        label: l10n.helpCall,
                        icon: Icons.call_outlined,
                        onPressed: call,
                        analyticsAction: 'help_chat_wait_call',
                      )
                    else
                      QButton.primary(
                        label: l10n.helpCall,
                        icon: Icons.call_outlined,
                        onPressed: call,
                        analyticsAction: 'help_chat_wait_call',
                      ),
                    const SizedBox(height: AppSpacing.xs),
                  ],
                // Lowest weight, because leaving is never the action being recommended —
                // and on the failure that is three controls, which should not read as
                // three equal choices.
                QButton.tertiary(
                  label: isOpening
                      ? l10n.helpChatOpeningCancel
                      : l10n.msgProfileClose,
                  onPressed: widget.onDismiss,
                  fullWidth: true,
                  analyticsAction: 'help_chat_wait_dismiss',
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// The mark at the top of the sheet: the chat glyph, ringed while it is working.
///
/// The ring is the progress indicator rather than a spinner beside the text, so the thing
/// that moves is the thing the sheet is about. Under reduced motion it is not drawn at all
/// (SF-31) — the words already say what is happening, and an indeterminate ring is
/// decoration that spins.
class _Mark extends StatelessWidget {
  const _Mark({required this.stage});

  final _Stage stage;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final bool isOpening = stage == _Stage.opening;
    // `QIcons.error` is multicolour artwork — fixed red, and no `color` reaches it — so
    // the badge behind it is the error tone rather than the neutral one. A red glyph on a
    // blue-tinted disc was two palettes in one 72dp circle.
    final Color container = switch (stage) {
      _Stage.opening => theme.colorScheme.primaryContainer,
      _Stage.unavailable => theme.colorScheme.surfaceContainerHighest,
      _Stage.failed => theme.colorScheme.errorContainer,
    };

    final Widget glyph = DecoratedBox(
      decoration: BoxDecoration(color: container, shape: BoxShape.circle),
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.lg),
        child: QIcon(
          switch (stage) {
            _Stage.opening => QIcons.chat,
            _Stage.unavailable => QIcons.clock,
            _Stage.failed => QIcons.error,
          },
          size: AppSizing.iconLg,
          color: isOpening
              ? theme.colorScheme.primary
              : theme.colorScheme.onSurfaceVariant,
        ),
      ),
    );

    // Reduce Motion drops the ring entirely: it is an indeterminate loop, which carries
    // no information the words above it do not already carry (SF-31).
    if (!isOpening || MotionPolicy.reduceMotionOf(context)) return glyph;

    return Stack(
      alignment: Alignment.center,
      children: <Widget>[
        // Sized from the glyph rather than a number of its own, so the ring cannot drift
        // away from the circle it is drawn around.
        SizedBox.square(
          dimension: AppSizing.iconLg + AppSpacing.lg * 2 + AppSpacing.xs,
          // Excluded: the sheet's live region already says what is happening, and a
          // second announcement for the same wait is noise.
          child: ExcludeSemantics(
            child: CircularProgressIndicator(
              strokeWidth: AppSizing.borderWidthSelected,
              color: theme.colorScheme.primary,
            ),
          ),
        ),
        glyph,
      ],
    );
  }
}
