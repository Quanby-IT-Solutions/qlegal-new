import 'package:flutter/material.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/shared/widgets/widgets.dart';

class SessionLiveHeader extends StatelessWidget {
  const SessionLiveHeader({
    super.key,
    required this.state,
    required this.onOpenChat,
    required this.unreadMessages,
    this.isConsultation = false,
  });

  final NotarialSessionState state;
  final VoidCallback? onOpenChat;
  final int unreadMessages;

  /// Names a consultation as one (CON-9).
  final bool isConsultation;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return Padding(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.md,
        vertical: AppSpacing.xs,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Expanded(
                child: Text(
                  isConsultation
                      ? l10n.vidSessionTitleConsultation
                      : l10n.vidSessionTitle,
                  style: theme.textTheme.titleMedium?.copyWith(
                    color: theme.colorScheme.onInverseSurface,
                  ),
                ),
              ),
              if (onOpenChat != null)
                Semantics(
                  label: unreadMessages > 0
                      ? '${l10n.vidChatOpen}, ${l10n.vidChatUnread(unreadMessages)}'
                      : l10n.vidChatOpen,
                  button: true,
                  excludeSemantics: true,
                  child: QTapTarget(
                    child: IconButton(
                      onPressed: onOpenChat,
                      tooltip: l10n.vidChatOpen,
                      icon: Badge(
                        isLabelVisible: unreadMessages > 0,
                        label: Text('$unreadMessages'),
                        child: QIcon(
                          QIcons.chat,
                          color: theme.colorScheme.onInverseSurface,
                        ),
                      ),
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: AppSpacing.xxs),
          Wrap(
            spacing: AppSpacing.md,
            runSpacing: AppSpacing.xxs,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: <Widget>[
              // **A REN meeting counts down, not up** (FLOW-4, Miguel's call). Its block
              // ends on the server's clock whatever is left unsigned, so the number that
              // matters is what is left; a session with no booked end keeps the elapsed.
              if (state.timeLeft case final Duration left)
                SessionTimeLeftPill(left: left, tone: state.timeLeftTone)
              else
                Semantics(
                  label: state.spokenElapsedOf(l10n),
                  excludeSemantics: true,
                  child: Text(
                    NotarialSessionState.formatElapsed(state.elapsed),
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: theme.colorScheme.onInverseSurface,
                    ),
                  ),
                ),
              Row(
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  QIcon(
                    QIcons.lock,
                    size: AppSizing.iconSm,
                    color: theme.colorScheme.onInverseSurface,
                  ),
                  const SizedBox(width: AppSpacing.xxs),
                  Text(
                    l10n.vidSessionSecure,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: theme.colorScheme.onInverseSurface,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ],
      ),
    );
  }
}

/// The REN block's countdown in the room header (FLOW-4).
///
/// **On a filled pill once it turns, never as coloured text on the dark header.** The
/// semantic colours are measured against their own containers (`tokenPairings`), not
/// against `inverseSurface`; the pill carries its own background so its contrast is the
/// token's, whatever the header is drawn on.
class SessionTimeLeftPill extends StatelessWidget {
  const SessionTimeLeftPill({
    super.key,
    required this.left,
    required this.tone,
  });

  final Duration left;
  final TimeLeftTone tone;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final (Color? fill, Color ink) = switch (tone) {
      TimeLeftTone.normal => (null, theme.colorScheme.onInverseSurface),
      TimeLeftTone.warning => (
        context.semanticColors.warning,
        context.semanticColors.onWarning,
      ),
      TimeLeftTone.danger || TimeLeftTone.expired => (
        theme.colorScheme.error,
        theme.colorScheme.onError,
      ),
    };
    return Semantics(
      key: const Key('session-time-left'),
      // At zero the pill says 00:00; "less than a minute left" would be read out over it.
      label: tone == TimeLeftTone.expired
          ? l10n.vidTimeUpSpoken
          : l10n.vidTimeLeftSpoken(left.inMinutes),
      excludeSemantics: true,
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: fill,
          borderRadius: BorderRadius.circular(AppRadius.pill),
        ),
        child: Padding(
          padding: fill == null
              ? EdgeInsets.zero
              : const EdgeInsets.symmetric(horizontal: AppSpacing.xs),
          child: Text(
            l10n.vidTimeLeft(NotarialSessionState.formatTimeLeft(left)),
            style: theme.textTheme.bodyMedium?.copyWith(
              color: ink,
              fontFeatures: const <FontFeature>[FontFeature.tabularFigures()],
            ),
          ),
        ),
      ),
    );
  }
}

/// The last five minutes of a REN block, said in words (FLOW-4).
///
/// Web shows a banner over the video and a toast at 5, 2 and 0 minutes. The room keeps
/// nothing translucent over the video (the dock's contrast note), so this is an opaque
/// card in the dock, under the signing status and its button; a live region stands in for the toasts, read out when the
/// minute changes and once more at zero. **Not under the header:** the room cannot
/// scroll, and at 2.0 text on a 375x667 phone a strip there overflowed it by 221 px. The
/// dock scrolls inside its cap, which is what it is for.
class SessionTimeWarning extends StatelessWidget {
  const SessionTimeWarning({super.key, required this.left, required this.tone});

  final Duration left;
  final TimeLeftTone tone;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final bool urgent = tone != TimeLeftTone.warning;
    final Color fill = urgent
        ? theme.colorScheme.errorContainer
        : context.semanticColors.warningContainer;
    final Color ink = urgent
        ? theme.colorScheme.onErrorContainer
        : context.semanticColors.warning;
    return Semantics(
      key: const Key('session-time-warning'),
      liveRegion: true,
      container: true,
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: fill,
          borderRadius: BorderRadius.circular(AppRadius.control),
        ),
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.sm),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              ExcludeSemantics(
                child: QIcon(
                  QIcons.warning,
                  size: AppSizing.iconSm,
                  color: ink,
                ),
              ),
              const SizedBox(width: AppSpacing.xs),
              Expanded(
                child: Text(
                  tone == TimeLeftTone.expired
                      ? l10n.vidTimeUp
                      : l10n.vidTimeWarning(left.inMinutes),
                  style: theme.textTheme.bodyMedium?.copyWith(color: ink),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class SessionVideoPlaceholder extends StatelessWidget {
  const SessionVideoPlaceholder({
    super.key,
    required this.notaryName,
    this.endInset = 0,
  });

  final String notaryName;

  /// Width kept clear on the trailing edge, for a self-view drawn over the stage
  /// (PAL-86): at the largest text the centred name wrapped under it.
  final double endInset;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return ColoredBox(
      color: theme.colorScheme.secondary,
      child: Padding(
        padding: EdgeInsetsDirectional.only(end: endInset),
        child: LayoutBuilder(
          builder: (BuildContext context, BoxConstraints constraints) {
            // PAL-86: at 200% text on a small phone the stage is about 200 dp tall. The
            // icon is decoration, so it gives way first; the name is word-safe, since
            // "participants" alone is wider than the stage. No scroll view here: the
            // screen's one vertical scroller is the connection notice (VID2-T08).
            final bool roomForIcon =
                constraints.maxHeight >= AppSizing.illustrationSm * 3;
            // PAL-103: the lawyer's notarisation room at 2.0 on a 375x667 screen leaves
            // the stage about 99 dp, and the two-line name needs 78. On a stage that
            // short the vertical padding gives way after the icon; if the name still
            // cannot fit, the block scales down to the stage rather than being cut.
            return Center(
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: SizedBox(
                  width: constraints.maxWidth,
                  child: Padding(
                    padding: roomForIcon
                        ? AppLayout.pagePadding
                        : const EdgeInsets.symmetric(
                            horizontal: AppLayout.pageGutter,
                          ),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: <Widget>[
                        if (roomForIcon) ...<Widget>[
                          QIcon(
                            QIcons.notary,
                            size: AppSizing.illustrationSm,
                            color: theme.colorScheme.onSecondary,
                          ),
                          const SizedBox(height: AppSpacing.sm),
                        ],
                        QWordSafeText(
                          notaryName,
                          textAlign: TextAlign.center,
                          style: theme.textTheme.titleLarge?.copyWith(
                            color: theme.colorScheme.onSecondary,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            );
          },
        ),
      ),
    );
  }
}

/// Covers a frozen provider frame with the current connection state.
class SessionConnectionOverlay extends StatelessWidget {
  const SessionConnectionOverlay({
    super.key,
    required this.state,
    required this.onRejoin,
    this.isConsultation = false,
  });

  final NotarialSessionState state;
  final VoidCallback onRejoin;

  /// Names the other party as a lawyer in a consultation (CON-9).
  final bool isConsultation;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final (String title, String body) = switch (state.phase) {
      ConnectionPhase.reconnectingSelf => (
        l10n.vidReconnectingTitle,
        l10n.vidReconnectingBody,
      ),
      ConnectionPhase.notaryNotJoinedYet => (
        isConsultation
            ? l10n.vidLawyerNotJoinedTitle
            : l10n.vidNotaryNotJoinedTitle,
        l10n.vidNotaryNotJoinedBody,
      ),
      // PAL-83: until the server answers, the empty room may be a session that ended,
      // so it is not yet called a dropped connection.
      ConnectionPhase.waitingForNotary when state.isCheckingEnd => (
        isConsultation
            ? l10n.vidLawyerCheckingEndTitle
            : l10n.vidNotaryCheckingEndTitle,
        l10n.vidCheckingEndBody,
      ),
      ConnectionPhase.waitingForNotary => (
        isConsultation
            ? l10n.vidLawyerDroppedTitle
            : l10n.vidNotaryDroppedTitle,
        l10n.vidNotaryDroppedBody,
      ),
      _ => (l10n.vidReconnectFailedTitle, l10n.vidReconnectFailedBody),
    };

    return ColoredBox(
      color: theme.colorScheme.surface,
      child: Column(
        children: <Widget>[
          Expanded(
            child: SingleChildScrollView(
              padding: AppLayout.pagePadding,
              child: Column(
                children: <Widget>[
                  Semantics(
                    liveRegion: true,
                    label: '$title. $body',
                    excludeSemantics: true,
                    child: Column(
                      children: <Widget>[
                        QStatusBadge(
                          label: title,
                          tone: switch (state.phase) {
                            ConnectionPhase.reconnectFailed =>
                              QStatusTone.error,
                            ConnectionPhase.waitingForNotary
                                when !state.isCheckingEnd =>
                              QStatusTone.warning,
                            _ => QStatusTone.inProgress,
                          },
                        ),
                        const SizedBox(height: AppSpacing.sm),
                        Text(
                          body,
                          textAlign: TextAlign.center,
                          style: theme.textTheme.bodyLarge,
                        ),
                      ],
                    ),
                  ),
                  if (state.phase ==
                      ConnectionPhase.reconnectingSelf) ...<Widget>[
                    const SizedBox(height: AppSpacing.md),
                    Text(
                      l10n.vidReconnectingAttempt(
                        state.reconnectAttempt,
                        NotarialSessionState.maxReconnectAttempts,
                      ),
                      style: theme.textTheme.bodyMedium,
                    ),
                    const SizedBox(height: AppSpacing.md),
                    const CircularProgressIndicator(),
                  ],
                ],
              ),
            ),
          ),
          if (state.phase == ConnectionPhase.reconnectFailed)
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.xl,
                AppSpacing.md,
                AppSpacing.xl,
                AppSpacing.xl,
              ),
              child: QButton.primary(
                label: l10n.vidRejoin,
                onPressed: onRejoin,
                analyticsAction: 'session_rejoin',
              ),
            ),
        ],
      ),
    );
  }
}

class SessionScreenShareNotice extends StatelessWidget {
  const SessionScreenShareNotice({super.key, required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return DecoratedBox(
      decoration: BoxDecoration(
        color: theme.colorScheme.inverseSurface.withValues(alpha: 0.82),
        borderRadius: AppRadius.controlAll,
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.sm,
          vertical: AppSpacing.xxs,
        ),
        child: Text(
          label,
          textAlign: TextAlign.center,
          style: theme.textTheme.labelMedium?.copyWith(
            color: theme.colorScheme.onInverseSurface,
          ),
        ),
      ),
    );
  }
}
