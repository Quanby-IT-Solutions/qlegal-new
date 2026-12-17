import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/shared/widgets/q_confirm_action_sheet.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/request/presentation/widgets/add_documents_sheet.dart';
import 'package:mobile/features/request/presentation/widgets/document_details_step.dart';
import 'package:mobile/features/documents/presentation/screens/request_detail_screen.dart';
import 'package:mobile/features/request/presentation/widgets/preferred_appointment_sheet.dart';
import 'package:mobile/features/request/presentation/widgets/client_service_speed_dial.dart';
import 'package:mobile/features/request/presentation/widgets/session_mode_sheet.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

/// VD-29 — whether the client service sheet (Notarization / Consultation) is open.
///
/// Shown by the shell, above the tab content and below the bottom nav, so the nav stays
/// visible and unchanged while the sheet is open.
class ServiceSelectSheetVisibility extends Notifier<bool> {
  @override
  bool build() => false;

  void open() => state = true;

  void close() => state = false;
}

/// Vencent's speed dial: the client step-1 animation (0 closed, 1 open), published so the
/// nav's + can rotate into the X in step with it. The object is stable; only its value
/// changes, so listeners rebuild just the icon.
class ServiceDialAnimation extends Notifier<Animation<double>?> {
  @override
  Animation<double>? build() => null;

  void publish(Animation<double>? animation) => state = animation;
}

final NotifierProvider<ServiceDialAnimation, Animation<double>?>
serviceDialAnimationProvider =
    NotifierProvider<ServiceDialAnimation, Animation<double>?>(
      ServiceDialAnimation.new,
    );

final NotifierProvider<ServiceSelectSheetVisibility, bool>
serviceSelectSheetVisibilityProvider =
    NotifierProvider<ServiceSelectSheetVisibility, bool>(
      ServiceSelectSheetVisibility.new,
    );

/// VD-29 — true while the wizard was entered through the service sheet.
class ServiceSelectEntry extends Notifier<bool> {
  @override
  bool build() => false;

  void mark() => state = true;

  void clear() => state = false;
}

final NotifierProvider<ServiceSelectEntry, bool> serviceSelectEntryProvider =
    NotifierProvider<ServiceSelectEntry, bool>(ServiceSelectEntry.new);

/// VD-29 A — true once the documents step's Continue has been pressed, so the wizard
/// opens on the mode step (the step controller is not kept alive across the navigation).
class ServiceSheetDocumentsDone extends Notifier<bool> {
  @override
  bool build() => false;

  void mark() => state = true;

  void clear() => state = false;
}

final NotifierProvider<ServiceSheetDocumentsDone, bool>
serviceSheetDocumentsDoneProvider =
    NotifierProvider<ServiceSheetDocumentsDone, bool>(
      ServiceSheetDocumentsDone.new,
    );

/// VD-29 A — true while the sheet shows the notarization "Add your documents" step.
class ServiceSheetDocumentsPhase extends Notifier<bool> {
  @override
  bool build() => false;

  void show() => state = true;

  void hide() => state = false;
}

final NotifierProvider<ServiceSheetDocumentsPhase, bool>
serviceSheetDocumentsPhaseProvider =
    NotifierProvider<ServiceSheetDocumentsPhase, bool>(
      ServiceSheetDocumentsPhase.new,
    );

/// VD-29 v6 — a tab tapped in the bottom nav while the + flow is showing. The sheet
/// slides up, then the shell goes to that tab.
class ServiceSheetExitRequest extends Notifier<String?> {
  @override
  String? build() => null;

  void request(String route) => state = route;

  void clear() => state = null;
}

final NotifierProvider<ServiceSheetExitRequest, String?>
serviceSheetExitRequestProvider =
    NotifierProvider<ServiceSheetExitRequest, String?>(
      ServiceSheetExitRequest.new,
    );

/// VD-29 B — true once the session mode step's Continue has been pressed, so the wizard
/// opens on the step after mode.
class ServiceSheetModeDone extends Notifier<bool> {
  @override
  bool build() => false;

  void mark() => state = true;

  void clear() => state = false;
}

final NotifierProvider<ServiceSheetModeDone, bool>
serviceSheetModeDoneProvider = NotifierProvider<ServiceSheetModeDone, bool>(
  ServiceSheetModeDone.new,
);

/// VD-29 step 4 — true while the + flow shows "Document details" after session mode.
class ServiceSheetDetailsPhase extends Notifier<bool> {
  @override
  bool build() => false;

  void show() => state = true;

  void hide() => state = false;
}

final NotifierProvider<ServiceSheetDetailsPhase, bool>
serviceSheetDetailsPhaseProvider =
    NotifierProvider<ServiceSheetDetailsPhase, bool>(
      ServiceSheetDetailsPhase.new,
    );

/// VD-29 — the service sheet: slides down from the top edge over the client tabs.
class ServiceSelectSheet extends ConsumerStatefulWidget {
  const ServiceSelectSheet({super.key});

  static const Duration enterDuration = Duration(milliseconds: 320);

  /// Closing is the reverse of opening, over the same time.
  static const Duration exitDuration = Duration(milliseconds: 320);

  static const double sheetFraction = 0.55;

  @override
  ConsumerState<ServiceSelectSheet> createState() => _ServiceSelectSheetState();
}

class _ServiceSelectSheetState extends ConsumerState<ServiceSelectSheet>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(
    vsync: this,
    duration: ServiceSelectSheet.enterDuration,
    reverseDuration: ServiceSelectSheet.exitDuration,
  );
  late final Animation<Offset> _slide = Tween<Offset>(
    begin: const Offset(0, -1),
    end: Offset.zero,
  ).animate(CurvedAnimation(parent: _controller, curve: Curves.easeOutCubic));

  bool _closing = false;

  @override
  void initState() {
    super.initState();
    unawaited(_controller.forward());
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      ref.read(serviceDialAnimationProvider.notifier).publish(_controller);
    });
  }

  ProviderContainer? _container;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _container = ProviderScope.containerOf(context, listen: false);
  }

  static void _clearDial(
    ProviderContainer container,
    AnimationController controller,
  ) {
    final ServiceDialAnimation notifier = container.read(
      serviceDialAnimationProvider.notifier,
    );
    if (container.read(serviceDialAnimationProvider) == controller) {
      notifier.publish(null);
    }
  }

  @override
  void dispose() {
    final ProviderContainer? container = _container;
    final AnimationController controller = _controller;
    if (container != null) {
      // After this frame: the tree is locked while elements unmount.
      WidgetsBinding.instance.addPostFrameCallback((_) {
        try {
          _clearDial(container, controller);
        } on StateError {
          // The whole scope went away with the sheet; nothing left to clear.
        }
      });
    }
    _controller.dispose();
    super.dispose();
  }

  /// Slides the sheet back up off the top, then lands on [to]: by default the
  /// tab the + was opened from (ENP-007 / R-05), or client Home.
  ///
  /// [stayOnTab] closes the dial/sheet without navigating (system back / scrim
  /// on step 1 — ENP-003 / N-01).
  Future<void> _dismiss({String? to, bool stayOnTab = false}) async {
    if (_closing) return;
    _closing = true;
    await _controller.reverse();
    if (!mounted) return;
    ref.read(serviceSheetDocumentsPhaseProvider.notifier).hide();
    ref.read(serviceSheetDetailsPhaseProvider.notifier).hide();
    ref.read(serviceSheetExitRequestProvider.notifier).clear();
    ref.read(serviceSelectSheetVisibilityProvider.notifier).close();
    if (stayOnTab) return;
    final String stay = to ?? GoRouterState.of(context).uri.path;
    context.go(stay.isEmpty ? AppRoutes.home : stay);
  }

  /// ENP dial, "Upload for client": closes with the dial animation, then opens the page.
  Future<void> _uploadForClient() async {
    if (_closing || _pickingMode) return;
    if (_dialShown) {
      _pickingMode = true;
      await _controller.reverse();
      _pickingMode = false;
      if (!mounted) return;
    }
    ref.read(serviceSelectSheetVisibilityProvider.notifier).close();
    unawaited(context.push<void>(AppRoutes.enpUploadForClient));
  }

  /// VD-29: tapping a service card acts at once; there is no Continue button.
  Future<void> _choose(AppointmentPurpose purpose) async {
    if (_closing || _pickingMode) return;
    if (_dialShown) {
      // Vencent: an option plays the close animation first, then runs its action, so
      // the dial never vanishes in one frame under the next screen or sheet.
      _pickingMode = true;
      await _controller.reverse();
      _pickingMode = false;
      if (!mounted) return;
    }
    final RequestDraft draft = await ref.read(
      requestDraftControllerProvider.future,
    );
    await ref
        .read(requestDraftControllerProvider.notifier)
        .record(draft.withPurpose(purpose));
    ref.read(serviceSelectEntryProvider.notifier).mark();
    if (!mounted) return;
    if (purpose == AppointmentPurpose.consultation) {
      // Consultation goes straight to the next consultation page.
      ref.read(serviceSelectSheetVisibilityProvider.notifier).close();
      context.go(AppRoutes.requestWizard);
      return;
    }
    // Notarization: choose the session mode in a bottom sheet first.
    _pickingMode = true;
    final SessionMode? mode = await showSessionModeSheet(context);
    _pickingMode = false;
    if (!mounted) return;
    if (mode == null) {
      // Closed without choosing: stay on step 1, with Notarization deselected.
      // Closed without choosing: stay on step 1. The client dial plays open again.
      if (_dialShown) unawaited(_controller.forward());
      return;
    }
    ref.read(serviceSheetDocumentsDoneProvider.notifier).clear();
    ref.read(serviceSheetModeDoneProvider.notifier).mark();
    ref.read(serviceSheetDocumentsPhaseProvider.notifier).show();
    // The client dial closed before the mode sheet; the documents step slides in with
    // the same controller, so bring it back.
    if (_controller.value < 1) unawaited(_controller.forward());
  }

  bool _pickingMode = false;

  /// Vencent's speed dial: on the client, step 1 is drawn in the root overlay, above the
  /// bottom nav, so the blur covers the 4-tab capsule too. A lawyer keeps the card fan.
  final OverlayPortalController _dial = OverlayPortalController();
  bool _dialShown = false;

  void _syncDial(bool show) {
    if (show == _dialShown) return;
    _dialShown = show;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || show != _dialShown) return;
      if (show) {
        _dial.show();
      } else if (_dial.isShowing) {
        _dial.hide();
      }
    });
  }

  /// VD-29: documents Continue asks for the preferred appointment, then shows
  /// Document details. Cancelling the appointment sheet stays on documents.
  Future<void> _documentsContinue() async {
    // Drop the purpose field's focus so the keyboard closes before the sheet shows.
    FocusManager.instance.primaryFocus?.unfocus();
    final bool picked = await showPreferredAppointmentSheet(context);
    if (!picked || !mounted) return;
    ref.read(serviceSheetDocumentsPhaseProvider.notifier).hide();
    ref.read(serviceSheetDetailsPhaseProvider.notifier).show();
  }

  bool _askingLeave = false;

  /// The X on the Add documents and Document details steps. With no uploaded
  /// document it closes at once, as before. With one or more, it asks first:
  /// "Keep uploading" or dismissing stays with every document intact; "Remove & leave"
  /// removes the uploaded documents from the draft, the way the per-document remove
  /// does (draft record only), and then closes.
  Future<void> _closeUpload() async {
    if (_closing || _askingLeave) return;
    final RequestDraft draft = await ref.read(
      requestDraftControllerProvider.future,
    );
    if (!mounted) return;
    final int count = draft.documents.length;
    if (count == 0) {
      await _dismiss();
      return;
    }
    _askingLeave = true;
    final AppL10n l10n = context.l10n;
    final bool leave = await showQConfirmActionSheet(
      context,
      title: l10n.uploadLeaveTitle,
      message: l10n.uploadLeaveMessage(count),
      keepLabel: l10n.uploadLeaveKeep,
      confirmLabel: l10n.uploadLeaveRemove,
      sheetKey: const Key('upload-leave-sheet'),
      keepKey: const Key('upload-leave-keep'),
      confirmKey: const Key('upload-leave-remove'),
    );
    _askingLeave = false;
    if (!leave || !mounted) return;
    final RequestDraft latest = await ref.read(
      requestDraftControllerProvider.future,
    );
    await ref
        .read(requestDraftControllerProvider.notifier)
        .record(latest.copyWith(documents: const <RequestDocument>[]));
    if (!mounted) return;
    await _dismiss();
  }

  /// VD-29 step 4: details Back returns to the documents step.
  /// VD-29 round 3: the documents step's back button, as system back does.
  void _documentsBack() {
    if (_closing) return;
    ref.read(serviceSheetDocumentsPhaseProvider.notifier).hide();
  }

  void _detailsBack() {
    ref.read(serviceSheetDetailsPhaseProvider.notifier).hide();
    ref.read(serviceSheetDocumentsPhaseProvider.notifier).show();
  }

  /// VD-29 step 4: the last document was deleted, so back to the documents step.
  void _detailsNoDocuments() {
    ref.read(serviceSheetDetailsPhaseProvider.notifier).hide();
    ref.read(serviceSheetDocumentsPhaseProvider.notifier).show();
  }

  /// VD-29 job A: sent; land on the new request's detail page. Back there goes
  /// to Home. The detail page is pushed on the root navigator first, so the
  /// bottom nav stays covered while the sheet closes underneath it.
  bool _sentHandled = false;

  void _detailsSent() {
    if (_sentHandled) return;
    _sentHandled = true;
    final SubmittedRequest? sent = ref
        .read(requestSubmissionControllerProvider)
        .value;
    ref.invalidate(requestSubmissionControllerProvider);
    // Captured before the sheet closes: `go` rebuilds the root stack, so the
    // detail page is pushed on the next frame, above Home.
    final NavigatorState rootNavigator = Navigator.of(
      context,
      rootNavigator: true,
    );
    ref.read(serviceSheetDetailsPhaseProvider.notifier).hide();
    ref.read(serviceSelectSheetVisibilityProvider.notifier).close();
    context.go(AppRoutes.home);
    if (sent != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        rootNavigator.push<void>(
          MaterialPageRoute<void>(
            builder: (_) => RequestDetailScreen(requestId: sent.id),
          ),
        );
      });
    }
  }

  /// VD-29 / ENP-003 / R-03: system Back steps back through the + flow. On the
  /// dial (step 1) it dismisses and stays on the current tab, matching the
  /// scrim tap.
  void _systemBack() {
    if (_closing) return;
    if (ref.read(serviceSheetDetailsPhaseProvider)) {
      _detailsBack();
    } else if (ref.read(serviceSheetDocumentsPhaseProvider)) {
      ref.read(serviceSheetDocumentsPhaseProvider.notifier).hide();
    } else {
      // Close dial only — do not navigate (N-01: back used to pop the tab to Home).
      unawaited(_dismiss(stayOnTab: true));
    }
  }

  @override
  Widget build(BuildContext context) {
    ref.listen<String?>(serviceSheetExitRequestProvider, (
      String? previous,
      String? next,
    ) {
      if (next != null) unawaited(_dismiss(to: next));
    });
    // VD-29 job A: submission clears the draft, and Document details draws nothing
    // without documents, so it can be gone before submit() returns (the list
    // refresh follows). The + flow itself watches for the sent request.
    ref.listen<AsyncValue<SubmittedRequest?>>(
      requestSubmissionControllerProvider,
      (
        AsyncValue<SubmittedRequest?>? previous,
        AsyncValue<SubmittedRequest?> next,
      ) {
        if (next.value != null &&
            ref.read(serviceSheetDetailsPhaseProvider) &&
            !_sentHandled) {
          _detailsSent();
        }
      },
    );
    final double screenHeight = MediaQuery.sizeOf(context).height;
    final double topInset = MediaQuery.paddingOf(context).top;
    final double sheetHeight = screenHeight * ServiceSelectSheet.sheetFraction;
    final bool stepOne =
        !ref.watch(serviceSheetDetailsPhaseProvider) &&
        !ref.watch(serviceSheetDocumentsPhaseProvider);
    // Client and ENP both use Vencent's speed dial over the nav (same widget and
    // animation). ENP options differ: Upload for client / Upload for yourself.
    final bool dialOpen = stepOne;
    _syncDial(dialOpen);

    // BackButtonListener: dial lives in the root overlay, so route PopScope alone
    // does not always win over shell-tab back (ENP-003 / N-01).
    return BackButtonListener(
      onBackButtonPressed: () async {
        _systemBack();
        return true;
      },
      child: PopScope(
        canPop: false,
        onPopInvokedWithResult: (bool didPop, Object? _) {
          if (!didPop) _systemBack();
        },
        child: Stack(
          children: <Widget>[
            if (dialOpen)
              Positioned.fill(
                child: OverlayPortal(
                  controller: _dial,
                  overlayLocation: OverlayChildLocation.rootOverlay,
                  overlayChildBuilder: (BuildContext context) =>
                      Positioned.fill(child: _dialContent()),
                  child: const SizedBox.expand(),
                ),
              )
            else ...<Widget>[
              // Regression from 009b0bc4f: the old step-1 page background
              // (service-select-outside) also backed the documents step below its
              // top sheet. Without it the page behind shows through.
              const Positioned.fill(
                child: ColoredBox(
                  key: Key('service-flow-background'),
                  color: AppPalette.white,
                ),
              ),
              Positioned(
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                child: SlideTransition(
                  key: const Key('service-select-slide'),
                  position: _slide,
                  child: ref.watch(serviceSheetDetailsPhaseProvider)
                      ? DocumentDetailsContent(
                          topInset: topInset,
                          onBack: _detailsBack,
                          onClose: () => unawaited(_closeUpload()),
                          onNoDocuments: _detailsNoDocuments,
                          onSent: _detailsSent,
                        )
                      : TweenAnimationBuilder<double>(
                          tween: Tween<double>(begin: 0, end: 1),
                          duration: const Duration(milliseconds: 280),
                          curve: Curves.easeOutCubic,
                          builder:
                              (BuildContext context, double t, Widget? _) =>
                                  AddDocumentsSheetContent(
                                    topInset: topInset,
                                    onClose: () => unawaited(_closeUpload()),
                                    onContinue: _documentsContinue,
                                    // Same as system back: back to step 1.
                                    onBack: _documentsBack,
                                    morphFrom: sheetHeight,
                                    morphProgress: t,
                                  ),
                        ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _dialContent() {
    final bool isEnp = ref.watch(currentProfileProvider).value?.isEnp == true;
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (bool didPop, Object? _) {
        if (!didPop) _systemBack();
      },
      child: ClientServiceSpeedDial(
        progress: _controller,
        // Mockup v3: the scrim closes step 1 and stays on the tab.
        onDismiss: () => unawaited(_dismiss(stayOnTab: true)),
        onNotarize: () => unawaited(_choose(AppointmentPurpose.notarization)),
        onConsultation: () =>
            unawaited(_choose(AppointmentPurpose.consultation)),
        onUploadForClient: isEnp ? () => unawaited(_uploadForClient()) : null,
      ),
    );
  }
}
