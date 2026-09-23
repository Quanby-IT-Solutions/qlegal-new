import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/security/q_protected_surface.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/delivery/presentation/screens/completion_screen.dart';
import 'package:mobile/features/session/domain/session_state.dart';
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
    this.onDownloadDocument,
    this.documentDownloaded = false,
    this.documentPassword,
    this.documentPasswordCopied = false,
    this.onCopyDocumentPassword,
    this.onSwitchToAudioOnly,
    this.isSigningComplete = false,
    this.notarizedPdfReady = false,
    this.isDocumentReady = true,
    this.documentUnavailableReason,
    this.onRetryDocument,
  });

  final NotarialSessionState state;
  final String notaryName;

  /// Turns this device's camera off for the rest of the session (VID-2 AC3).
  ///
  /// Null when there is no camera to give up, which is also when the offer would be
  /// meaningless: an audio-only session cannot fall back to audio only.
  final VoidCallback? onSwitchToAudioOnly;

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

  /// Keeps the sealed PDF on the phone, without handing it to another app.
  ///
  /// Offered on the same condition as [onViewDocument]: the file exists or neither control
  /// makes sense. Download is not Share — DEL-1's own copy calls it saving to the phone —
  /// so this opens no sheet and the copy is simply there, with no connection needed
  /// (NFR-OFF-04).
  final VoidCallback? onDownloadDocument;

  /// Whether the sealed PDF is already saved on this phone.
  final bool documentDownloaded;

  /// The password that opens the sealed PDF, or null when there is none (`WN-244`).
  ///
  /// The roster has carried it all along. Shown beside the control that hands the file
  /// over, because the viewer that opens will ask for it and the signer has not left the
  /// session to go looking.
  final String? documentPassword;

  /// Whether [documentPassword] is already on the clipboard.
  final bool documentPasswordCopied;

  /// Puts it back on the clipboard. A seam, so the copy is assertable without a channel.
  final Future<void> Function(String password)? onCopyDocumentPassword;

  /// One line about where signing stands: whose turn it is, that a signature was recorded,
  /// that a party declined (`WN-218`).
  ///
  /// **Shown whether or not there is an action.** Most of a signer's time in a session is
  /// spent waiting for someone else, and before this the screen said nothing at all during
  /// it — the same silence that made a missing button impossible to explain (`WN-210`).
  final String? signingStatus;

  /// Whether [signingStatus] reports something that went wrong, rather than progress.
  final bool signingStatusIsError;

  /// Whether this signer has finished everything the act requires (`PAL-20`).
  ///
  /// Mirrors `_journey.stage == SigningStage.complete` on the route. Kept as a plain flag
  /// here rather than the signing feature's own enum, so this screen stays a dumb one.
  final bool isSigningComplete;

  /// Whether the sealed PDF exists (`PAL-20`).
  ///
  /// **Both this and [isSigningComplete] are needed, and neither is the other.** The
  /// notary seals, and the file follows — a session can finish for this signer before the
  /// server has produced the PDF, which is why [_completion] is not offered on
  /// [isSigningComplete] alone.
  final bool notarizedPdfReady;

  /// Whether the sealed PDF has actually been fetched (`PAL-20`).
  ///
  /// **A third, independent gate.** `isSigningComplete` and `notarizedPdfReady` say the
  /// server has the file; this says the phone has it. The server refuses the fetch for a
  /// client after the session ends unless session fees are settled (`WN-232`), so a
  /// document the roster calls "ready" can still fail to open — the route fetches once,
  /// on entering completion, and this reports how that went.
  final bool isDocumentReady;

  /// Why the document is not ready, when it is not (`PAL-20`). Shown on every disabled
  /// control at once — see [CompletionScreen.unavailableReason].
  final String? documentUnavailableReason;

  /// Retries the fetch. Null when [isDocumentReady] is true or the refusal is not one a
  /// retry can fix (`PAL-20`).
  final VoidCallback? onRetryDocument;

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
                ? (isSigningComplete && notarizedPdfReady)
                      ? _completion(context, l10n)
                      : _ended(context, l10n)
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
      if (documentReadyWindow != null) ...<Widget>[
        const SizedBox(height: AppSpacing.sm),
        Text(
          l10n.vidEndedWhen(documentReadyWindow!),
          style: Theme.of(context).textTheme.bodyLarge,
        ),
      ],
    ],
  );

  /// `PAL-20` (QA-DEL-1) — the call ending is not the same fact as the act finishing for
  /// this signer. When it is both over *and* done, the notarised document is the reason
  /// the signer is still on this screen, so it takes over from the plain "it's over" state
  /// above.
  ///
  /// **In place, not a route.** The earlier attempt navigated to `CompletionRoute`, which
  /// read an empty `deliveredDocumentsProvider` and tore the live session down doing it —
  /// see `_shareNotarizedDocument`'s note on the route. Drawing the same screen here,
  /// inside the same [QProtectedSurface] this build wraps everything in, reaches the
  /// notarised-document context without the trip.
  ///
  /// **One session action, offered under two labels.** The route exposes exactly two
  /// handlers for the sealed PDF — [onViewDocument] and [onDownloadDocument] — and
  /// `onViewDocument` is already what "share" does underneath (`WN-240`). So
  /// `CompletionScreen.onShare` reuses it rather than the screen inventing a third path
  /// the session does not have.
  Widget _completion(BuildContext context, AppL10n l10n) => CompletionScreen(
    onViewDocument: onViewDocument ?? _noop,
    onDownload: onDownloadDocument ?? _noop,
    onShare: onViewDocument ?? _noop,
    onBackToHome: onDone,
    // **`isDocumentReady` gates all three, not `onViewDocument`/`onDownloadDocument`
    // being non-null** (`PAL-20`). Those two are non-null the moment the act is complete
    // and sealed, which is also the condition that gets this screen shown at all — but
    // "the server has the file" and "the phone has fetched it" are different facts.
    // `WN-232` still refuses the fetch to a client whose session fee is unsettled, so a
    // roster that says "ready" is not the same as bytes in hand.
    isViewAvailable: isDocumentReady,
    isDownloadAvailable: isDocumentReady,
    isShareAvailable: isDocumentReady,
    unavailableReason: isDocumentReady ? null : documentUnavailableReason,
    onRetry: onRetryDocument,
  );

  static void _noop() {}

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

  /// How much of the session screen the action block below the video may take.
  ///
  /// Half, so a video session stays a video session: the block is capped rather than
  /// allowed to crowd out the thing the parties are actually looking at. It only ever
  /// reaches this cap at the end of a completed act, where the screen is carrying two
  /// actions, a password panel and a notice at once.
  static const double _actionBlockMaxHeightFraction = 0.5;

  Widget _session(BuildContext context, AppL10n l10n) {
    final ThemeData theme = Theme.of(context);

    return LayoutBuilder(
      builder: (BuildContext context, BoxConstraints box) {
        return Column(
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
                    child: video ?? _VideoPlaceholder(notaryName: notaryName),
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
                      child: _ScreenShareNotice(
                        label: l10n.vidScreenShareNotice,
                      ),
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
                  // VID-2 AC3 — the weak-connection offer (`QA-SESS-2` F2).
                  //
                  // **A banner, not an overlay, and not an action.** The session is still
                  // running: the notary is still there and the act is still proceeding, so
                  // this must not cover the video the way an interruption does. It also
                  // must not switch anything by itself — the notary being able to see the
                  // principal is part of what a notarial act *is*, and dropping that is the
                  // user's call to make. Suppressed while a real interruption is on screen,
                  // where it would be advice about a session that is not currently running.
                  if (state.isConnectionWeak &&
                      onSwitchToAudioOnly != null &&
                      !state.showsStatusOverlay)
                    Positioned(
                      left: AppSpacing.md,
                      right: AppSpacing.md,
                      bottom: AppSpacing.md,
                      child: _WeakConnectionNotice(
                        onSwitchToAudioOnly: onSwitchToAudioOnly!,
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
            // **Everything the act turns on lives here, and it grows** (`WN-256`).
            // The status line, the sign action, View document, Download, the password
            // panel and the audio-only notice are all switched on by state, and at the
            // end of a completed act six of them are on screen together. They were
            // inflexible children of this Column, whose only flexible child is the video
            // above: once they stopped fitting the video collapsed to nothing and the
            // Column overflowed anyway — 16 pixels on an iPhone 17, 212 on the smallest
            // supported screen, straight over the password the user needs to open their
            // own document.
            //
            // Capped and scrollable instead. Below the cap this lays out exactly as it
            // did; above it the block scrolls and [_Controls] stays pinned, because the
            // way out of a live session must never be the thing that gets pushed off.
            ConstrainedBox(
              constraints: BoxConstraints(
                maxHeight: box.maxHeight * _actionBlockMaxHeightFraction,
              ),
              child: SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: <Widget>[
                    // FR-VID-08 — the battery warning, paired with the reassurance so it prompts
                    // action rather than panic.
                    if (state.isBatteryLow)
                      Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: AppSpacing.md,
                        ),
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
                          child: Text(
                            signingStatus!,
                            textAlign: TextAlign.center,
                            style: theme.textTheme.bodyMedium?.copyWith(
                              color: signingStatusIsError
                                  ? theme.colorScheme.error
                                  : theme.colorScheme.onSurfaceVariant,
                            ),
                          ),
                        ),
                      ),
                    if (onSign != null)
                      Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: AppSpacing.md,
                        ),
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
                        padding: const EdgeInsets.symmetric(
                          horizontal: AppSpacing.md,
                        ),
                        child: QButton.primary(
                          label: l10n.delViewDocument,
                          onPressed: onViewDocument,
                        ),
                      ),
                    if (onDownloadDocument != null)
                      Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: AppSpacing.md,
                        ),
                        child: QButton.secondary(
                          label: documentDownloaded
                              ? l10n.docPreviewDownloaded
                              : l10n.delDownload,
                          icon: Icons.download_outlined,
                          onPressed: onDownloadDocument,
                        ),
                      ),
                    // Directly under the control that hands the file over: the viewer it opens asks
                    // for this, and a signer who has to go and find it has been sent away from the
                    // session the `WN-240` note exists to keep them in.
                    if (documentPassword case final String password?)
                      Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: AppSpacing.md,
                          vertical: AppSpacing.xs,
                        ),
                        child: QDocumentPasswordPanel(
                          password: password,
                          copied: documentPasswordCopied,
                          onCopy: () async =>
                              await onCopyDocumentPassword?.call(password),
                        ),
                      ),
                    // NFR-OFF-05 — says what the user has and that it is enough. Above the controls
                    // so it is read before the disabled camera button raises the question.
                    if (!hasCamera || !hasMicrophone)
                      Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: AppSpacing.md,
                        ),
                        child: Text(
                          // Both gone is a different sentence from video alone: the user can hear
                          // the notary but cannot answer, and that needs a person (SF-26).
                          !hasMicrophone
                              ? l10n.vidNoMediaNotice
                              : l10n.vidAudioOnlyNotice,
                          textAlign: TextAlign.center,
                          style: theme.textTheme.bodySmall,
                        ),
                      ),
                  ],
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
        );
      },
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
      child: Row(
        children: <Widget>[
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(l10n.vidSessionTitle, style: theme.textTheme.titleMedium),
                // The digits are for the eye; the label is for the ear. Eight digits
                // announced one at a time is noise (SF-30).
                Semantics(
                  label: state.spokenElapsedOf(l10n),
                  excludeSemantics: true,
                  child: Text(
                    NotarialSessionState.formatElapsed(state.elapsed),
                    style: theme.textTheme.bodyMedium,
                  ),
                ),
              ],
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
                    child: const Icon(Icons.forum_outlined),
                  ),
                ),
              ),
            ),
          // Words as well as the dot — a coloured indicator alone says nothing (SF-07).
          Row(
            children: <Widget>[
              Icon(
                Icons.lock_outline,
                size: AppSizing.iconSm,
                color: theme.colorScheme.primary,
              ),
              const SizedBox(width: AppSpacing.xxs),
              Text(l10n.vidSessionSecure, style: theme.textTheme.bodyMedium),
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
    // **An empty name is a blank grey box, and that is what shipped** (`QA-SESS-2` F5).
    // Nothing on the session route ever passes a notary name — the lobby does not carry
    // one, the server's session state does not return one, and the roster is only read
    // after the call is up — so `notaryName` was always `''` and this drew nothing at all
    // while the user waited for the first frame. Falling back to the waiting copy says
    // what is happening instead of leaving them looking at an empty panel; the name is
    // still used when a caller has one.
    final String label = notaryName.trim().isEmpty
        ? context.l10n.vidNotaryNotJoinedTitle
        : notaryName;
    return ColoredBox(
      color: theme.colorScheme.surfaceContainerHighest,
      child: Center(
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.md),
          child: Text(
            label,
            textAlign: TextAlign.center,
            style: theme.textTheme.titleLarge,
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
      child: SingleChildScrollView(
        // Scrolls (SF-03). At 150% with a longer translation the message, the counter and
        // the rejoin action are together taller than the space between the header and
        // the controls — and the rejoin action is the one thing that must stay reachable.
        padding: AppLayout.pagePadding,
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: <Widget>[
            Semantics(
              liveRegion: true,
              label: '$title. $body',
              excludeSemantics: true,
              child: Column(
                children: <Widget>[
                  Text(
                    title,
                    textAlign: TextAlign.center,
                    style: theme.textTheme.headlineSmall,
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
            // The attempt counter appears only while the app is actually retrying —
            // showing "attempt 1 of 3" when the notary dropped would suggest the app was
            // doing something it is not.
            if (state.phase == ConnectionPhase.reconnectingSelf) ...<Widget>[
              const SizedBox(height: AppSpacing.md),
              Text(
                l10n.vidReconnectingAttempt(
                  state.reconnectAttempt,
                  // The media client's own limit when it has reported one, this app's
                  // expectation only until then (`QA-SESS-2` F1).
                  state.reconnectAttemptsShown,
                ),
                style: theme.textTheme.bodyMedium,
              ),
              const SizedBox(height: AppSpacing.md),
              const CircularProgressIndicator(),
            ],
            if (state.phase == ConnectionPhase.reconnectFailed) ...<Widget>[
              const SizedBox(height: AppSpacing.lg),
              QButton.primary(
                label: l10n.vidRejoin,
                onPressed: onRejoin,
                analyticsAction: 'session_rejoin',
              ),
            ],
          ],
        ),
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

  static IconData iconFor(SessionControl control, {required bool isActive}) =>
      switch (control) {
        SessionControl.microphone => isActive ? Icons.mic : Icons.mic_off,
        SessionControl.camera => isActive ? Icons.videocam : Icons.videocam_off,
        SessionControl.speaker => isActive ? Icons.volume_up : Icons.volume_off,
        SessionControl.screenShare =>
          isActive ? Icons.stop_screen_share : Icons.screen_share,
        SessionControl.help => Icons.chat_bubble_outline,
        SessionControl.leave => Icons.call_end,
      };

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

    return Padding(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.sm,
        vertical: AppSpacing.md,
      ),
      child: Row(
        children: <Widget>[
          for (final SessionControl control in SessionControl.values)
            // **Not drawn where it cannot work** (`WN-229`). iOS has no Broadcast Upload
            // Extension yet, so the row is five controls there and six on Android — which
            // is also what keeps the approved five intact on the platform this was drawn
            // for.
            if (control != SessionControl.screenShare || canShareScreen)
              // `Expanded`, so the five share the width evenly and a long label wraps
              // rather than pushing its neighbour off the screen — which is what happened
              // at +40% message length before this.
              Expanded(
                child: _ControlButton(
                  control: control,
                  isActive: state.isControlActive(control),
                  // **The camera says "No camera" rather than "Camera off"** (`WN-198`).
                  // Those are different facts: one is a choice the user made and can undo,
                  // the other is the device, and offering the first for the second is a
                  // control that cannot succeed (WN-089).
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
                  // SF-08 — a disabled control explains itself, and this one's explanation
                  // is its own label plus the notice above the controls.
                  onPressed: switch (control) {
                    // SF-08 — a disabled control explains itself, and each of these does so
                    // in its own label plus the notice above the row.
                    SessionControl.camera when !hasCamera => null,
                    SessionControl.microphone when !hasMicrophone => null,
                    SessionControl.help => onHelp,
                    SessionControl.leave => () => _leave(context),
                    _ => () => onToggle(control),
                  },
                ),
              ),
        ],
      ),
    );
  }
}

class _ControlButton extends StatelessWidget {
  const _ControlButton({
    required this.control,
    required this.isActive,
    required this.label,
    required this.onPressed,
  });

  final SessionControl control;
  final bool isActive;
  final String label;

  /// Null when the control cannot do anything — the device has no camera.
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);

    // **The label is part of the target, not decoration beside it.** SF-10 asks for large
    // targets, and a control whose icon is tappable while its own label is not is one the
    // user taps and nothing happens — on the screen where a mis-tap ends a legal
    // proceeding.
    final bool enabled = onPressed != null;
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
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                Icon(
                  _Controls.iconFor(control, isActive: isActive),
                  // Dimmed **as well as** relabelled and untappable — never colour alone
                  // (SF-07). The words are what carry it.
                  color: !enabled
                      ? theme.disabledColor
                      : control.isDestructive
                      ? theme.colorScheme.error
                      : null,
                ),
                const SizedBox(height: AppSpacing.xxs),
                // **The label, always.** FR-VID-04 and SF-07 both prohibit icons alone.
                Text(
                  label,
                  textAlign: TextAlign.center,
                  style: theme.textTheme.labelMedium,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// States that the main view is a shared screen (`WN-204`).
/// VID-2 AC3 — the offer made when this device's link has been poor for a while.
///
/// **The criterion's word is "fallback", and this is deliberately not an automatic one.**
/// A remote notarial act requires the notary to see the principal; a client whose video
/// disappears on its own has had the nature of the proceeding changed for them without
/// being asked. So the app measures, says so, and offers — and the camera control turns
/// video back on afterwards, because this is a choice rather than a verdict about the
/// hardware.
class _WeakConnectionNotice extends StatelessWidget {
  const _WeakConnectionNotice({required this.onSwitchToAudioOnly});

  final VoidCallback onSwitchToAudioOnly;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return DecoratedBox(
      decoration: BoxDecoration(
        // Same treatment as the screen-share notice: readable over whatever the video
        // happens to be showing, which on this screen is often a white document.
        color: theme.colorScheme.inverseSurface.withValues(alpha: 0.92),
        borderRadius: AppRadius.smAll,
      ),
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.sm),
        child: Semantics(
          // Announced when it appears, because the user it is written for is the one who
          // cannot see the screen freeze for themselves.
          liveRegion: true,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              Text(
                l10n.vidWeakConnectionTitle,
                textAlign: TextAlign.center,
                style: theme.textTheme.titleSmall?.copyWith(
                  color: theme.colorScheme.onInverseSurface,
                ),
              ),
              const SizedBox(height: AppSpacing.xxs),
              Text(
                l10n.vidWeakConnectionBody,
                textAlign: TextAlign.center,
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onInverseSurface,
                ),
              ),
              const SizedBox(height: AppSpacing.sm),
              // **Filled with the banner's own text colour, not the stock outline.** The
              // secondary button is drawn for light surfaces: primary-coloured label and
              // border, which on this inverse surface read as purple on dark purple and
              // were close to invisible on a device. Still `secondary`, so the screen keeps
              // its one primary action (DES-28); only its colours are lifted for this
              // banner. `onInverseSurface` flips with the banner in dark mode, where the
              // banner turns light, so the button stays the high-contrast element in both.
              Theme(
                data: theme.copyWith(
                  outlinedButtonTheme: OutlinedButtonThemeData(
                    style: OutlinedButton.styleFrom(
                      backgroundColor: theme.colorScheme.onInverseSurface,
                      foregroundColor: theme.colorScheme.primary,
                      side: BorderSide.none,
                    ).merge(theme.outlinedButtonTheme.style),
                  ),
                ),
                child: QButton.secondary(
                  label: l10n.vidWeakConnectionAction,
                  onPressed: onSwitchToAudioOnly,
                  analyticsAction: 'switch_to_audio_only',
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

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
        borderRadius: AppRadius.smAll,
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
