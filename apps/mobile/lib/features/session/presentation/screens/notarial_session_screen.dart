import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/security/q_protected_surface.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/widgets/session_processing_panel.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Annex A-2 screen 7 — the live notarial session (VID-2, FR-VID-04, FR-VID-07..10).
///
/// **Wrapped in HRD-1's screen-capture protection.** SEC-06 names the session, and the
/// matrix already lists `notarial_session` with its rationale: the session *is* the
/// notarial act, and the Rules on Electronic Notarization make the notary the custodian of
/// its recording — not the parties.
class NotarialSessionScreen extends StatelessWidget {
  const NotarialSessionScreen({
    super.key,
    required this.state,
    required this.notaryName,
    required this.onToggle,
    required this.onHelp,
    required this.onLeave,
    required this.onRejoin,
    required this.onDone,
    this.isAvailable = true,
    this.documentReadyWindow,
    this.video,
    this.selfView,
    this.hasCamera = true,
    this.hasMicrophone = true,
    this.secondaryView,
    this.onSwapView,
    this.swapLabel,
    this.isShowingScreenShare = false,
    this.canShareScreen = false,
    this.chat,
    this.onOpenChat,
    this.unreadMessages = 0,
    this.signing,
    this.onSign,
    this.signActionLabel,
    this.signingStatus,
    this.signingStatusIsError = false,
    this.onViewDocument,
  });

  final NotarialSessionState state;
  final String notaryName;

  final void Function(SessionControl control) onToggle;
  final VoidCallback onHelp;

  /// Called **after** SF-24's confirmation, never instead of it.
  final VoidCallback onLeave;

  final VoidCallback onRejoin;
  final VoidCallback onDone;

  /// Whether the media and realtime providers are wired (INT-04, INT-05).
  final bool isAvailable;

  /// Client-owned, like ONB-10's review window. Omitted while unknown (`WN-050`).
  final String? documentReadyWindow;

  /// The remote and local video, supplied by the provider. `null` until INT-04 lands —
  /// the layout is the same either way, so wiring the SDK changes one widget.
  final Widget? video;
  final Widget? selfView;

  /// Whether this device can send video at all (`WN-198`). False on the iOS Simulator,
  /// which has no camera, and on a phone whose camera permission was refused.
  final bool hasCamera;

  /// Whether this device can send audio at all (`WN-200`). The simulator fails this too.
  final bool hasMicrophone;

  /// The notary's other view — their camera while their screen holds the stage, or the
  /// reverse (`WN-204`). Null when they are not sharing a screen.
  final Widget? secondaryView;

  /// Swaps [secondaryView] with the main view. Null when there is nothing to swap.
  final VoidCallback? onSwapView;

  /// What tapping the tile will show, in words — never a bare "switch" (SF-07, SF-28).
  final String? swapLabel;

  /// Whether the main view is currently the shared screen.
  final bool isShowingScreenShare;

  /// Whether this platform can publish the screen at all (`WN-229`).
  ///
  /// **False draws no control**, rather than a disabled one. A camera the device does not
  /// have is still a camera the user knows about, so `WN-198` disables it and says why;
  /// screen sharing on a build without the platform pieces is not a thing the user can
  /// ever act on, and a permanently dead sixth button is only clutter.
  final bool canShareScreen;

  /// The message panel, when it is open (`WN-205`). Drawn over the session rather than
  /// navigated to, because leaving would end the call.
  final Widget? chat;

  /// Opens the panel. Null where messaging is not available.
  final VoidCallback? onOpenChat;

  /// Messages that arrived while the panel was closed.
  final int unreadMessages;

  /// The signing sheet, when it is open (`WN-209`). Drawn over the session like the
  /// message panel, and for the same reason: leaving would end the call.
  final Widget? signing;

  /// Opens signing. **Null when there is nothing this signer can do** — WN-089 forbids a
  /// control that cannot succeed, and the server is the one that knows whose turn it is
  /// (`WN-218`).
  final VoidCallback? onSign;

  /// What the signing action is for right now (`WN-218`).
  ///
  /// The act has two signatures — the document, then the notarial book entry — and they
  /// are not the same button. Supplied by the caller from the catalogue rather than chosen
  /// here, because which one is owed is a fact about the server's state, not about layout.
  final String? signActionLabel;

  /// Opens the notarised document, once there is one.
  ///
  /// **Null until the sealed PDF exists**, which is not the same moment the act finishes:
  /// the notary seals, and the file arrives after. A control offered before then opens a
  /// screen with nothing on it, so the status line carries the wait instead and this
  /// appears when the wait is over.
  final VoidCallback? onViewDocument;

  /// One line about where signing stands: whose turn it is, that a signature was recorded,
  /// that a party declined (`WN-218`).
  ///
  /// **Shown whether or not there is an action.** Most of a signer's time in a session is
  /// spent waiting for someone else, and before this the screen said nothing at all during
  /// it — the same silence that made a missing button impossible to explain (`WN-210`).
  final String? signingStatus;

  /// Whether [signingStatus] reports something that went wrong, rather than progress.
  final bool signingStatusIsError;

  String get _stepName => switch (state.phase) {
    ConnectionPhase.connected => 'session_live',
    ConnectionPhase.reconnectingSelf => 'session_reconnecting',
    ConnectionPhase.notaryNotJoinedYet => 'session_awaiting_notary',
    ConnectionPhase.waitingForNotary => 'session_notary_dropped',
    ConnectionPhase.reconnectFailed => 'session_reconnect_failed',
    ConnectionPhase.ended => 'session_ended',
  };

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;

    return QAnalyticsStep(
      flow: 'session',
      step: _stepName,
      index: 1,
      count: 1,
      child: QProtectedSurface(
        surfaceId: 'notarial_session',
        child: Material(
          type: MaterialType.transparency,
          child: SafeArea(
            child: !isAvailable
                ? _unavailable(context, l10n)
                : state.phase == ConnectionPhase.ended
                ? _ended(context, l10n)
                : _live(context, l10n),
          ),
        ),
      ),
    );
  }

  Widget _unavailable(BuildContext context, AppL10n l10n) => QFormLayout(
    primaryAction: QButton.primary(
      label: l10n.docListGetHelp,
      onPressed: onHelp,
      analyticsAction: 'session_unavailable_help',
    ),
    children: <Widget>[
      Text(
        l10n.vidSessionUnavailableTitle,
        style: Theme.of(context).textTheme.headlineMedium,
      ),
      const SizedBox(height: AppSpacing.sm),
      Text(
        l10n.vidSessionUnavailableBody,
        style: Theme.of(context).textTheme.bodyLarge,
      ),
    ],
  );

  /// FR-VID-10 — a definite outcome that says what happens next and when.
  Widget _ended(BuildContext context, AppL10n l10n) => QFormLayout(
    primaryAction: QButton.primary(
      key: const Key('session-processing-action'),
      label: l10n.commonContinue,
      onPressed: onDone,
      analyticsAction: 'session_ended_continue',
    ),
    children: <Widget>[
      Text(
        l10n.vidEndedTitle,
        style: Theme.of(context).textTheme.headlineMedium,
      ),
      const SizedBox(height: AppSpacing.sm),
      Text(l10n.vidEndedBody, style: Theme.of(context).textTheme.bodyLarge),
      const SizedBox(height: AppSpacing.lg),
      SessionProcessingPanel(
        signedLabel: l10n.vidSignAllDone,
        preparingLabel: l10n.vidDocumentPreparing,
      ),
      if (documentReadyWindow != null) ...<Widget>[
        const SizedBox(height: AppSpacing.sm),
        Text(
          l10n.vidEndedWhen(documentReadyWindow!),
          style: Theme.of(context).textTheme.bodyLarge,
        ),
      ],
    ],
  );

  Widget _live(BuildContext context, AppL10n l10n) {
    final Widget session = _session(context, l10n);
    final Widget? sheet = signing;
    if (sheet == null) return session;

    // **The whole screen, not the video pane** (`WN-224`). Signing was drawn inside the
    // video Stack, so the status line, the control row and — worst — the *Sign now* button
    // stayed on screen beneath the provider's page. That is not only a document squeezed
    // into the top half of a phone: the button underneath calls `initiate-signing` again,
    // which opens a second single-use link and reloads the page over a signature the user
    // was part-way through. When the notary is waiting on a signature, the document is the
    // screen; the sheet carries its own close control for the way out.
    return Stack(
      children: <Widget>[
        session,
        Positioned.fill(
          // **Opaque, or covering is only a look.** A `ColoredBox` paints without hit
          // testing, so a touch landing in a gap in the sheet passes straight through to
          // whatever the Stack draws beneath it — which is the button this sheet exists to
          // replace. The sheet's own controls are hit-tested first; this catches the rest.
          child: GestureDetector(
            behavior: HitTestBehavior.opaque,
            child: sheet,
          ),
        ),
      ],
    );
  }

  Widget _session(BuildContext context, AppL10n l10n) {
    final ThemeData theme = Theme.of(context);

    return ColoredBox(
      key: const Key('session-live-root'),
      color: theme.colorScheme.inverseSurface,
      child: Column(
        children: <Widget>[
          _Header(
            state: state,
            onOpenChat: onOpenChat,
            unreadMessages: unreadMessages,
          ),
          Expanded(
            child: Stack(
              children: <Widget>[
                Positioned.fill(
                  child: KeyedSubtree(
                    key: const Key('session-video-region'),
                    child: video ?? _VideoPlaceholder(notaryName: notaryName),
                  ),
                ),
                // **The notary's other view, tappable to swap** (`WN-204`). Sits above the
                // self-view so the two never overlap, and carries its own label rather than
                // leaving the swap to be discovered — SF-28 forbids hiding an action behind
                // an unannounced gesture.
                if (secondaryView != null && onSwapView != null)
                  Positioned(
                    right: AppSpacing.md,
                    bottom:
                        AppSpacing.md + AppSizing.iconLg * 4 + AppSpacing.sm,
                    child: Semantics(
                      label: swapLabel,
                      button: true,
                      excludeSemantics: true,
                      child: QTapTarget(
                        child: GestureDetector(
                          // **Opaque, so the whole tile is the target.** The default defers
                          // to the child, which means any part of the tile the video does
                          // not paint — letterboxing around a shared screen, or the moment
                          // before the first frame — is dead to touch. On a target this
                          // small that is most of the mis-taps (SF-10).
                          behavior: HitTestBehavior.opaque,
                          onTap: onSwapView,
                          child: SizedBox(
                            width: AppSizing.iconLg * 3,
                            height: AppSizing.iconLg * 4,
                            child: secondaryView,
                          ),
                        ),
                      ),
                    ),
                  ),
                if (selfView != null)
                  Positioned(
                    right: AppSpacing.md,
                    bottom: AppSpacing.md,
                    child: SizedBox(
                      // The picture-in-picture self-view, sized from the FND-1 scale rather
                      // than from a number: three icon-widths across and four tall, which is
                      // roughly a portrait head-and-shoulders.
                      width: AppSizing.iconLg * 3,
                      height: AppSizing.iconLg * 4,
                      child: selfView,
                    ),
                  ),
                // Says what the main view *is*. A shared document and a camera pointed at a
                // desk can look alike on a phone, and SF-07 forbids leaving meaning to the
                // picture alone.
                if (isShowingScreenShare)
                  Positioned(
                    top: AppSpacing.md,
                    left: AppSpacing.md,
                    right: AppSpacing.md,
                    child: _ScreenShareNotice(label: l10n.vidScreenShareNotice),
                  ),
                // **Whose screen is on show is two facts, not one** (`WN-229`). The notice
                // above is about the notary's screen; this one is about the user's own, and
                // it is the more important of the two: somebody who cannot tell they are
                // still sharing is somebody exposing a phone they think is private.
                if (state.isSharingScreen)
                  Positioned(
                    top: isShowingScreenShare
                        ? AppSpacing.md + AppSizing.minTouchTarget
                        : AppSpacing.md,
                    left: AppSpacing.md,
                    right: AppSpacing.md,
                    child: _ScreenShareNotice(
                      label: l10n.vidOwnScreenShareNotice,
                    ),
                  ),
                // FR-VID-07 — the interruption covers the video, because a frozen frame
                // behind a banner reads as the session still running.
                if (state.showsStatusOverlay)
                  Positioned.fill(
                    child: _Interruption(state: state, onRejoin: onRejoin),
                  ),
                // Above everything, including the interruption: a client who cannot see
                // their notary is exactly the one who needs to read what they typed.
                if (chat != null) Positioned.fill(child: chat!),
              ],
            ),
          ),
          // FR-VID-08 — the battery warning, paired with the reassurance so it prompts
          // action rather than panic.
          if (state.isBatteryLow)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
              child: QCard(
                tone: QCardTone.tinted,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      l10n.vidBatteryLowTitle,
                      style: theme.textTheme.titleMedium,
                    ),
                    const SizedBox(height: AppSpacing.xxs),
                    Text(
                      l10n.vidBatteryLowBody,
                      style: theme.textTheme.bodyMedium,
                    ),
                  ],
                ),
              ),
            ),
          // **The signature the notary is waiting for** (`WN-209`). A full-width action
          // above the control row rather than a sixth control: Annex A-2 screen 7 approves
          // five, and this is not a session control — it is the act itself.
          if (signingStatus != null)
            Padding(
              padding: const EdgeInsets.symmetric(
                horizontal: AppSpacing.md,
                vertical: AppSpacing.xxs,
              ),
              child: Semantics(
                liveRegion: true,
                child: Align(
                  alignment: Alignment.center,
                  child: QStatusBadge(
                    label: signingStatus!,
                    tone: signingStatusIsError
                        ? QStatusTone.error
                        : QStatusTone.inProgress,
                  ),
                ),
              ),
            ),
          if (onSign != null)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
              child: QButton.primary(
                label: signActionLabel ?? l10n.vidSignNow,
                onPressed: onSign,
              ),
            ),
          // **The end of the act is not the end of the errand.** Everything the signer came
          // to do is done, and the thing they came for — the notarised document — was
          // reachable only by leaving the session and finding it in the document list. The
          // delivery screen it opens has existed the whole time with nothing linking to it.
          if (onViewDocument != null)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
              child: QButton.primary(
                label: l10n.delViewDocument,
                onPressed: onViewDocument,
              ),
            ),
          // NFR-OFF-05 — says what the user has and that it is enough. Above the controls
          // so it is read before the disabled camera button raises the question.
          if (!hasCamera || !hasMicrophone)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
              child: Text(
                // Both gone is a different sentence from video alone: the user can hear
                // the notary but cannot answer, and that needs a person (SF-26).
                !hasMicrophone
                    ? l10n.vidNoMediaNotice
                    : l10n.vidAudioOnlyNotice,
                textAlign: TextAlign.center,
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onInverseSurface,
                ),
              ),
            ),
          _Controls(
            state: state,
            onToggle: onToggle,
            onHelp: onHelp,
            onLeave: onLeave,
            hasCamera: hasCamera,
            hasMicrophone: hasMicrophone,
            canShareScreen: canShareScreen,
          ),
        ],
      ),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({
    required this.state,
    required this.onOpenChat,
    required this.unreadMessages,
  });

  final NotarialSessionState state;

  /// Opens the message panel (`WN-205`). Null where messaging is unavailable.
  final VoidCallback? onOpenChat;
  final int unreadMessages;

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
                  l10n.vidSessionTitle,
                  style: theme.textTheme.titleMedium?.copyWith(
                    color: theme.colorScheme.onInverseSurface,
                  ),
                ),
              ),
              // **Messages, in the header rather than the control row** (`WN-205`). Annex A-2
              // screen 7 approves five controls along the bottom; adding a sixth would be a
              // deviation from the drawn screen, and this needs none — the header has room and
              // an unread count belongs beside the session's other status.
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
                        // The count is spoken through the Semantics label above; the badge is
                        // the visual half of the same fact, never the only half (SF-07).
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

class _VideoPlaceholder extends StatelessWidget {
  const _VideoPlaceholder({required this.notaryName});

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

/// FR-VID-07 — the interruption, in the words the direction calls for.
class _Interruption extends StatelessWidget {
  const _Interruption({required this.state, required this.onRejoin});

  final NotarialSessionState state;
  final VoidCallback onRejoin;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;

    final (String title, String body) = switch (state.phase) {
      ConnectionPhase.reconnectingSelf => (
        l10n.vidReconnectingTitle,
        l10n.vidReconnectingBody,
      ),
      // **Not yet arrived is not a dropped connection** (`WN-202`). One is a normal wait
      // and the other is an incident; reporting the incident for the wait tells the user
      // something went wrong when nothing has.
      ConnectionPhase.notaryNotJoinedYet => (
        l10n.vidNotaryNotJoinedTitle,
        l10n.vidNotaryNotJoinedBody,
      ),
      // Named as the notary's, so the user does not start restarting their own router.
      ConnectionPhase.waitingForNotary => (
        l10n.vidNotaryDroppedTitle,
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

/// FR-VID-04 — five controls, text-labelled, SF-10 sized.
class _Controls extends StatelessWidget {
  const _Controls({
    required this.state,
    required this.onToggle,
    required this.onHelp,
    required this.onLeave,
    required this.hasCamera,
    required this.hasMicrophone,
    required this.canShareScreen,
  });

  final NotarialSessionState state;
  final void Function(SessionControl) onToggle;
  final VoidCallback onHelp;
  final VoidCallback onLeave;

  /// Whether this device can send video at all (`WN-198`).
  final bool hasCamera;

  /// Whether this device can send audio at all (`WN-200`).
  final bool hasMicrophone;

  /// Whether the screen-share control is drawn at all (`WN-229`).
  final bool canShareScreen;

  Future<void> _leave(BuildContext context) async {
    final AppL10n l10n = context.l10n;
    // SF-24 — leaving mid-act is destructive, so FND-1's component confirms it. Not a
    // hand-rolled dialog: the component is what enforces the safe-option-first ordering
    // and refuses a generic verb.
    final bool confirmed = await QConfirmationDialog.show(
      context,
      title: l10n.vidLeaveTitle,
      consequence: l10n.vidLeaveConsequence,
      confirmLabel: l10n.vidLeaveConfirm,
      cancelLabel: l10n.vidLeaveStay,
    );
    if (confirmed) onLeave();
  }

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final bool shouldReflow =
        MediaQuery.textScalerOf(context).scale(AppSizing.iconMd) >=
        AppSizing.iconLg + AppSpacing.xxs;
    final List<Widget> controls = <Widget>[
      for (final SessionControl control in SessionControl.values)
        if (control != SessionControl.screenShare || canShareScreen)
          _ControlButton(
            key: Key('session-control-${control.name}'),
            control: control,
            isActive: state.isControlActive(control),
            isReflowed: shouldReflow,
            label: switch (control) {
              SessionControl.camera when !hasCamera =>
                l10n.vidControlCameraUnavailable,
              SessionControl.microphone when !hasMicrophone =>
                l10n.vidControlMicUnavailable,
              _ => control.labelOf(
                l10n,
                isActive: state.isControlActive(control),
              ),
            },
            onPressed: switch (control) {
              SessionControl.camera when !hasCamera => null,
              SessionControl.microphone when !hasMicrophone => null,
              SessionControl.help => onHelp,
              SessionControl.leave => () => _leave(context),
              _ => () => onToggle(control),
            },
          ),
    ];

    return ColoredBox(
      key: const Key('session-controls'),
      color: Theme.of(context).colorScheme.inverseSurface,
      child: Padding(
        padding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.sm,
          vertical: AppSpacing.md,
        ),
        child: shouldReflow
            ? SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    for (final Widget control in controls)
                      Padding(
                        padding: const EdgeInsets.only(
                          right: AppSizing.destructiveNeighbourSpacing,
                        ),
                        child: SizedBox(
                          width: AppSizing.iconLg * 4,
                          child: control,
                        ),
                      ),
                  ],
                ),
              )
            : Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  for (final Widget control in controls)
                    Expanded(child: control),
                ],
              ),
      ),
    );
  }
}

class _ControlButton extends StatelessWidget {
  const _ControlButton({
    super.key,
    required this.control,
    required this.isActive,
    required this.isReflowed,
    required this.label,
    required this.onPressed,
  });

  final SessionControl control;
  final bool isActive;
  final bool isReflowed;
  final String label;

  /// Null when the control cannot do anything — the device has no camera.
  final VoidCallback? onPressed;

  String get _asset => switch (control) {
    SessionControl.microphone => QIcons.microphone,
    SessionControl.camera => QIcons.camera,
    SessionControl.speaker => QIcons.speaker,
    SessionControl.screenShare => QIcons.upload,
    SessionControl.help => QIcons.help,
    SessionControl.leave => QIcons.endCall,
  };

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    // **The label is part of the target, not decoration beside it.** SF-10 asks for large
    // targets, and a control whose icon is tappable while its own label is not is one the
    // user taps and nothing happens — on the screen where a mis-tap ends a legal
    // proceeding.
    final bool enabled = onPressed != null;
    final bool destructive = control.isDestructive;
    final Color iconColor = !enabled
        ? theme.disabledColor
        : destructive
        ? theme.colorScheme.error
        : isActive
        ? theme.colorScheme.secondary
        : theme.colorScheme.onInverseSurface;
    final Widget icon = QIcon(
      _asset,
      size: isReflowed ? AppSizing.iconSm : AppSizing.iconMd,
      color: iconColor,
    );
    final Widget text = Text(
      label,
      textAlign: isReflowed ? TextAlign.start : TextAlign.center,
      style: theme.textTheme.labelMedium?.copyWith(
        color: enabled
            ? theme.colorScheme.onInverseSurface
            : theme.disabledColor,
      ),
    );
    return Semantics(
      label: label,
      button: true,
      enabled: enabled,
      excludeSemantics: true,
      child: QTapTarget(
        child: InkWell(
          // Null rather than an empty callback: an InkWell with `onTap: () {}` still
          // ripples, which tells the user something happened when nothing did.
          onTap: onPressed,
          borderRadius: AppRadius.mdAll,
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: AppSpacing.xxs),
            child: isReflowed
                ? Row(
                    children: <Widget>[
                      icon,
                      const SizedBox(width: AppSpacing.xxs),
                      Expanded(child: text),
                    ],
                  )
                : Column(
                    mainAxisSize: MainAxisSize.min,
                    children: <Widget>[
                      icon,
                      const SizedBox(height: AppSpacing.xxs),
                      text,
                    ],
                  ),
          ),
        ),
      ),
    );
  }
}

/// States that the main view is a shared screen (`WN-204`).
class _ScreenShareNotice extends StatelessWidget {
  const _ScreenShareNotice({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return DecoratedBox(
      decoration: BoxDecoration(
        // Readable over whatever the document happens to be — a white page behind white
        // text is the failure this exists to avoid.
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
