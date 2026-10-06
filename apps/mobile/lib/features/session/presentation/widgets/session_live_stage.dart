import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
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

class SessionVideoPlaceholder extends StatelessWidget {
  const SessionVideoPlaceholder({super.key, required this.notaryName});

  final String notaryName;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return ColoredBox(
      color: theme.colorScheme.secondary,
      child: Center(
        child: Padding(
          padding: AppLayout.pagePadding,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              QIcon(
                QIcons.notary,
                size: AppSizing.illustrationSm,
                color: theme.colorScheme.onSecondary,
              ),
              const SizedBox(height: AppSpacing.sm),
              Text(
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
                            ConnectionPhase.waitingForNotary =>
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
