import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/widgets/session_live_controls.dart';
import 'package:mobile/features/session/presentation/widgets/session_live_stage.dart';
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
    this.onSign,
    this.signActionLabel,
    this.signingStatus,
    this.onViewDocument,
    this.consultationDocuments = const <ConsultationDocumentEntry>[],
    this.isConsultation = false,
    this.onManageDocuments,
    this.onRetryMedia,
    this.onMediaSettings,
    this.mediaStatus,
  });

  final NotarialSessionState state;
  final String notaryName;
  final void Function(SessionControl) onToggle;
  final VoidCallback onHelp;
  final VoidCallback onLeave;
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
  final VoidCallback? onSign;
  final String? signActionLabel;
  final String? signingStatus;
  final VoidCallback? onViewDocument;

  /// A consultation's attached documents, view-only (CON-9). Empty for a notarisation.
  final List<ConsultationDocumentEntry> consultationDocuments;

  /// Words the shared live view for a consultation (CON-9).
  final bool isConsultation;
  final VoidCallback? onManageDocuments;
  final VoidCallback? onRetryMedia;
  final VoidCallback? onMediaSettings;
  final String? mediaStatus;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return ColoredBox(
      key: const Key('session-live-root'),
      color: theme.colorScheme.inverseSurface,
      child: Column(
        children: <Widget>[
          SessionLiveHeader(
            isConsultation: isConsultation,
            state: state,
            onOpenChat: onOpenChat,
            unreadMessages: unreadMessages,
          ),
          Expanded(child: _stage(l10n)),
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
          if (onManageDocuments != null)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
              child: QButton.primary(
                label: l10n.vidEnpDocuments,
                onPressed: onManageDocuments,
              ),
            ),
          // CON-9 / CON-10 — one control, not a list: every line added here is taken
          // from the video above it, and on a 375x667 phone an inline list squeezed the
          // video region to 53 pixels. The sheet holds the documents (view-only) and the
          // note on where they come from (the server refuses a client upload today).
          if (isConsultation)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
              child: QButton.secondary(
                key: const Key('session-consultation-documents'),
                label: l10n.vidConsultationDocumentsTitle,
                onPressed: () => showModalBottomSheet<void>(
                  context: context,
                  isScrollControlled: true,
                  useSafeArea: true,
                  builder: (BuildContext context) => ConsultationDocumentsSheet(
                    documents: consultationDocuments,
                  ),
                ),
                analyticsAction: 'session_consultation_documents',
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
          // **It now views the document, which is what it always said** (`WN-265`).
          // The label is unchanged; the behaviour is not. This handed the file to another
          // app, which on this surface meant backgrounding a call the signer was still in
          // to read their own document in somebody else's reader.
          if (onViewDocument != null)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
              child: QButton.primary(
                key: const Key('session-live-read-document'),
                label: l10n.delViewDocument,
                onPressed: onViewDocument,
              ),
            ),
          if (!hasCamera || !hasMicrophone)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
              child: Text(
                mediaStatus ??
                    (!hasMicrophone && !hasCamera
                        ? l10n.vidMediaUnavailable
                        : !hasMicrophone
                        ? l10n.vidMicrophoneUnavailable
                        : l10n.vidCameraUnavailable),
                textAlign: TextAlign.center,
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onInverseSurface,
                ),
              ),
            ),
          if (!hasCamera || !hasMicrophone)
            Wrap(
              alignment: WrapAlignment.center,
              spacing: AppSpacing.sm,
              children: [
                if (onRetryMedia != null)
                  TextButton(
                    onPressed: onRetryMedia,
                    style: TextButton.styleFrom(
                      foregroundColor: theme.colorScheme.onInverseSurface,
                    ),
                    child: Text(l10n.vidRetryMedia),
                  ),
                if (onMediaSettings != null)
                  TextButton(
                    onPressed: onMediaSettings,
                    style: TextButton.styleFrom(
                      foregroundColor: theme.colorScheme.onInverseSurface,
                    ),
                    child: Text(l10n.vidMediaSettings),
                  ),
              ],
            ),
          SessionLiveControls(
            isConsultation: isConsultation,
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

  Widget _stage(AppL10n l10n) => Stack(
    children: <Widget>[
      Positioned.fill(
        child: KeyedSubtree(
          key: const Key('session-video-region'),
          child: video ?? SessionVideoPlaceholder(notaryName: notaryName),
        ),
      ),
      if (secondaryView != null && onSwapView != null)
        Positioned(
          right: AppSpacing.md,
          bottom: AppSpacing.md + AppSizing.iconLg * 4 + AppSpacing.sm,
          child: Semantics(
            label: swapLabel,
            button: true,
            excludeSemantics: true,
            child: QTapTarget(
              child: GestureDetector(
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
            width: AppSizing.iconLg * 3,
            height: AppSizing.iconLg * 4,
            child: selfView,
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
      if (chat != null) Positioned.fill(child: chat!),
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

/// A consultation's documents, view-only, with where they come from (CON-9, CON-10).
class ConsultationDocumentsSheet extends StatelessWidget {
  const ConsultationDocumentsSheet({super.key, required this.documents});

  final List<ConsultationDocumentEntry> documents;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return SingleChildScrollView(
      padding: const EdgeInsets.all(AppSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          Semantics(
            header: true,
            child: Text(
              l10n.vidConsultationDocumentsTitle,
              style: theme.textTheme.titleLarge,
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
          Text(
            l10n.vidConsultationDocumentsHint,
            style: theme.textTheme.bodyMedium,
          ),
          const SizedBox(height: AppSpacing.md),
          for (final ConsultationDocumentEntry doc in documents)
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
        ],
      ),
    );
  }
}
