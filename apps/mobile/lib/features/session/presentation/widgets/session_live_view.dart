import 'dart:math' as math;

import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_theme_extensions.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/session/data/consultation_share.dart';
import 'package:mobile/features/session/data/http_session_join.dart';
import 'package:mobile/features/session/presentation/widgets/session_extension_card.dart';
import 'package:mobile/features/session/presentation/widgets/session_lobby_sections.dart';
import 'package:mobile/features/session/presentation/widgets/consultation_share_controller.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/widgets/session_document_queue.dart';
import 'package:mobile/features/session/presentation/widgets/session_live_controls.dart';
import 'package:mobile/features/session/presentation/widgets/session_live_stage.dart';
import 'package:mobile/features/session/presentation/widgets/session_panels.dart';
import 'package:mobile/features/session/presentation/widgets/session_stage_tiles.dart';
import 'package:mobile/features/session/presentation/widgets/session_sheet_chrome.dart';
import 'package:mobile/features/session/presentation/widgets/session_tab_bar.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Pure presentation for an active or interrupted notarial session.
class SessionLiveView extends StatelessWidget {
  const SessionLiveView({
    super.key,
    required this.state,
    required this.notaryName,
    required this.onToggle,
    required this.onHelp,
    required this.onLeave,
    this.onEndSession,
    required this.onRejoin,
    required this.hasCamera,
    required this.hasMicrophone,
    required this.canShareScreen,
    required this.isShowingScreenShare,
    required this.unreadMessages,
    required this.signingStatusIsError,
    this.video,
    this.selfView,
    this.secondaryView,
    this.onSwapView,
    this.swapLabel,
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
    this.onSign,
    this.signActionLabel,
    this.signingStatus,
    this.onViewDocument,
    this.documentQueue = const <SessionDocumentRow>[],
    this.consultationDocuments = const <ConsultationDocumentEntry>[],
    this.consultationShare,
    this.consultationEntryOf,
    this.isConsultation = false,
    this.isHost = false,
    this.onManageDocuments,
    this.onRetryMedia,
    this.onMediaSettings,
    this.mediaStatus,
    this.extension,
    this.recordingNotice,
    this.recordingFailed = false,
  });

  final NotarialSessionState state;
  final String notaryName;
  final void Function(SessionControl) onToggle;
  final VoidCallback onHelp;
  final VoidCallback onLeave;
  final Future<void> Function()? onEndSession;
  final VoidCallback onRejoin;
  final bool hasCamera;
  final bool hasMicrophone;
  final bool canShareScreen;
  final bool isShowingScreenShare;
  final int unreadMessages;
  final bool signingStatusIsError;
  final Widget? video;
  final Widget? selfView;
  final Widget? secondaryView;
  final VoidCallback? onSwapView;
  final String? swapLabel;
  final Widget? chat;
  final VoidCallback? onOpenChat;
  final VoidCallback? onCloseChat;

  /// Everyone in the call, for the People tab.
  final List<SessionPerson> people;
  final String? appointmentTitle;
  final bool isGuest;

  /// Who is on the main stage, for the name written over it.
  final SessionStageTile? mainTile;

  /// The others, when three or more are in the call.
  final List<SessionStageTile> strip;
  final ValueChanged<String>? onPin;

  /// Every document of the session, for the Documents panel.
  final List<SessionDocumentRow> documents;

  /// Drawn under the header: something waiting to be answered.
  final Widget? notice;
  final List<Widget> moreSections;
  final VoidCallback? onSign;
  final String? signActionLabel;
  final String? signingStatus;
  final VoidCallback? onViewDocument;

  /// Every document in this session, when it carries more than one (`WN-294`).
  ///
  /// Empty for the ordinary case, and the card is not drawn: one document needs no
  /// list and no numbering. The caller decides, because only it knows how many there
  /// are — this draws whatever it is handed.
  final List<SessionDocumentRow> documentQueue;

  /// A consultation's attached documents, view-only (CON-9). Empty for a notarisation.
  final List<ConsultationDocumentEntry> consultationDocuments;

  /// The live list, and the client's way of sharing into it (CON-10). When set, the sheet
  /// draws [ConsultationShareController.documents] through [consultationEntryOf] instead of
  /// the fixed [consultationDocuments], so a shared document appears without leaving.
  final ConsultationShareController? consultationShare;
  final ConsultationDocumentEntry Function(SessionDocument)?
  consultationEntryOf;

  /// Words the shared live view for a consultation (CON-9).
  final bool isConsultation;

  /// The viewer is the notary or the lawyer hosting the session (MQA-10).
  final bool isHost;
  final VoidCallback? onManageDocuments;
  final VoidCallback? onRetryMedia;
  final VoidCallback? onMediaSettings;
  final String? mediaStatus;

  /// The "Add 30 minutes" card (FLOW-4). Raised as a sheet in place of the controls while
  /// a block is owed; after "Later", **first in the dock**: it is the one thing that keeps
  /// the session going, so it sits above the signing status.
  final Widget? extension;

  /// Drawn under the header for as long as it is set.
  final String? recordingNotice;

  /// The notice says the recording did not start, so it is drawn as a warning.
  final bool recordingFailed;

  /// The largest text size the room draws at ([AppSizing.maxFixedTextScale]).
  ///
  /// The room cannot scroll (VID2: the controls are never inside a scroll view), so its
  /// header, dock and controls share the height with the video. At the iPhone's largest
  /// setting (about 3.1) those alone were taller than the phone: the controls overflowed
  /// and the help button sat on End.
  static const double maxTextScale = AppSizing.maxFixedTextScale;

  /// The video left above the extension sheet: a strip, so the call is still visibly on
  /// (Miguel 10/29, after 120 dp clipped "Pay cash" on a 375x667 phone). With it the whole
  /// card and Later fit without scrolling there at 100%.
  static const double _minVideoUnderSheet = 48;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return MediaQuery.withClampedTextScaling(
      maxScaleFactor: maxTextScale,
      child: _ExtensionSheetSwitch(
        owed: extension != null,
        builder: (BuildContext context, bool raised, VoidCallback lower) =>
            _PanelSwitch(
              builder: (BuildContext context, _Panel? panel, show) => _room(
                context,
                theme,
                l10n,
                panel: chat == null ? panel : null,
                show: show,
                // Not over an open panel: it needs the room, and the sheet comes
                // back when it closes.
                lowerSheet: raised && chat == null && panel == null
                    ? lower
                    : null,
              ),
            ),
      ),
    );
  }

  Widget _room(
    BuildContext context,
    ThemeData theme,
    AppL10n l10n, {
    required _Panel? panel,
    required ValueChanged<_Panel?> show,
    VoidCallback? lowerSheet,
  }) {
    return ColoredBox(
      key: const Key('session-live-root'),
      color: theme.colorScheme.surfaceContainerLowest,
      child: Column(
        children: <Widget>[
          Expanded(
            child: Stack(
              children: <Widget>[
                Positioned.fill(
                  child: Column(
                    children: <Widget>[
                      SessionLiveHeader(
                        isConsultation: isConsultation,
                        roleLabel: _roleLabel,
                        appointmentTitle: appointmentTitle,
                        onBack: () => confirmLeaveSession(
                          context,
                          isConsultation: isConsultation,
                          onLeave: onLeave,
                        ),
                      ),
                      if (recordingNotice case final String line)
                        _recordingLine(context, theme, line),
                      if (notice case final Widget waiting)
                        Padding(
                          padding: const EdgeInsets.symmetric(
                            horizontal: AppSpacing.xs,
                          ),
                          // Capped, so a long notice never takes the video's height.
                          child: ConstrainedBox(
                            constraints: BoxConstraints(
                              maxHeight:
                                  MediaQuery.sizeOf(context).height * 0.2,
                            ),
                            child: SingleChildScrollView(child: waiting),
                          ),
                        ),
                      // **The dock is capped against the space it shares with the video** (MQA-5
                      // F4), not against the screen. At large text on a small phone the header and
                      // the controls had already taken most of the screen, and 40% of the screen was
                      // most of what was left: the notary's video was 24 pt on a 375x667 phone at
                      // 200%. Half of the space between header and controls, at most, so the video
                      // always keeps the other half; the dock scrolls past that, as before.
                      // The web's compact stage: one rounded dark card holding the video, what
                      // is asked of you, and the call controls.
                      Expanded(
                        child: Padding(
                          padding: const EdgeInsets.fromLTRB(
                            AppSpacing.xs,
                            0,
                            AppSpacing.xs,
                            AppSpacing.xs,
                          ),
                          child: ClipRRect(
                            borderRadius: const BorderRadius.all(
                              Radius.circular(AppRadius.card),
                            ),
                            child: ColoredBox(
                              color: AppPalette.black,
                              child: Column(
                                children: <Widget>[
                                  Expanded(
                                    child: LayoutBuilder(
                                      builder: (BuildContext context, BoxConstraints space) => Column(
                                        children: <Widget>[
                                          Expanded(child: _stage(l10n)),
                                          if (strip.isNotEmpty &&
                                              lowerSheet == null)
                                            SessionStageStrip(
                                              tiles: strip,
                                              onPin: onPin ?? (_) {},
                                            ),
                                          // **Not while the chat is open** (MQA-5 F3). The room cannot scroll,
                                          // so the keyboard takes its height from this column; with the dock
                                          // still standing the stage the chat is drawn in was squeezed to
                                          // nothing and the column overflowed. The chat covers the stage and has
                                          // its own Close; the dock returns with it.
                                          // While the extension sheet is up the dock waits behind it: the
                                          // block is over, nothing else in the dock can go ahead until it is
                                          // paid, and every line here would come out of the video.
                                          if (lowerSheet == null)
                                            _dock(
                                              context,
                                              theme,
                                              l10n,
                                              maxHeight: math.max(
                                                0,
                                                math.min(
                                                      MediaQuery.sizeOf(
                                                            context,
                                                          ).height *
                                                          0.4,
                                                      space.maxHeight / 2,
                                                    ) -
                                                    AppSpacing.xs,
                                              ),
                                            ),
                                          // Sized against the room's own space, as the dock is: everything but
                                          // a strip of video, and never less than half.
                                          if (lowerSheet != null)
                                            _extensionSheet(
                                              context,
                                              theme,
                                              l10n,
                                              onLater: lowerSheet,
                                              maxHeight: math.max(
                                                space.maxHeight -
                                                    _minVideoUnderSheet,
                                                space.maxHeight / 2,
                                              ),
                                            ),
                                        ],
                                      ),
                                    ),
                                  ),
                                  if (lowerSheet == null)
                                    SessionLiveControls(
                                      isConsultation: isConsultation,
                                      state: state,
                                      onToggle: onToggle,
                                      onLeave: onLeave,
                                      onEndSession: onEndSession,
                                      hasCamera: hasCamera,
                                      hasMicrophone: hasMicrophone,
                                      canShareScreen: canShareScreen,
                                    ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                if (chat case final Widget chatPanel)
                  Positioned.fill(
                    child: SessionDockedPanel(
                      onClose: onCloseChat ?? () {},
                      child: chatPanel,
                    ),
                  ),
                if (panel != null)
                  Positioned.fill(
                    child: SessionDockedPanel(
                      onClose: () => show(null),
                      child: _panel(context, panel, show),
                    ),
                  ),
              ],
            ),
          ),
          // Out of the way of the keyboard, and of the extension sheet, as the
          // controls are.
          if (lowerSheet == null &&
              MediaQuery.viewInsetsOf(context).bottom == 0)
            _tabBar(context, l10n, panel, show),
        ],
      ),
    );
  }

  Widget _recordingLine(BuildContext context, ThemeData theme, String notice) {
    final Color ink = recordingFailed
        ? context.semanticColors.warning
        : theme.colorScheme.error;
    return Semantics(
      liveRegion: true,
      child: Container(
        key: const Key('session-recording-notice'),
        width: double.infinity,
        margin: const EdgeInsets.fromLTRB(
          AppSpacing.xs,
          0,
          AppSpacing.xs,
          AppSpacing.xs,
        ),
        padding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.sm,
          vertical: AppSpacing.xxs,
        ),
        decoration: BoxDecoration(
          color: ink.withValues(alpha: 0.08),
          border: Border.all(color: ink.withValues(alpha: 0.4)),
          borderRadius: AppRadius.controlAll,
        ),
        child: Row(
          children: <Widget>[
            ExcludeSemantics(
              child: Icon(
                Icons.fiber_manual_record,
                size: AppSpacing.sm,
                color: ink,
              ),
            ),
            const SizedBox(width: AppSpacing.xs),
            Expanded(
              child: Text(
                notice,
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurface,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  /// Whether the Docs tab, not the dock, is how the current document is read: while
  /// signing is the ask, and nothing else has claimed the tab.
  bool get _docsTabReads =>
      onSign != null &&
      onViewDocument != null &&
      onManageDocuments == null &&
      !isConsultation;

  String get _roleLabel => isHost
      ? 'ENP'
      : isGuest
      ? 'Guest'
      : 'Principal';

  Widget _panel(
    BuildContext context,
    _Panel panel,
    ValueChanged<_Panel?> show,
  ) => switch (panel) {
    _Panel.documents => SessionDocumentsPanel(
      documents: documents,
      onClose: () => show(null),
      onView: onViewDocument == null
          ? null
          : () {
              show(null);
              onViewDocument!();
            },
    ),
    _Panel.people => SessionPeoplePanel(
      people: people,
      onClose: () => show(null),
    ),
    _Panel.more => SessionMorePanel(
      onClose: () => show(null),
      meetingTitle: appointmentTitle,
      sections: moreSections,
      roleLabel: _roleLabel,
      isSpeakerOn: state.isControlActive(SessionControl.speaker),
      onSpeaker: () => onToggle(SessionControl.speaker),
      onHelp: onHelp,
      onLeaveMeeting: onEndSession == null
          ? null
          : () => confirmLeaveSession(
              context,
              isConsultation: isConsultation,
              onLeave: onLeave,
            ),
    ),
  };

  Widget _tabBar(
    BuildContext context,
    AppL10n l10n,
    _Panel? panel,
    ValueChanged<_Panel?> show,
  ) {
    // Leaving an open panel for another tab, or closing the one that is up.
    VoidCallback? from(VoidCallback? open) => open == null
        ? null
        : () {
            show(null);
            if (chat != null) onCloseChat?.call();
            open();
          };
    VoidCallback toggle(_Panel target) => () {
      if (chat != null) onCloseChat?.call();
      show(panel == target ? null : target);
    };
    final (
      Key docsKey,
      String docsSpoken,
      VoidCallback? openDocs,
    ) = onManageDocuments != null
        ? (
            const Key('session-enp-documents'),
            l10n.vidEnpDocuments,
            onManageDocuments,
          )
        : isConsultation
        ? (
            const Key('session-consultation-documents'),
            l10n.vidConsultationDocumentsTitle,
            () => _openConsultationDocuments(context),
          )
        : _docsTabReads
        ? (
            const Key('session-live-read-document'),
            l10n.delViewDocument,
            onViewDocument,
          )
        : (
            const Key('session-tab-documents'),
            'Documents',
            documents.isEmpty ? null : () => show(_Panel.documents),
          );
    final bool opensPanel = docsKey == const Key('session-tab-documents');
    return SessionTabBar(
      tabs: <SessionTab>[
        SessionTab(
          key: docsKey,
          icon: QIcons.documents,
          label: 'Docs',
          spokenLabel: docsSpoken,
          onPressed: opensPanel
              ? (openDocs == null ? null : toggle(_Panel.documents))
              : from(openDocs),
          isActive: panel == _Panel.documents,
        ),
        SessionTab(
          key: const Key('session-tab-chat'),
          icon: QIcons.chat,
          label: 'Chat',
          spokenLabel: unreadMessages > 0
              ? '${l10n.vidChatOpen}, ${l10n.vidChatUnread(unreadMessages)}'
              : l10n.vidChatOpen,
          onPressed: chat != null ? onCloseChat : from(onOpenChat),
          isActive: chat != null,
          badge: unreadMessages,
          badgeColor: Theme.of(context).colorScheme.error,
        ),
        SessionTab(
          key: const Key('session-tab-people'),
          icon: QIcons.profile,
          label: 'People',
          spokenLabel: 'People',
          onPressed: toggle(_Panel.people),
          isActive: panel == _Panel.people,
          badge: people.length,
          badgeColor: Theme.of(context).colorScheme.primary,
        ),
        // Web offers Sign to the people signing, never to the host or in a
        // consultation.
        if (!isHost && !isConsultation)
          SessionTab(
            key: const Key('session-tab-sign'),
            icon: QIcons.signature,
            label: 'Sign',
            spokenLabel: signActionLabel ?? l10n.vidSignNow,
            onPressed: from(onSign),
            badge: onSign == null ? 0 : 1,
          ),
        SessionTab(
          key: const Key('session-tab-more'),
          icon: QIcons.information,
          glyph: Icons.more_horiz,
          label: 'More',
          spokenLabel: 'More',
          onPressed: toggle(_Panel.more),
          isActive: panel == _Panel.more,
        ),
      ],
    );
  }

  void _openConsultationDocuments(BuildContext context) =>
      showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        useSafeArea: true,
        builder: (BuildContext context) => ConsultationDocumentsSheet(
          documents: consultationDocuments,
          share: consultationShare,
          entryOf: consultationEntryOf,
        ),
      );

  /// The "Add 30 minutes" card as a sheet in place of the call controls (FLOW-4).
  ///
  /// **Miguel's call, 10/29, after the device walk.** As a card in the dock it showed its
  /// title and one line above two rows of controls on a 375x667 phone, and the three ways
  /// to pay had to be scrolled to inside a 300 px plate. The controls give way instead of
  /// the video: the people in the call can still see and hear each other while the client
  /// pays, and "Later" (or a drag down) brings the controls back, with the card waiting in
  /// the dock above them.
  ///
  /// Capped so [_minVideoUnderSheet] of video stays, and the card scrolls past that, for
  /// large text; Later stays pinned below it.
  Widget _extensionSheet(
    BuildContext context,
    ThemeData theme,
    AppL10n l10n, {
    required VoidCallback onLater,
    required double maxHeight,
  }) {
    return DecoratedBox(
      key: const Key('session-extension-sheet'),
      decoration: BoxDecoration(
        color: theme.colorScheme.surfaceContainerLowest,
        borderRadius: const BorderRadius.vertical(
          top: Radius.circular(AppRadius.sheet),
        ),
      ),
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: maxHeight),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(
            AppSpacing.md,
            0,
            AppSpacing.md,
            AppSpacing.md,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              // The handle drags the sheet down, as it promises; Later is the control a
              // screen reader reaches, so the handle itself is not announced.
              ExcludeSemantics(
                child: GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onVerticalDragEnd: (DragEndDetails d) {
                    if ((d.primaryVelocity ?? 0) > 0) onLater();
                  },
                  child: SizedBox(
                    height: AppSpacing.lg,
                    child: Center(
                      child: Container(
                        width: AppSpacing.xl,
                        height: AppSpacing.xxs,
                        decoration: BoxDecoration(
                          color: theme.colorScheme.outlineVariant,
                          borderRadius: AppRadius.pillAll,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
              // Only the card scrolls; Later stays put, so the way back to the controls
              // is never below the fold.
              Flexible(
                child: SingleChildScrollView(
                  child: ExtensionCardInSheet(child: extension!),
                ),
              ),
              const SizedBox(height: AppSizing.minNeighbourSpacing),
              QButton.tertiary(
                key: const Key('session-extension-later'),
                label: l10n.vidExtLater,
                onPressed: onLater,
                fullWidth: true,
                analyticsAction: 'session_ext_later',
              ),
            ],
          ),
        ),
      ),
    );
  }

  /// Everything the session asks of the user, on one plate (`WN-246`).
  ///
  /// **This was a pile, not a design.** Four full-width buttons could stack here — plot
  /// the documents, sign, read the document, open the consultation's files — each in its
  /// own `Padding` with *no* space between any of them, three of them `QButton.primary`
  /// at once, all of it floating straight on the video frame with no surface behind it.
  /// DES-28 allows one primary per screen for the reason this screen demonstrates: three
  /// identical royal-blue bars say nothing about which one matters, and a button whose
  /// neighbour touches it is a button that gets mis-tapped (SF-11).
  ///
  /// So: one plate, one primary, and the rest demoted in weight.
  ///
  /// **Opaque, and on `surface`.** The shared controls' contrast tokens are defined
  /// against the light surface — the same reason the lobby seats its pinned action on a
  /// `ColoredBox` — and a translucent panel over moving video cannot promise AA on
  /// anything. The plate is also what separates "the call" from "what you must do about
  /// it", which is the distinction the screen was missing.
  ///
  /// **Height is capped.** Every line here is taken from the video above it; a notice
  /// stack plus three controls once squeezed the video region to 53 pixels on a 375x667
  /// phone (CON-9). The plate scrolls internally past [maxHeight] instead: 40% of the
  /// viewport, or half the room between header and controls if that is less (MQA-5 F4).
  Widget _dock(
    BuildContext context,
    ThemeData theme,
    AppL10n l10n, {
    required double maxHeight,
  }) {
    final bool mediaMissing = !hasCamera || !hasMicrophone;

    /// The one thing being asked of this user, and what the other actions become.
    ///
    /// Ordered by what the session is waiting on: a signature it has asked for, then the
    /// document that signature produced, then the notary's own preparation. A consultation
    /// never claims the primary — its files are a reference, not a task (CON-9).
    final bool signIsPrimary = onSign != null;
    final bool readIsPrimary = !signIsPrimary && onViewDocument != null;

    final List<Widget> notices = <Widget>[
      // **Above the status line and the button, because it is their subject**
      // (`WN-294`). Pressing Sign signs the row marked current, and a signer with two
      // documents has to see which one that is before they press it.
      if (documentQueue.length > 1)
        SessionDocumentQueueCard(
          key: const Key('session-document-queue'),
          rows: documentQueue,
        ),
      if (state.isBatteryLow)
        QCard(
          tone: QCardTone.tinted,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Text(l10n.vidBatteryLowTitle, style: theme.textTheme.titleMedium),
              const SizedBox(height: AppSpacing.xxs),
              Text(l10n.vidBatteryLowBody, style: theme.textTheme.bodyMedium),
            ],
          ),
        ),
      if (signingStatus != null)
        Semantics(
          liveRegion: true,
          child: Align(
            child: QStatusBadge(
              label: signingStatus!,
              tone: signingStatusIsError
                  ? QStatusTone.error
                  : QStatusTone.inProgress,
            ),
          ),
        ),
      if (mediaMissing)
        Text(
          mediaStatus ??
              (!hasMicrophone && !hasCamera
                  ? l10n.vidMediaUnavailable
                  : !hasMicrophone
                  ? l10n.vidMicrophoneUnavailable
                  : l10n.vidCameraUnavailable),
          // Left, not centred: it is a sentence to read and act on, and centred body copy
          // is the harder of the two to scan back through.
          style: theme.textTheme.bodyMedium,
        ),
    ];

    final String? signing = documents
        .where((SessionDocumentRow d) => d.isCurrent)
        .map((SessionDocumentRow d) => d.titleOf(l10n))
        .firstOrNull;
    final List<Widget> actions = <Widget>[
      // Web's action strip: whose move it is, on which file, then the button.
      if (signIsPrimary)
        Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text('Your turn to sign', style: theme.textTheme.titleSmall),
            if (signing != null)
              Text(
                signing,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: theme.textTheme.bodySmall,
              ),
          ],
        ),
      if (signIsPrimary)
        QButton.primary(
          key: const Key('session-sign-action'),
          label: signActionLabel ?? l10n.vidSignNow,
          onPressed: onSign,
          analyticsAction: 'session_sign',
        ),
      if (readIsPrimary)
        QButton.primary(
          key: const Key('session-live-read-document'),
          label: l10n.delViewDocument,
          onPressed: onViewDocument,
          analyticsAction: 'session_read_document',
        ),
      // **It views the document in the app, which is what it always said** (`WN-265`).
      // Document lists live on the Docs tab, as on web.
      if (!readIsPrimary && !_docsTabReads && onViewDocument != null)
        QButton.secondary(
          key: const Key('session-live-read-document'),
          label: l10n.delViewDocument,
          onPressed: onViewDocument,
          analyticsAction: 'session_read_document',
        ),
      // The recovery pair, through the library rather than around it: these were raw
      // `TextButton`s with an inline foreground colour, so they carried no touch-target
      // guarantee and no disabled contract (SF-10, SF-08).
      if (mediaMissing && onRetryMedia != null)
        QButton.secondary(
          key: const Key('session-retry-media'),
          label: l10n.vidRetryMedia,
          onPressed: onRetryMedia,
          analyticsAction: 'session_retry_media',
        ),
      if (mediaMissing && onMediaSettings != null)
        QButton.tertiary(
          key: const Key('session-media-settings'),
          label: l10n.vidMediaSettings,
          onPressed: onMediaSettings,
          fullWidth: true,
          analyticsAction: 'session_media_settings',
        ),
    ];

    // **Last, under the signing status and its button** (FLOW-4, Miguel's call). First,
    // it pushed both out of a capped dock on a 375x667 phone in exactly the minutes they
    // matter; the header pill already turns amber and red, so the words can be the part
    // that scrolls.
    final Widget? timeWarning = switch (state.timeLeft) {
      final Duration left when state.timeLeftTone != TimeLeftTone.normal =>
        SessionTimeWarning(left: left, tone: state.timeLeftTone),
      _ => null,
    };

    final Widget? extensionCard = extension;
    if (notices.isEmpty &&
        actions.isEmpty &&
        timeWarning == null &&
        extensionCard == null) {
      return const SizedBox.shrink();
    }

    final List<Widget> rows = <Widget>[
      if (extensionCard != null) ...<Widget>[
        extensionCard,
        if (notices.isNotEmpty || actions.isNotEmpty || timeWarning != null)
          const SizedBox(height: AppSpacing.xs),
      ],
      for (final (int index, Widget notice) in notices.indexed) ...<Widget>[
        if (index > 0) const SizedBox(height: AppSpacing.xs),
        notice,
      ],
      for (final (int index, Widget action) in actions.indexed) ...<Widget>[
        // SF-11 — 8 dp of nothing between adjacent controls. There was none.
        SizedBox(
          height: index == 0 && notices.isEmpty
              ? 0
              : AppSizing.minNeighbourSpacing,
        ),
        action,
      ],
      if (timeWarning != null) ...<Widget>[
        if (notices.isNotEmpty || actions.isNotEmpty)
          const SizedBox(height: AppSpacing.xs),
        timeWarning,
      ],
    ];

    return Container(
      key: const Key('session-action-dock'),
      margin: const EdgeInsets.fromLTRB(
        AppSpacing.xs,
        AppSpacing.xs,
        AppSpacing.xs,
        0,
      ),
      decoration: BoxDecoration(
        color: theme.colorScheme.surface,
        borderRadius: AppRadius.mdAll,
      ),
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: maxHeight),
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(AppSpacing.sm),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: rows,
          ),
        ),
      ),
    );
  }

  /// The web's picture-in-picture: 30% of the stage within 88–168, 3:4, never more
  /// than 60% of the stage's height, 12 in from the corner.
  Widget _stage(AppL10n l10n) => LayoutBuilder(
    builder: (BuildContext context, BoxConstraints stage) {
      final double maxHeight = secondaryView == null
          ? stage.maxHeight * 0.6
          : (stage.maxHeight - AppSpacing.sm * 3) / 2;
      final double pipWidth = math.min(
        (stage.maxWidth * 0.3).clamp(88.0, 168.0),
        math.max(AppSizing.minTouchTarget, maxHeight * 0.75),
      );
      return _stageStack(l10n, pipWidth, pipWidth * 4 / 3);
    },
  );

  Widget _stageStack(AppL10n l10n, double pipWidth, double pipHeight) => Stack(
    children: <Widget>[
      Positioned.fill(
        child: KeyedSubtree(
          key: const Key('session-video-region'),
          child:
              video ??
              SessionVideoPlaceholder(
                notaryName: notaryName,
                // The self-view's column, so the name never runs under it (PAL-86).
                endInset: selfView == null ? 0 : pipWidth + AppSpacing.sm,
              ),
        ),
      ),
      if (mainTile case final SessionStageTile tile
          when !state.showsStatusOverlay)
        Positioned(
          left: AppSpacing.sm,
          right: AppSpacing.sm + pipWidth + AppSpacing.xs,
          bottom: AppSpacing.sm,
          child: Align(
            alignment: Alignment.bottomLeft,
            child: SessionNameChip(tile: tile),
          ),
        ),
      if (secondaryView != null && onSwapView != null)
        Positioned(
          right: AppSpacing.sm,
          bottom: AppSpacing.sm + pipHeight + AppSpacing.xs,
          child: Semantics(
            label: swapLabel,
            button: true,
            excludeSemantics: true,
            child: QTapTarget(
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: onSwapView,
                child: SizedBox(
                  width: pipWidth,
                  height: pipHeight,
                  child: ClipRRect(
                    borderRadius: AppRadius.controlAll,
                    child: secondaryView,
                  ),
                ),
              ),
            ),
          ),
        ),
      if (selfView != null)
        Positioned(
          right: AppSpacing.sm,
          bottom: AppSpacing.sm,
          // Named the way the lobby names the same camera (`SessionLobbySelfView`). Bare,
          // the video surface reached TalkBack as "Unlabelled, double-tap to activate"
          // (CON-21 step 5, 2026-10-09).
          child: Semantics(
            label: sessionSelfViewLabel(
              l10n,
              isHost: isHost,
              isConsultation: isConsultation,
            ),
            image: true,
            excludeSemantics: true,
            child: SizedBox(
              width: pipWidth,
              height: pipHeight,
              child: ClipRRect(
                borderRadius: AppRadius.controlAll,
                child: selfView,
              ),
            ),
          ),
        ),
      if (isShowingScreenShare)
        Positioned(
          top: AppSpacing.md,
          left: AppSpacing.md,
          right: AppSpacing.md,
          child: SessionScreenShareNotice(
            label: isConsultation
                ? l10n.vidLawyerScreenShareNotice
                : l10n.vidScreenShareNotice,
          ),
        ),
      if (state.isSharingScreen)
        Positioned(
          top: isShowingScreenShare
              ? AppSpacing.md + AppSizing.minTouchTarget
              : AppSpacing.md,
          left: AppSpacing.md,
          right: AppSpacing.md,
          child: SessionScreenShareNotice(label: l10n.vidOwnScreenShareNotice),
        ),
      if (state.showsStatusOverlay)
        Positioned.fill(
          child: SessionConnectionOverlay(
            state: state,
            onRejoin: onRejoin,
            isConsultation: isConsultation,
          ),
        ),
      Positioned(
        top: AppSpacing.sm,
        left: AppSpacing.sm,
        child: SessionStageTimer(state: state),
      ),
    ],
  );
}

/// One document in a consultation's view-only list (CON-9). [onOpen] is null when the file
/// cannot be read in the app.
class ConsultationDocumentEntry {
  const ConsultationDocumentEntry({required this.name, this.onOpen});

  final String name;
  final VoidCallback? onOpen;
}

/// A consultation's documents with where they come from, and, for the booking client, a
/// way to share one (CON-9, CON-10).
class ConsultationDocumentsSheet extends StatelessWidget {
  const ConsultationDocumentsSheet({
    super.key,
    required this.documents,
    this.share,
    this.entryOf,
  });

  /// The fixed list, used when there is no [share] controller.
  final List<ConsultationDocumentEntry> documents;

  /// The live list and the share action. Null draws the plain view-only sheet.
  final ConsultationShareController? share;
  final ConsultationDocumentEntry Function(SessionDocument)? entryOf;

  @override
  Widget build(BuildContext context) {
    final ConsultationShareController? controller = share;
    if (controller == null) return _body(context, documents, null);
    return ListenableBuilder(
      listenable: controller,
      builder: (BuildContext context, Widget? _) => _body(
        context,
        entryOf == null
            ? documents
            : <ConsultationDocumentEntry>[
                for (final SessionDocument doc in controller.documents)
                  entryOf!(doc),
              ],
        controller,
      ),
    );
  }

  Widget _body(
    BuildContext context,
    List<ConsultationDocumentEntry> entries,
    ConsultationShareController? controller,
  ) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final bool canShare = controller?.canShare ?? false;
    return SingleChildScrollView(
      padding: const EdgeInsets.all(AppSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          SessionSheetHeader(
            icon: QIcons.documents,
            title: l10n.vidConsultationDocumentsTitle,
            onClose: () => Navigator.of(context).pop(),
            closeTooltip: MaterialLocalizations.of(context).closeButtonTooltip,
          ),
          const SizedBox(height: AppSpacing.xs),
          Text(
            controller == null || canShare
                ? l10n.vidConsultationDocumentsHint
                : l10n.vidConsultationDocumentsHintLawyer,
            style: theme.textTheme.bodyMedium,
          ),
          const SizedBox(height: AppSpacing.md),
          for (final ConsultationDocumentEntry doc in entries)
            Padding(
              padding: const EdgeInsets.only(
                bottom: AppSizing.minNeighbourSpacing,
              ),
              child: doc.onOpen == null
                  ? Text(
                      l10n.vidConsultationDocumentNotViewable(doc.name),
                      style: theme.textTheme.bodyMedium,
                    )
                  : QButton.secondary(
                      label: l10n.vidConsultationDocumentOpen(doc.name),
                      onPressed: () {
                        Navigator.of(context).pop();
                        doc.onOpen!();
                      },
                      analyticsAction: 'session_consultation_open_document',
                    ),
            ),
          if (controller != null && canShare)
            ..._shareSection(context, theme, l10n, controller),
        ],
      ),
    );
  }

  List<Widget> _shareSection(
    BuildContext context,
    ThemeData theme,
    AppL10n l10n,
    ConsultationShareController controller,
  ) {
    final ConsultationShareStage stage = controller.stage;
    return <Widget>[
      if (stage == ConsultationShareStage.choosingType) ...<Widget>[
        Semantics(
          header: true,
          child: Text(
            l10n.vidConsultationShareTypeTitle,
            style: theme.textTheme.titleMedium,
          ),
        ),
        const SizedBox(height: AppSpacing.xs),
        Text(
          l10n.vidConsultationShareTypeHint,
          style: theme.textTheme.bodyMedium,
        ),
        const SizedBox(height: AppSpacing.sm),
        for (final BookedDocumentType type in controller.typeChoices)
          Padding(
            padding: const EdgeInsets.only(
              bottom: AppSizing.minNeighbourSpacing,
            ),
            child: QButton.secondary(
              key: Key('consultation-share-type-${type.id}'),
              label: type.name,
              onPressed: () => controller.chooseType(type.id),
              analyticsAction: 'session_consultation_share_type',
            ),
          ),
        QButton.tertiary(
          key: const Key('consultation-share-type-cancel'),
          label: l10n.vidConsultationShareTypeCancel,
          onPressed: controller.cancelTypeChoice,
        ),
      ] else ...<Widget>[
        QButton.primary(
          key: const Key('consultation-share-document'),
          label: l10n.vidConsultationShareAction,
          onPressed: controller.isBusy ? null : () => _choose(context),
          disabledReason: l10n.vidConsultationShareSending,
          analyticsAction: 'session_consultation_share_document',
        ),
        if (stage == ConsultationShareStage.uploading) ...<Widget>[
          // The button's own reason line says "Sending your document" while this runs.
          const SizedBox(height: AppSpacing.xs),
          LinearProgressIndicator(
            key: const Key('consultation-share-progress'),
            value: controller.progress,
          ),
        ],
        if (stage == ConsultationShareStage.done)
          Padding(
            padding: const EdgeInsets.only(top: AppSpacing.sm),
            child: Semantics(
              liveRegion: true,
              child: Text(
                l10n.vidConsultationShareDone(controller.sharedName ?? ''),
                key: const Key('consultation-share-done'),
                style: theme.textTheme.bodyMedium,
              ),
            ),
          ),
        if (stage == ConsultationShareStage.failed &&
            controller.failure != null)
          Padding(
            padding: const EdgeInsets.only(top: AppSpacing.sm),
            child: Semantics(
              liveRegion: true,
              child: Text(
                _failureText(l10n, controller.failure!),
                key: const Key('consultation-share-error'),
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: theme.colorScheme.error,
                ),
              ),
            ),
          ),
      ],
    ];
  }

  /// A photo or a file, the two ways the app already adds a document.
  Future<void> _choose(BuildContext context) async {
    final AppL10n l10n = context.l10n;
    final ConsultationShareController controller = share!;
    final DocumentSource? source = await showModalBottomSheet<DocumentSource>(
      context: context,
      builder: (BuildContext sheet) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            ListTile(
              key: const Key('consultation-share-source-photo'),
              leading: const Icon(Icons.photo_camera_outlined),
              title: Text(l10n.docSourcePhotosTitle),
              onTap: () => Navigator.of(sheet).pop(DocumentSource.photos),
            ),
            ListTile(
              key: const Key('consultation-share-source-file'),
              leading: const Icon(Icons.folder_open_outlined),
              title: Text(l10n.docSourceFileTitle),
              onTap: () => Navigator.of(sheet).pop(DocumentSource.deviceFile),
            ),
          ],
        ),
      ),
    );
    if (source == null) return;
    await controller.share(source);
  }

  static String _failureText(
    AppL10n l10n,
    ConsultationShareFailure failure,
  ) => switch (failure) {
    ConsultationShareFailure.notInSession =>
      l10n.vidConsultationShareNotInSession,
    ConsultationShareFailure.tooLarge => l10n.vidConsultationShareTooLarge,
    ConsultationShareFailure.duplicate => l10n.vidConsultationShareDuplicate,
    ConsultationShareFailure.rateLimit => l10n.vidConsultationShareRateLimit,
    ConsultationShareFailure.unsupported =>
      l10n.vidConsultationShareUnsupported,
    ConsultationShareFailure.legacyWord => l10n.vidConsultationShareLegacyWord,
    ConsultationShareFailure.empty => l10n.vidConsultationShareEmpty,
    ConsultationShareFailure.pickerUnavailable => l10n.docSourceUnavailable,
    ConsultationShareFailure.generic => l10n.vidConsultationShareFailed,
  };
}

/// Whether the extension sheet is up: raised whenever a block is owed, until "Later".
///
/// The only state the room keeps for it. Lowered stays lowered for that block; once the
/// block is paid and the card goes, the next owed block raises the sheet again.
class _ExtensionSheetSwitch extends StatefulWidget {
  const _ExtensionSheetSwitch({required this.owed, required this.builder});

  final bool owed;
  final Widget Function(BuildContext context, bool raised, VoidCallback lower)
  builder;

  @override
  State<_ExtensionSheetSwitch> createState() => _ExtensionSheetSwitchState();
}

class _ExtensionSheetSwitchState extends State<_ExtensionSheetSwitch> {
  bool _lowered = false;

  @override
  void didUpdateWidget(covariant _ExtensionSheetSwitch oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (!widget.owed) _lowered = false;
  }

  @override
  Widget build(BuildContext context) => widget.builder(
    context,
    widget.owed && !_lowered,
    () => setState(() => _lowered = true),
  );
}

enum _Panel { documents, people, more }

/// Which of the room's own panels is up. Chat and documents belong to the route.
class _PanelSwitch extends StatefulWidget {
  const _PanelSwitch({required this.builder});

  final Widget Function(
    BuildContext context,
    _Panel? panel,
    ValueChanged<_Panel?> show,
  )
  builder;

  @override
  State<_PanelSwitch> createState() => _PanelSwitchState();
}

class _PanelSwitchState extends State<_PanelSwitch> {
  _Panel? _panel;

  @override
  Widget build(BuildContext context) => widget.builder(
    context,
    _panel,
    (_Panel? panel) => setState(() => _panel = panel),
  );
}
