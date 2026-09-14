import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/security/q_protected_surface.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/widgets/session_live_view.dart';
import 'package:mobile/features/session/presentation/widgets/session_processing_panel.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The protected notarial-session route surface.
///
/// This class owns phase selection and overlay orchestration. Provider-owned media and
/// immutable session values are passed through to focused presentation widgets.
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
  final VoidCallback onLeave;
  final VoidCallback onRejoin;
  final VoidCallback onDone;
  final bool isAvailable;
  final String? documentReadyWindow;
  final Widget? video;
  final Widget? selfView;
  final bool hasCamera;
  final bool hasMicrophone;
  final Widget? secondaryView;
  final VoidCallback? onSwapView;
  final String? swapLabel;
  final bool isShowingScreenShare;
  final bool canShareScreen;
  final Widget? chat;
  final VoidCallback? onOpenChat;
  final int unreadMessages;
  final Widget? signing;
  final VoidCallback? onSign;
  final String? signActionLabel;
  final String? signingStatus;
  final bool signingStatusIsError;
  final VoidCallback? onViewDocument;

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
                : _live(),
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

  Widget _live() {
    final Widget session = SessionLiveView(
      state: state,
      notaryName: notaryName,
      onToggle: onToggle,
      onHelp: onHelp,
      onLeave: onLeave,
      onRejoin: onRejoin,
      hasCamera: hasCamera,
      hasMicrophone: hasMicrophone,
      canShareScreen: canShareScreen,
      isShowingScreenShare: isShowingScreenShare,
      unreadMessages: unreadMessages,
      signingStatusIsError: signingStatusIsError,
      video: video,
      selfView: selfView,
      secondaryView: secondaryView,
      onSwapView: onSwapView,
      swapLabel: swapLabel,
      chat: chat,
      onOpenChat: onOpenChat,
      onSign: onSign,
      signActionLabel: signActionLabel,
      signingStatus: signingStatus,
      onViewDocument: onViewDocument,
    );
    final Widget? sheet = signing;
    if (sheet == null) return session;

    return Stack(
      children: <Widget>[
        session,
        Positioned.fill(
          child: GestureDetector(
            behavior: HitTestBehavior.opaque,
            child: sheet,
          ),
        ),
      ],
    );
  }
}
