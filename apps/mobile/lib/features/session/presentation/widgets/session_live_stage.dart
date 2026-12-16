import 'package:flutter/material.dart';
import 'package:mobile/shared/widgets/q_word_safe_text.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Web's compact meeting header: back, "Live session", the role, and the appointment.
class SessionLiveHeader extends StatelessWidget {
  const SessionLiveHeader({
    super.key,
    required this.roleLabel,
    required this.onBack,
    this.appointmentTitle,
    this.isConsultation = false,
  });

  /// `ENP`, `Principal` or `Guest`.
  final String roleLabel;

  /// Leaving, behind the same confirmation as the Leave control.
  final VoidCallback onBack;
  final String? appointmentTitle;
  final bool isConsultation;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    Widget badge(String text, {bool isOutlined = false}) => DecoratedBox(
      decoration: BoxDecoration(
        color: isOutlined ? null : theme.colorScheme.surfaceContainerHighest,
        border: isOutlined
            ? Border.all(color: theme.colorScheme.outlineVariant)
            : null,
        borderRadius: AppRadius.pillAll,
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.xs),
        child: Text(text, style: theme.textTheme.labelSmall),
      ),
    );
    return Padding(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.xs,
        vertical: AppSpacing.xxs,
      ),
      child: Row(
        children: <Widget>[
          Semantics(
            label: MaterialLocalizations.of(context).backButtonTooltip,
            button: true,
            excludeSemantics: true,
            onTap: onBack,
            child: QTapTarget(
              child: IconButton(
                key: const Key('session-back'),
                onPressed: onBack,
                icon: QIcon(
                  QIcons.back,
                  size: AppSizing.iconMd,
                  color: theme.colorScheme.onSurface,
                ),
              ),
            ),
          ),
          const SizedBox(width: AppSpacing.xxs),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Wrap(
                  spacing: AppSpacing.xs,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: <Widget>[
                    Semantics(
                      header: true,
                      child: Text(
                        'Live session',
                        style: theme.textTheme.titleSmall,
                      ),
                    ),
                    badge(roleLabel),
                    if (isConsultation) badge('Consultation', isOutlined: true),
                  ],
                ),
                if (appointmentTitle case final String title)
                  Text(
                    title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Web's timer pill, over the top left of the stage.
///
/// **A REN meeting counts down, not up** (FLOW-4). A session with no booked end draws
/// nothing, as web does.
class SessionStageTimer extends StatelessWidget {
  const SessionStageTimer({super.key, required this.state});

  final NotarialSessionState state;

  @override
  Widget build(BuildContext context) {
    final Duration? left = state.timeLeft;
    if (left == null) return const SizedBox.shrink();
    return DecoratedBox(
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.surface,
        borderRadius: AppRadius.pillAll,
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.xs,
          vertical: AppSpacing.xxs,
        ),
        child: SessionTimeLeftPill(left: left, tone: state.timeLeftTone),
      ),
    );
  }
}

/// The REN block's countdown (FLOW-4).
///
/// **On a filled pill once it turns, never as coloured text on a bare surface.** The
/// semantic colours are measured against their own containers (`tokenPairings`); the
/// pill carries its own background so its contrast is the token's, whatever the header
/// is drawn on.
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
      TimeLeftTone.normal => (null, theme.colorScheme.onSurface),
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
      color: AppPalette.black,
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
                            color: AppPalette.white,
                          ),
                          const SizedBox(height: AppSpacing.sm),
                        ],
                        QWordSafeText(
                          notaryName,
                          textAlign: TextAlign.center,
                          style: theme.textTheme.titleLarge?.copyWith(
                            color: AppPalette.white,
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
      color: theme.colorScheme.surfaceContainerLowest,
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
            DecoratedBox(
              decoration: BoxDecoration(
                color: theme.colorScheme.surface,
                border: Border(
                  top: BorderSide(color: theme.colorScheme.outlineVariant),
                ),
              ),
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.md),
                child: QButton.primary(
                  label: l10n.vidRejoin,
                  onPressed: onRejoin,
                  analyticsAction: 'session_rejoin',
                ),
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
