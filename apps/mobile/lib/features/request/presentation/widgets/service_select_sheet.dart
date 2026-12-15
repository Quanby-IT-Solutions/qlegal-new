import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/request/presentation/widgets/add_documents_sheet.dart';
import 'package:mobile/features/request/presentation/widgets/document_details_step.dart';
import 'package:mobile/features/documents/presentation/screens/request_detail_screen.dart';
import 'package:mobile/features/request/presentation/widgets/preferred_appointment_sheet.dart';
import 'package:mobile/features/request/presentation/widgets/session_mode_sheet.dart';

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

/// VD-29 B — true while the sheet shows the notarization "Choose your session mode" step.
class ServiceSheetModePhase extends Notifier<bool> {
  @override
  bool build() => false;

  void show() => state = true;

  void hide() => state = false;
}

final NotifierProvider<ServiceSheetModePhase, bool> serviceSheetModePhaseProvider =
    NotifierProvider<ServiceSheetModePhase, bool>(ServiceSheetModePhase.new);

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

  /// Slides the sheet back up off the top, then lands on the client Home tab.
  Future<void> _dismiss({String to = AppRoutes.home}) async {
    if (_closing) return;
    _closing = true;
    await _controller.reverse();
    if (!mounted) return;
    ref.read(serviceSheetDocumentsPhaseProvider.notifier).hide();
    ref.read(serviceSheetModePhaseProvider.notifier).hide();
    ref.read(serviceSheetDetailsPhaseProvider.notifier).hide();
    ref.read(serviceSheetExitRequestProvider.notifier).clear();
    ref.read(serviceSelectSheetVisibilityProvider.notifier).close();
    context.go(to);
  }

  Future<void> _continue() async {
    final AppointmentPurpose? chosen = _selected;
    if (chosen == null || _closing) return;
    _closing = true;
    final RequestDraft draft = await ref.read(
      requestDraftControllerProvider.future,
    );
    await ref
        .read(requestDraftControllerProvider.notifier)
        .record(draft.withPurpose(chosen));
    ref.read(serviceSelectEntryProvider.notifier).mark();
    if (!mounted) return;
    if (chosen == AppointmentPurpose.notarization) {
      // VD-29 A: the documents step replaces this content inside the same sheet.
      _closing = false;
      ref.read(serviceSheetDocumentsDoneProvider.notifier).clear();
      ref.read(serviceSheetDocumentsPhaseProvider.notifier).show();
      return;
    }
    ref.read(serviceSelectSheetVisibilityProvider.notifier).close();
    context.go(AppRoutes.requestWizard);
  }

  /// VD-29 B: documents Continue shows the session mode step inside the same sheet.
  Future<void> _documentsContinue() async {
    // Drop the purpose field's focus so the keyboard closes before the mode step shows.
    FocusManager.instance.primaryFocus?.unfocus();
    // VD-29: ask for the preferred appointment first; cancelling stays on step 2.
    final bool picked = await showPreferredAppointmentSheet(context);
    if (!picked || !mounted) return;
    ref.read(serviceSheetDocumentsPhaseProvider.notifier).hide();
    ref.read(serviceSheetModeDoneProvider.notifier).clear();
    ref.read(serviceSheetModePhaseProvider.notifier).show();
  }

  /// VD-29 B: mode Back returns to the documents step.
  void _modeBack() {
    ref.read(serviceSheetModePhaseProvider.notifier).hide();
    ref.read(serviceSheetDocumentsPhaseProvider.notifier).show();
  }

  /// VD-29 step 4: mode Continue shows Document details inside the same + flow.
  void _modeContinue() {
    ref.read(serviceSheetModePhaseProvider.notifier).hide();
    ref.read(serviceSheetDetailsPhaseProvider.notifier).show();
  }

  /// VD-29 step 4: details Back returns to the session mode step.
  void _detailsBack() {
    ref.read(serviceSheetDetailsPhaseProvider.notifier).hide();
    ref.read(serviceSheetModePhaseProvider.notifier).show();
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
        if (!didPop) unawaited(_dismiss());
      },
      child: Stack(
        children: <Widget>[
          // The page under the sheet, and the area a tap outside dismisses.
          Positioned.fill(
            child: GestureDetector(
              key: const Key('service-select-outside'),
              behavior: HitTestBehavior.opaque,
              onTap: () => unawaited(_dismiss()),
              child: const ColoredBox(color: ServiceSelectSheet.pageBackground),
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
                  : ref.watch(serviceSheetModePhaseProvider)
                  ? SessionModeSheetContent(
                      topInset: topInset,
                      onBack: _modeBack,
                      onClose: () => unawaited(_dismiss()),
                      onContinue: _modeContinue,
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
                                    onTap: () =>
                                        setState(() => _selected = purpose),
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 40),
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 24),
                    child: SizedBox(
                      width: double.infinity,
                      height: 56,
                      child: FilledButton(
                        key: const Key('service-select-continue'),
                        onPressed: _selected == null
                            ? null
                            : () => unawaited(_continue()),
                        style: FilledButton.styleFrom(
                          backgroundColor: brand,
                          foregroundColor: AppPalette.white,
                          disabledBackgroundColor: brand.withValues(
                            alpha: 0.45,
                          ),
                          disabledForegroundColor: AppPalette.white,
                          shape: const StadiumBorder(),
                          textStyle: theme.textTheme.titleMedium?.copyWith(
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        child: Text(l10n.commonContinue),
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
      child: AspectRatio(
        // VD-29: the approved mockup's cards, about as tall as they are wide.
        aspectRatio: 1 / 1.1,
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
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Icon(icon, size: 28, color: AppPalette.navy),
                      const Spacer(),
                      Text(
                        purpose.labelOf(l10n),
                        style: theme.textTheme.titleMedium?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ],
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
