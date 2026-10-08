import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/security/q_protected_surface.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/widgets/session_document_queue.dart';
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
    this.onEndSession,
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
    this.documentQueue = const <SessionDocumentRow>[],
    this.onSign,
    this.signActionLabel,
    this.signingStatus,
    this.signingStatusIsError = false,
    this.onViewDocument,
    this.onManageDocuments,
    this.onRetryMedia,
    this.onMediaSettings,
    this.mediaStatus,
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
    this.isConsultation = false,
    this.consultationDocuments = const <ConsultationDocumentEntry>[],
  });

  final NotarialSessionState state;
  final String notaryName;
  final void Function(SessionControl control) onToggle;
  final VoidCallback onHelp;
  final VoidCallback onLeave;
  final Future<void> Function()? onEndSession;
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

  /// Every document in this session, when it carries more than one (`WN-294`).
  final List<SessionDocumentRow> documentQueue;

  final VoidCallback? onSign;
  final String? signActionLabel;
  final String? signingStatus;
  final bool signingStatusIsError;
  final VoidCallback? onViewDocument;
  final VoidCallback? onManageDocuments;
  final VoidCallback? onRetryMedia;
  final VoidCallback? onMediaSettings;
  final String? mediaStatus;

  /// Keeps the notarized document on the phone. Null while there is nothing to keep.
  ///
  /// The route owns the fetch and the password it reveals — the same division
  /// [onViewDocument] already follows — so this only asks for it.
  final VoidCallback? onDownloadDocument;

  /// Whether the download has already happened, so the control says so rather than
  /// offering a second copy of the same file.
  final bool documentDownloaded;

  /// The sealed PDF's password, where it is already known.
  final String? documentPassword;

  /// Whether the password has been put on the clipboard.
  final bool documentPasswordCopied;

  /// Puts the password back on the clipboard.
  final Future<void> Function(String password)? onCopyDocumentPassword;

  /// Turns this device's camera off for the rest of the session (VID-2 AC3).
  ///
  /// Null when there is no camera to give up, which is also when the offer would be
  /// meaningless: an audio-only session cannot fall back to audio only.
  final VoidCallback? onSwitchToAudioOnly;

  /// Whether every signer has signed. The processing panel says "signed", not "waiting".
  final bool isSigningComplete;

  /// Whether the notarized PDF exists on the server yet.
  final bool notarizedPdfReady;

  /// A consultation ends with no document (CON-12): no signing project exists, so the
  /// notarised-PDF block would wait forever. Its ended panel says what is true instead.
  final bool isConsultation;

  /// A consultation's attached documents, view-only (CON-9).
  final List<ConsultationDocumentEntry> consultationDocuments;

  /// Whether the document can be fetched at all. False puts
  /// [documentUnavailableReason] in place of the controls rather than offering one that
  /// would fail.
  final bool isDocumentReady;

  /// Why the document cannot be fetched, when it cannot.
  final String? documentUnavailableReason;

  /// Asks for the document again after a failure. Null while there is nothing to retry.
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
                ? (isConsultation
                      ? _endedConsultation(context, l10n)
                      : _ended(context, l10n))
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

  /// The ended panel for a consultation (CON-12, FR-VID-10): no processing panel, no
  /// document, no password, no "ready by" window — none of them will ever arrive.
  Widget _endedConsultation(BuildContext context, AppL10n l10n) => QFormLayout(
    primaryAction: QButton.primary(
      key: const Key('session-consultation-ended-action'),
      label: l10n.commonContinue,
      onPressed: onDone,
      analyticsAction: 'session_consultation_ended_continue',
    ),
    children: <Widget>[
      Text(
        l10n.vidEndedConsultationTitle,
        style: Theme.of(context).textTheme.headlineMedium,
      ),
      const SizedBox(height: AppSpacing.sm),
      Text(
        l10n.vidEndedConsultationBody,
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

      // **The document is delivered here, not only in the documents list** (`WN-245`,
      // `WN-251`). The session just ended on it; sending the client away to find it
      // again is the step this panel exists to save them.
      //
      // Nothing is drawn until the notarized PDF actually exists — offering to download
      // a file the server has not sealed yet is a control that would fail.
      if (notarizedPdfReady) ...<Widget>[
        const SizedBox(height: AppSpacing.sm),
        if (!isDocumentReady) ...<Widget>[
          // A fetch that could not run says why and offers another go, rather than
          // leaving a dead button and an unexplained absence.
          Text(
            documentUnavailableReason ?? l10n.vidDocumentPreparing,
            style: Theme.of(context).textTheme.bodyMedium,
          ),
          if (onRetryDocument != null) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            QButton.secondary(
              label: l10n.shellRetryAction,
              onPressed: onRetryDocument,
              analyticsAction: 'session_retry_document',
            ),
          ],
        ] else ...<Widget>[
          // **Reading it was the one thing this panel could not do** (`WN-265`). The
          // ended state offered Download and showed the password, and the only control
          // that opened the document at all lived on the live view above — where it handed
          // the file to another app. The reader is here now, beside the file it reads.
          if (onViewDocument != null) ...<Widget>[
            QButton.primary(
              key: const Key('session-read-document'),
              label: l10n.delViewDocument,
              onPressed: onViewDocument,
              analyticsAction: 'session_read_document',
            ),
            if (onDownloadDocument != null)
              const SizedBox(height: AppSpacing.xs),
          ],
          if (onDownloadDocument != null)
            QButton.secondary(
              label: documentDownloaded
                  ? l10n.docPreviewDownloaded
                  : l10n.delDownload,
              // SF-08 — a disabled control says why. Already-downloaded is the only reason
              // this one goes quiet, and the label alone does not carry it to a screen
              // reader.
              onPressed: documentDownloaded ? null : onDownloadDocument,
              disabledReason: documentDownloaded
                  ? l10n.docPreviewDownloaded
                  : null,
              analyticsAction: 'session_download_document',
            ),
        ],
        // The password the sealed PDF will ask for, beside the file rather than after it.
        if (documentPassword case final String password?) ...<Widget>[
          const SizedBox(height: AppSpacing.sm),
          QDocumentPasswordPanel(
            password: password,
            copied: documentPasswordCopied,
            onCopy: () async => onCopyDocumentPassword?.call(password),
          ),
        ],
      ],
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
      onEndSession: onEndSession,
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
      documentQueue: documentQueue,
      onSign: onSign,
      signActionLabel: signActionLabel,
      signingStatus: signingStatus,
      onViewDocument: onViewDocument,
      consultationDocuments: consultationDocuments,
      isConsultation: isConsultation,
      onManageDocuments: onManageDocuments,
      onRetryMedia: onRetryMedia,
      onMediaSettings: onMediaSettings,
      mediaStatus: mediaStatus,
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
