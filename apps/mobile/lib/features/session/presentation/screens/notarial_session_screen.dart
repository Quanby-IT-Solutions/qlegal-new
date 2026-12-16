import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/security/q_protected_surface.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/data/http_session_join.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/domain/signing_journey.dart';
import 'package:mobile/features/session/presentation/widgets/consultation_share_controller.dart';
import 'package:mobile/features/session/presentation/widgets/session_document_queue.dart';
import 'package:mobile/features/session/presentation/widgets/session_live_view.dart';
import 'package:mobile/features/session/presentation/widgets/session_panels.dart';
import 'package:mobile/features/session/presentation/widgets/session_stage_tiles.dart';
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
    this.onCloseChat,
    this.people = const <SessionPerson>[],
    this.appointmentTitle,
    this.isGuest = false,
    this.mainTile,
    this.strip = const <SessionStageTile>[],
    this.onPin,
    this.documents = const <SessionDocumentRow>[],
    this.notice,
    this.moreSections = const <Widget>[],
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
    this.extension,
    this.recordingNotice,
    this.recordingFailed = false,
    this.onDownloadDocument,
    this.documentDownloaded = false,
    this.onSwitchToAudioOnly,
    this.endedOutcome = SessionOutcome.unknown,
    this.notarizedPdfReady = false,
    this.isDocumentReady = true,
    this.documentUnavailableReason,
    this.onRetryDocument,
    this.sealedDocuments = const <SessionSealedDocument>[],
    this.isConsultation = false,
    this.isHost = false,
    this.consultationDocuments = const <ConsultationDocumentEntry>[],
    this.consultationShare,
    this.consultationEntryOf,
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
  final VoidCallback? onCloseChat;
  final List<SessionPerson> people;
  final String? appointmentTitle;
  final bool isGuest;
  final SessionStageTile? mainTile;
  final List<SessionStageTile> strip;
  final ValueChanged<String>? onPin;
  final List<SessionDocumentRow> documents;
  final Widget? notice;
  final List<Widget> moreSections;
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

  /// The "Add 30 minutes" card (FLOW-4), drawn first in the dock. Null: nothing owed.
  final Widget? extension;

  /// The recording consent notice, or why there is no recording.
  final String? recordingNotice;

  /// [recordingNotice] says the recording did not start.
  final bool recordingFailed;

  /// Keeps the notarized document on the phone. Null while there is nothing to keep.
  ///
  /// The route owns the fetch and the password it reveals — the same division
  /// [onViewDocument] already follows — so this only asks for it.
  final VoidCallback? onDownloadDocument;

  /// Whether the download has already happened, so the control says so rather than
  /// offering a second copy of the same file.
  final bool documentDownloaded;

  /// Turns this device's camera off for the rest of the session (VID-2 AC3).
  ///
  /// Null when there is no camera to give up, which is also when the offer would be
  /// meaningless: an audio-only session cannot fall back to audio only.
  final VoidCallback? onSwitchToAudioOnly;

  /// How the act stood when the session ended (FLOW-4). Only [SessionOutcome.signed]
  /// draws the "everyone has signed" checklist and the document controls; the default
  /// claims nothing, so a caller that does not know cannot report a signing that did not
  /// happen.
  final SessionOutcome endedOutcome;

  /// Whether the notarized PDF exists on the server yet.
  final bool notarizedPdfReady;

  /// A consultation ends with no document (CON-12): no signing project exists, so the
  /// notarised-PDF block would wait forever. Its ended panel says what is true instead.
  final bool isConsultation;

  /// The viewer hosts the session: the notary, or the lawyer (MQA-10).
  final bool isHost;

  /// A consultation's attached documents, view-only (CON-9).
  final List<ConsultationDocumentEntry> consultationDocuments;

  /// The live document list and the client's share action (CON-10). Null on a
  /// notarisation and before the route has built it.
  final ConsultationShareController? consultationShare;
  final ConsultationDocumentEntry Function(SessionDocument)?
  consultationEntryOf;

  /// Whether the document can be fetched at all. False puts
  /// [documentUnavailableReason] in place of the controls rather than offering one that
  /// would fail.
  final bool isDocumentReady;

  /// Why the document cannot be fetched, when it cannot.
  final String? documentUnavailableReason;

  /// Asks for the document again after a failure. Null while there is nothing to retry.
  final VoidCallback? onRetryDocument;

  /// Every document of a several-document act, each with its own file and password
  /// (MUL-6). Empty for one document, which keeps the single layout above.
  final List<SessionSealedDocument> sealedDocuments;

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
                      : endedOutcome == SessionOutcome.signed
                      ? _ended(context, l10n)
                      : _endedWithoutDocument(context, l10n))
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

  /// The ended panel when this session produced no notarised document, or it is not
  /// known whether it did (FLOW-4): no checklist, no document controls, no "ready by"
  /// window. Get help is offered only when signing is known to be unfinished, the one
  /// case with something left to sort out.
  Widget _endedWithoutDocument(BuildContext context, AppL10n l10n) =>
      QFormLayout(
        primaryAction: QButton.primary(
          key: const Key('session-ended-action'),
          label: l10n.commonContinue,
          onPressed: onDone,
          analyticsAction: 'session_ended_continue',
        ),
        secondaryAction: endedOutcome == SessionOutcome.unfinished
            ? QButton.tertiary(
                key: const Key('session-ended-help'),
                label: l10n.docListGetHelp,
                onPressed: onHelp,
                fullWidth: true,
                analyticsAction: 'session_ended_help',
              )
            : null,
        children: <Widget>[
          Text(
            l10n.vidEndedTitle,
            style: Theme.of(context).textTheme.headlineMedium,
          ),
          const SizedBox(height: AppSpacing.sm),
          Text(
            switch (endedOutcome) {
              SessionOutcome.unfinished => l10n.vidEndedUnfinishedBody,
              SessionOutcome.declined => l10n.vidEndedDeclinedBody,
              SessionOutcome.signed ||
              SessionOutcome.unknown => l10n.vidEndedUnknownBody,
            },
            key: const Key('session-ended-body'),
            style: Theme.of(context).textTheme.bodyLarge,
          ),
        ],
      );

  /// Whether every document of the act is on the phone, so the ended panel can say so
  /// instead of "still getting it" beside the controls that open it.
  bool get _endedDocumentReady => sealedDocuments.length > 1
      ? sealedDocuments.every((SessionSealedDocument d) => d.isReady)
      : notarizedPdfReady && isDocumentReady;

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
      Text(
        _endedDocumentReady ? l10n.vidEndedReadyBody : l10n.vidEndedBody,
        style: Theme.of(context).textTheme.bodyLarge,
      ),
      const SizedBox(height: AppSpacing.lg),
      SessionProcessingPanel(
        signedLabel: _endedDocumentReady
            ? l10n.vidEndedAllSigned
            : l10n.vidSignAllDone,
        preparingLabel: l10n.vidDocumentPreparing,
        readyLabel: l10n.vidEndedDocumentReady,
        isDocumentReady: _endedDocumentReady,
      ),

      // **The document is delivered here, not only in the documents list** (`WN-245`,
      // `WN-251`). The session just ended on it; sending the client away to find it
      // again is the step this panel exists to save them.
      //
      // Nothing is drawn until the notarized PDF actually exists — offering to download
      // a file the server has not sealed yet is a control that would fail.
      if (sealedDocuments.length > 1)
        // **Every sealed document in the act** (MUL-6). One per card, each with its own
        // state: a document still sealing says so without holding back the one that is
        // ready, and a refusal on one leaves the other offered.
        for (final SessionSealedDocument document
            in sealedDocuments) ...<Widget>[
          const SizedBox(height: AppSpacing.sm),
          QSoftCard(
            key: Key('session-sealed-${document.fileObjectId}'),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                Semantics(
                  header: true,
                  child: Text(
                    document.name,
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                ),
                const SizedBox(height: AppSpacing.xs),
                ..._documentControls(
                  context,
                  l10n,
                  keySuffix: '-${document.fileObjectId}',
                  isReady: document.isReady,
                  unavailableReason: document.unavailableReason,
                  onRetry: document.onRetry,
                  onView: document.onView,
                  onDownload: document.onDownload,
                  downloaded: document.downloaded,
                ),
              ],
            ),
          ),
        ]
      else if (notarizedPdfReady) ...<Widget>[
        const SizedBox(height: AppSpacing.sm),
        ..._documentControls(
          context,
          l10n,
          keySuffix: '',
          isReady: isDocumentReady,
          unavailableReason: documentUnavailableReason,
          onRetry: onRetryDocument,
          onView: onViewDocument,
          onDownload: onDownloadDocument,
          downloaded: documentDownloaded,
        ),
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

  /// One document's controls on the ended panel: why it is not here yet (and a retry
  /// when one can help), or Read and Download. Shared by the single
  /// layout and each card of a several-document act (MUL-6), so the two cannot drift.
  List<Widget> _documentControls(
    BuildContext context,
    AppL10n l10n, {
    required String keySuffix,
    required bool isReady,
    required String? unavailableReason,
    required VoidCallback? onRetry,
    required VoidCallback? onView,
    required VoidCallback? onDownload,
    required bool downloaded,
  }) => <Widget>[
    if (!isReady) ...<Widget>[
      // A fetch that could not run says why and offers another go, rather than
      // leaving a dead button and an unexplained absence.
      Text(
        unavailableReason ?? l10n.vidDocumentPreparing,
        style: Theme.of(context).textTheme.bodyMedium,
      ),
      if (onRetry != null) ...<Widget>[
        const SizedBox(height: AppSpacing.xs),
        QButton.secondary(
          key: Key('session-retry-document$keySuffix'),
          label: l10n.shellRetryAction,
          onPressed: onRetry,
          analyticsAction: 'session_retry_document',
        ),
      ],
    ] else ...<Widget>[
      // **Reading it was the one thing this panel could not do** (`WN-265`). The
      // reader is here, beside the file it reads.
      if (onView != null) ...<Widget>[
        QButton.primary(
          key: Key('session-read-document$keySuffix'),
          label: l10n.delViewDocument,
          onPressed: onView,
          analyticsAction: 'session_read_document',
        ),
        if (onDownload != null) const SizedBox(height: AppSpacing.xs),
      ],
      if (onDownload != null)
        QButton.secondary(
          key: Key('session-download-document$keySuffix'),
          label: downloaded ? l10n.docPreviewDownloaded : l10n.delDownload,
          // SF-08 — a disabled control says why. Already-downloaded is the only reason
          // this one goes quiet, and the label alone does not carry it to a screen
          // reader.
          onPressed: downloaded ? null : onDownload,
          disabledReason: downloaded ? l10n.docPreviewDownloaded : null,
          analyticsAction: 'session_download_document',
        ),
    ],
  ];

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
      onCloseChat: onCloseChat,
      people: people,
      appointmentTitle: appointmentTitle,
      isGuest: isGuest,
      mainTile: mainTile,
      strip: strip,
      onPin: onPin,
      documents: documents,
      notice: notice,
      moreSections: moreSections,
      documentQueue: documentQueue,
      onSign: onSign,
      signActionLabel: signActionLabel,
      signingStatus: signingStatus,
      onViewDocument: onViewDocument,
      consultationDocuments: consultationDocuments,
      consultationShare: consultationShare,
      consultationEntryOf: consultationEntryOf,
      isConsultation: isConsultation,
      isHost: isHost,
      onManageDocuments: onManageDocuments,
      onRetryMedia: onRetryMedia,
      onMediaSettings: onMediaSettings,
      mediaStatus: mediaStatus,
      extension: extension,
      recordingNotice: recordingNotice,
      recordingFailed: recordingFailed,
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

/// One document of a several-document act on the ended panel (MUL-6).
class SessionSealedDocument {
  const SessionSealedDocument({
    required this.fileObjectId,
    required this.name,
    required this.isReady,
    this.unavailableReason,
    this.onRetry,
    this.onView,
    this.onDownload,
    this.downloaded = false,
  });

  final String fileObjectId;

  /// Its own name, or "Document N" when the server gave none.
  final String name;

  /// Whether the phone holds the sealed bytes, so Read and Download can be offered.
  final bool isReady;

  /// Why it is not offered yet: still sealing, still fetching, or refused.
  final String? unavailableReason;
  final VoidCallback? onRetry;
  final VoidCallback? onView;
  final VoidCallback? onDownload;
  final bool downloaded;
}
