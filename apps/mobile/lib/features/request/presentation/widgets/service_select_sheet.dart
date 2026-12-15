import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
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

final NotifierProvider<ServiceSheetModeDone, bool> serviceSheetModeDoneProvider =
    NotifierProvider<ServiceSheetModeDone, bool>(ServiceSheetModeDone.new);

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

  static const Duration enterDuration = Duration(milliseconds: 300);
  static const Duration exitDuration = Duration(milliseconds: 280);

  static const Color pageBackground = Color(0xFFF2F4F7);
  static const Color sheetBottom = Color(0xFFDCEBFF);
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

  AppointmentPurpose? _selected;
  bool _closing = false;

  @override
  void initState() {
    super.initState();
    unawaited(_controller.forward());
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  /// Slides the sheet back up off the top, then lands on [to]: by default the client
  /// Home tab, or Documents for a lawyer, who opened it from there.
  Future<void> _dismiss({String? to}) async {
    if (_closing) return;
    _closing = true;
    await _controller.reverse();
    if (!mounted) return;
    ref.read(serviceSheetDocumentsPhaseProvider.notifier).hide();
    ref.read(serviceSheetDetailsPhaseProvider.notifier).hide();
    ref.read(serviceSheetExitRequestProvider.notifier).clear();
    ref.read(serviceSelectSheetVisibilityProvider.notifier).close();
    final bool isEnp = ref.read(currentProfileProvider).value?.isEnp == true;
    context.go(to ?? (isEnp ? AppRoutes.documents : AppRoutes.home));
  }

  /// VD-29: tapping a service card acts at once; there is no Continue button.
  Future<void> _choose(AppointmentPurpose purpose) async {
    if (_closing || _pickingMode) return;
    setState(() => _selected = purpose);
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
      setState(() => _selected = null);
      return;
    }
    ref.read(serviceSheetDocumentsDoneProvider.notifier).clear();
    ref.read(serviceSheetModeDoneProvider.notifier).mark();
    ref.read(serviceSheetDocumentsPhaseProvider.notifier).show();
  }

  bool _pickingMode = false;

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

  /// VD-29: system Back goes to the previous step. On step 1 it stays put;
  /// only the X leaves the + flow.
  void _systemBack() {
    if (_closing) return;
    if (ref.read(serviceSheetDetailsPhaseProvider)) {
      _detailsBack();
    } else if (ref.read(serviceSheetDocumentsPhaseProvider)) {
      ref.read(serviceSheetDocumentsPhaseProvider.notifier).hide();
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
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final Color brand = theme.colorScheme.primary;
    final double screenHeight = MediaQuery.sizeOf(context).height;
    final double topInset = MediaQuery.paddingOf(context).top;
    final double sheetHeight = screenHeight * ServiceSelectSheet.sheetFraction;

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (bool didPop, Object? _) {
        if (!didPop) _systemBack();
      },
      child: Stack(
        children: <Widget>[
          // The page under the sheet. A tap here does nothing: only the X
          // leaves the + flow (VD-29).
          const Positioned.fill(
            child: AbsorbPointer(
              key: Key('service-select-outside'),
              child: ColoredBox(color: ServiceSelectSheet.pageBackground),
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
                      onClose: () => unawaited(_dismiss()),
                      onNoDocuments: _detailsNoDocuments,
                      onSent: _detailsSent,
                    )
                  : ref.watch(serviceSheetDocumentsPhaseProvider)
                  ? TweenAnimationBuilder<double>(
                      tween: Tween<double>(begin: 0, end: 1),
                      duration: const Duration(milliseconds: 280),
                      curve: Curves.easeOutCubic,
                      builder: (BuildContext context, double t, Widget? _) =>
                          AddDocumentsSheetContent(
                            topInset: topInset,
                            onClose: () => unawaited(_dismiss()),
                            onContinue: _documentsContinue,
                            // Same as system back: back to step 1.
                            onBack: _documentsBack,
                            morphFrom: sheetHeight,
                            morphProgress: t,
                          ),
                    )
                  : Column(
                mainAxisSize: MainAxisSize.min,
                children: <Widget>[
                  Container(
                    key: const Key('service-select-sheet'),
                    height: sheetHeight,
                    width: double.infinity,
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                        colors: <Color>[
                          brand,
                          AppPalette.white,
                          ServiceSelectSheet.sheetBottom,
                        ],
                        stops: const <double>[0, 0.5, 1],
                      ),
                      borderRadius: const BorderRadius.vertical(
                        bottom: Radius.circular(28),
                      ),
                      boxShadow: <BoxShadow>[
                        BoxShadow(
                          color: AppPalette.navy.withValues(alpha: 0.12),
                          blurRadius: 24,
                          offset: const Offset(0, 8),
                        ),
                      ],
                    ),
                    child: Padding(
                      padding: EdgeInsets.fromLTRB(20, topInset + 8, 20, 24),
                      child: Column(
                        children: <Widget>[
                          Align(
                            alignment: Alignment.centerRight,
                            child: Semantics(
                              button: true,
                              label: l10n.serviceSelectClose,
                              child: Material(
                                color: AppPalette.white.withValues(alpha: 0.35),
                                shape: const CircleBorder(),
                                child: InkWell(
                                  key: const Key('service-select-close'),
                                  customBorder: const CircleBorder(),
                                  onTap: () => unawaited(_dismiss()),
                                  child: const SizedBox(
                                    width: 40,
                                    height: 40,
                                    child: Icon(
                                      Icons.close,
                                      color: AppPalette.navy,
                                    ),
                                  ),
                                ),
                              ),
                            ),
                          ),
                          const Spacer(),
                          Semantics(
                            header: true,
                            child: Column(
                              children: <Widget>[
                                Text(
                                  l10n.serviceSelectTitleLine1,
                                  textAlign: TextAlign.center,
                                  style: theme.textTheme.headlineLarge
                                      ?.copyWith(
                                        color: AppPalette.navy,
                                        fontWeight: FontWeight.w700,
                                      ),
                                ),
                                Text(
                                  l10n.serviceSelectTitleLine2,
                                  textAlign: TextAlign.center,
                                  style: theme.textTheme.headlineLarge
                                      ?.copyWith(
                                        color: AppPalette.navy.withValues(
                                          alpha: 0.6,
                                        ),
                                        fontWeight: FontWeight.w500,
                                      ),
                                ),
                              ],
                            ),
                          ),
                          const Spacer(),
                          Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              for (final AppointmentPurpose purpose
                                  in AppointmentPurpose.values) ...<Widget>[
                                if (purpose != AppointmentPurpose.values.first)
                                  const SizedBox(width: 12),
                                Expanded(
                                  child: _ServiceCard(
                                    purpose: purpose,
                                    selected: _selected == purpose,
                                    onTap: () => unawaited(_choose(purpose)),
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _ServiceCard extends StatelessWidget {
  const _ServiceCard({
    required this.purpose,
    required this.selected,
    required this.onTap,
  });

  final AppointmentPurpose purpose;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final Color brand = theme.colorScheme.primary;
    final IconData icon = switch (purpose) {
      AppointmentPurpose.notarization => Icons.verified_outlined,
      AppointmentPurpose.consultation => Icons.balance_outlined,
    };

    return Semantics(
      button: true,
      selected: selected,
      // VD-29 round 3: the guide text is gone, so the cards are shorter: a
      // fixed height instead of the old near-square aspect ratio.
      child: SizedBox(
        height: 112,
        child: Material(
          color: AppPalette.white.withValues(alpha: 0.72),
          borderRadius: BorderRadius.circular(16),
          child: InkWell(
            key: Key('service-select-card-${purpose.name}'),
            borderRadius: BorderRadius.circular(16),
            onTap: onTap,
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 150),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(16),
                border: Border.all(
                  color: selected ? brand : AppSemanticColors.borderSubtle,
                  width: selected ? 2 : 1,
                ),
              ),
              child: Stack(
                children: <Widget>[
                  Center(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: <Widget>[
                        Icon(icon, size: 28, color: AppPalette.navy),
                        const SizedBox(height: 8),
                        // One line on narrow phones: the name shrinks to fit
                        // rather than wrapping.
                        FittedBox(
                          fit: BoxFit.scaleDown,
                          child: Text(
                            purpose.labelOf(l10n),
                            key: Key('service-select-label-${purpose.name}'),
                            maxLines: 1,
                            softWrap: false,
                            style: theme.textTheme.titleMedium?.copyWith(
                              color: AppPalette.navy,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  if (selected)
                    Positioned(
                      top: 0,
                      right: 0,
                      child: Container(
                        key: Key('service-select-check-${purpose.name}'),
                        width: 28,
                        height: 28,
                        decoration: BoxDecoration(
                          color: brand,
                          shape: BoxShape.circle,
                        ),
                        child: const Icon(
                          Icons.check,
                          size: 18,
                          color: AppPalette.white,
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
