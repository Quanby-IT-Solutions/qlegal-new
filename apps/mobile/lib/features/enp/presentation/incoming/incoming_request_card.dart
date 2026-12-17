import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:path_provider/path_provider.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/core/support/bottom_obstruction.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_pdf_viewer_screen.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/daily/available_documents_data.dart';
import 'package:mobile/features/enp/presentation/enp_quote_sheet.dart';
import 'package:mobile/features/enp/presentation/home/enp_availability.dart';
import 'package:mobile/features/enp/presentation/incoming/incoming_request_controller.dart';
import 'package:mobile/features/enp/presentation/incoming/incoming_request_stack.dart';
import 'package:mobile/features/enp/presentation/incoming/incoming_request_state.dart';
import 'package:mobile/features/enp/presentation/incoming/incoming_timer_bar.dart';
import 'package:mobile/features/enp/presentation/incoming/middle_ellipsis.dart';
import 'package:mobile/features/request/presentation/widgets/service_select_sheet.dart';
import 'package:mobile/features/session/presentation/widgets/session_signing_sheet.dart'
    show activeSigningWebViewCount;

/// Floating incoming-request card stack above the frosted nav.
///
/// Mounted from [QAppShell] and rendered in the root navigator's [Overlay] so it
/// appears above any ENP screen (including root-navigator pushed routes) while
/// deferring during live notarial sessions, QSign/IEN/ENB WebView flows, and
/// the + sheet.
class IncomingRequestHost extends ConsumerStatefulWidget {
  const IncomingRequestHost({
    super.key,
    required this.location,
    required this.enabled,
    this.navVisible = true,
  });

  final String location;
  final bool enabled;
  final bool navVisible;

  /// Routes where the pop-up must be deferred until the ENP leaves.
  static bool isDeferredLocation(String location) =>
      location.startsWith(AppRoutes.sessionLive) ||
      location.contains('/ien-sign') ||
      location.contains('/enb-sign') ||
      location.contains('/qsign-sign');

  @override
  ConsumerState<IncomingRequestHost> createState() =>
      _IncomingRequestHostState();
}

class _IncomingRequestHostState extends ConsumerState<IncomingRequestHost> {
  String? _announcedKey;
  int _lastTakenNoticeRevision = 0;
  bool _reviewOpen = false;
  OverlayEntry? _overlayEntry;
  double _bottomOffset = AppSpacing.sm;
  late final GoRouter _router;
  ProviderSubscription<IncomingRequestState>? _controllerSub;

  static String _shortId(String id) =>
      id.length <= 6 ? id : id.substring(id.length - 6);

  String get _currentLocation {
    try {
      return _router.routerDelegate.currentConfiguration.uri.path;
    } catch (_) {
      return widget.location;
    }
  }

  @override
  void initState() {
    super.initState();
    _router = ref.read(appRouterProvider);
    _router.routerDelegate.addListener(_onEnvironmentChanged);
    activeSigningWebViewCount.addListener(_onEnvironmentChanged);
    // Listen on ProviderContainer directly so TickerMode disabling QAppShell
    // while a root-navigator route is on top cannot pause overlay updates.
    _controllerSub = ProviderScope.containerOf(context, listen: false)
        .listen<IncomingRequestState>(
          incomingRequestControllerProvider,
          (_, _) => _onEnvironmentChanged(),
        );
  }

  @override
  void dispose() {
    _controllerSub?.close();
    _controllerSub = null;
    _router.routerDelegate.removeListener(_onEnvironmentChanged);
    activeSigningWebViewCount.removeListener(_onEnvironmentChanged);
    _removeOverlay();
    super.dispose();
  }

  void _onEnvironmentChanged() {
    if (!mounted) return;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) setState(() {});
    });
  }

  void _removeOverlay() {
    if (_overlayEntry != null) {
      debugPrint('[incoming] overlay remove');
      _overlayEntry!.remove();
      _overlayEntry = null;
    }
  }

  void _syncOverlay({
    required bool shouldShow,
    required IncomingRequestState offer,
    required double bottomOffset,
  }) {
    if (!shouldShow) {
      if (_overlayEntry != null) {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted) _removeOverlay();
        });
      }
      return;
    }

    _bottomOffset = bottomOffset;
    final String sid = _shortId(offer.record?.id ?? '');
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final OverlayState? overlay =
          _router.routerDelegate.navigatorKey.currentState?.overlay;
      if (overlay == null) {
        debugPrint('[incoming] overlay null id=$sid');
        return;
      }
      if (_overlayEntry == null) {
        debugPrint('[incoming] overlay insert id=$sid');
        _overlayEntry = OverlayEntry(
          builder: (BuildContext overlayCtx) => _buildOverlayContent(
            overlayCtx,
            ref.read(incomingRequestControllerProvider),
            _bottomOffset,
          ),
        );
        overlay.insert(_overlayEntry!);
      } else {
        debugPrint('[incoming] overlay markNeedsBuild id=$sid');
        _overlayEntry!.markNeedsBuild();
      }
    });
  }

  void _showHostSnackBar(SnackBar snackBar) {
    final BuildContext? navCtx =
        _router.routerDelegate.navigatorKey.currentContext;
    final ScaffoldMessengerState? messenger =
        (navCtx != null ? ScaffoldMessenger.maybeOf(navCtx) : null) ??
        ScaffoldMessenger.maybeOf(context);
    messenger?.showSnackBar(snackBar);
  }

  @override
  Widget build(BuildContext context) {
    final IncomingRequestState offer = widget.enabled
        ? ref.watch(incomingRequestControllerProvider)
        : const IncomingRequestState.hidden();
    final bool sheetOpen = ref.watch(serviceSelectSheetVisibilityProvider);
    // Watch so a DND flip rebuilds and the controller can hide the stack.
    ref.watch(enpAvailabilityProvider);
    final double navHeight = ref.watch(bottomObstructionProvider);

    final String currentLocation = _currentLocation;
    final bool deferred =
        sheetOpen ||
        activeSigningWebViewCount.value > 0 ||
        IncomingRequestHost.isDeferredLocation(currentLocation);

    // Sync deferred state to controller so collected cards revalidate on exit.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      ref.read(incomingRequestControllerProvider.notifier).setDeferred(deferred);
    });

    // Show one-time notice when a card leaves because another notary approved it.
    if (widget.enabled &&
        offer.takenNoticeRevision > _lastTakenNoticeRevision) {
      _lastTakenNoticeRevision = offer.takenNoticeRevision;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        _showHostSnackBar(
          SnackBar(content: Text(context.l10n.enpIncomingClaimedElsewhere)),
        );
      });
    }

    final bool shouldShow = widget.enabled && !deferred && offer.visible;
    final bool onShellRouteWithNav =
        widget.navVisible && currentLocation == widget.location;
    final double bottomOffset = onShellRouteWithNav
        ? navHeight + AppSpacing.sm
        : MediaQuery.paddingOf(context).bottom + AppSpacing.sm;

    if (shouldShow &&
        offer.phase == IncomingRequestPhase.offer &&
        offer.record != null) {
      final EnpRecord record = offer.record!;
      final int pos = offer.clampedFrontIndex + 1;
      final int vis = offer.visibleCount;
      final String key = '${record.id}:$pos/$vis';
      if (_announcedKey != key) {
        final bool isNewRecord =
            _announcedKey == null || !_announcedKey!.startsWith('${record.id}:');
        _announcedKey = key;
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (!mounted) return;
          if (isNewRecord) {
            // Spec §9.4: Sound / Vibrate switches — haptic and alert only when on.
            final EnpAvailabilityState prefs = ref.read(enpAvailabilityProvider);
            if (prefs.vibrate) {
              unawaited(HapticFeedback.mediumImpact());
            }
            if (prefs.sound) {
              unawaited(SystemSound.play(SystemSoundType.alert));
            }
          }
          final String clientLabel = record.clientShortName.isNotEmpty
              ? record.clientShortName
              : (record.clientName.isNotEmpty
                    ? record.clientName
                    : availableDocumentName(record));
          final String message = vis > 1
              ? context.l10n.enpIncomingStackAnnouncement(pos, vis, clientLabel)
              : context.l10n.enpIncomingSingleAnnouncement(clientLabel);
          unawaited(
            QSemantics.announce(
              context,
              message,
              assertiveness: Assertiveness.assertive,
            ),
          );
        });
      }
    } else if (!shouldShow) {
      _announcedKey = null;
    }

    _syncOverlay(
      shouldShow: shouldShow,
      offer: offer,
      bottomOffset: bottomOffset,
    );

    return const SizedBox.shrink();
  }

  Widget _buildOverlayContent(
    BuildContext overlayContext,
    IncomingRequestState offer,
    double bottomOffset,
  ) {
    if (!offer.visible || offer.record == null) {
      return const SizedBox.shrink();
    }
    final EnpRecord record = offer.record!;
    // Float above frosted nav, 12 dp sides, 12 dp above nav, navy scrim.
    return Positioned.fill(
      child: Stack(
        children: <Widget>[
          Positioned.fill(
            child: GestureDetector(
              onTap: () {}, // Scrim absorbs taps; dismiss is Not now / OK.
              behavior: HitTestBehavior.opaque,
              child: ColoredBox(
                color: AppPalette.navy.withValues(alpha: 0.32),
              ),
            ),
          ),
          Positioned(
            left: AppSpacing.sm,
            right: AppSpacing.sm,
            bottom: bottomOffset,
            child: IncomingRequestStack(
              state: offer,
              reviewOpen: _reviewOpen,
              onNotNow: () {
                final AppL10n l10n = overlayContext.l10n;
                ref.read(incomingRequestControllerProvider.notifier).notNow();
                _showHostSnackBar(
                  SnackBar(content: Text(l10n.enpIncomingHiddenSnackbar)),
                );
              },
              onApprove: () => _approve(overlayContext),
              onReview: () => _review(overlayContext, record),
              onOk: () =>
                  ref.read(incomingRequestControllerProvider.notifier).dismiss(),
              onLater: () => ref
                  .read(incomingRequestControllerProvider.notifier)
                  .laterAfterApprove(),
              onSendQuote: () => _sendQuote(overlayContext, record),
              onBrowseOpen: () {
                ref
                    .read(incomingRequestControllerProvider.notifier)
                    .dismissAll();
                _router.go(AppRoutes.enpAvailable);
              },
              onPrevious: () => ref
                  .read(incomingRequestControllerProvider.notifier)
                  .previousCard(),
              onNext: () => ref
                  .read(incomingRequestControllerProvider.notifier)
                  .nextCard(),
              onTimedOut: () {
                final AppL10n l10n = overlayContext.l10n;
                ref
                    .read(incomingRequestControllerProvider.notifier)
                    .expireFront();
                _showHostSnackBar(
                  SnackBar(
                    duration: const Duration(seconds: 4),
                    content: Text(l10n.enpIncomingTimedOutSnackbar),
                    action: SnackBarAction(
                      label: l10n.enpIncomingTimedOutView,
                      onPressed: () {
                        ref
                            .read(incomingRequestControllerProvider.notifier)
                            .dismissAll();
                        _router.go(AppRoutes.enpAvailable);
                      },
                    ),
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _approve(BuildContext context) async {
    final IncomingRequestController ctl = ref.read(
      incomingRequestControllerProvider.notifier,
    );
    try {
      final EnpRecord? claimed = await ctl.approve();
      if (!context.mounted) return;
      if (claimed != null && ref.read(enpAvailabilityProvider).vibrate) {
        unawaited(HapticFeedback.lightImpact());
      }
    } on StateError catch (e) {
      if (!context.mounted) return;
      if (e.message == 'qredits') {
        _showHostSnackBar(
          SnackBar(content: Text(context.l10n.enpApptsYouNeedMoreQredits)),
        );
      }
    } catch (e) {
      if (!context.mounted) return;
      _showHostSnackBar(SnackBar(content: Text(enpError(e))));
    }
  }

  Future<void> _sendQuote(BuildContext context, EnpRecord row) async {
    final EnpAppointmentsClient api = ref.read(enpAppointmentsClientProvider);
    ref.read(incomingRequestControllerProvider.notifier).dismiss();
    await Navigator.of(context).push<bool>(
      QPage.imperative<bool>(
        builder: (_) => EnpQuoteSheet(
          record: row,
          loadDocumentTypes: () => api.quoteDocumentTypes(row),
          loadSavedExternalPayment: api.savedExternalPayment,
          loadBillingCompanies: api.billingCompanies,
          onSend: (body) async {
            await api.reviewAction(row.id, 'send-quote', body);
          },
        ),
      ),
    );
  }

  Future<void> _review(BuildContext context, EnpRecord row) async {
    final List<Map<String, dynamic>> files = [
      for (final f in row.objects('files'))
        if ('${f['fileObjectId'] ?? ''}'.isNotEmpty) f,
    ];
    if (files.isEmpty) return;
    final Map<String, dynamic> file = files.first;
    final EnpAppointmentsClient api = ref.read(enpAppointmentsClientProvider);
    setState(() => _reviewOpen = true);
    _overlayEntry?.markNeedsBuild();
    try {
      final bytes = await api.file(file['fileObjectId'] as String);
      if (!context.mounted) return;
      final String name =
          (file['displayName'] ?? file['documentName']) as String? ??
          'document.pdf';
      if ((file['mimeType'] as String? ?? '').startsWith('image/')) {
        await Navigator.of(context).push<void>(
          QPage.imperative<void>(
            builder: (ctx) => Scaffold(
              appBar: AppBar(title: Text(name)),
              body: Center(
                child: InteractiveViewer(
                  child: Image.memory(
                    bytes,
                    semanticLabel: ctx.l10n.enpApptsDocumentImageLabel(name),
                  ),
                ),
              ),
            ),
          ),
        );
        return;
      }
      final directory = await (await getTemporaryDirectory()).createTemp(
        'enp-incoming-review-',
      );
      try {
        final local = File('${directory.path}/document.pdf');
        await local.writeAsBytes(bytes, flush: true);
        if (!context.mounted) return;
        await Navigator.of(context).push<void>(
          QPage.imperative<void>(
            builder: (ctx) => Scaffold(
              body: NotarizedPdfViewerScreen(
                path: local.path,
                title: name,
                onBack: () => Navigator.pop(ctx),
              ),
            ),
          ),
        );
      } finally {
        await directory.delete(recursive: true);
      }
    } catch (e) {
      if (!context.mounted) return;
      _showHostSnackBar(SnackBar(content: Text(enpError(e))));
    } finally {
      if (mounted) {
        setState(() => _reviewOpen = false);
        _overlayEntry?.markNeedsBuild();
      }
    }
  }
}

/// The white floating front card itself (offer / approved / taken).
class IncomingRequestCard extends StatelessWidget {
  const IncomingRequestCard({
    super.key,
    required this.state,
    required this.onNotNow,
    required this.onApprove,
    required this.onReview,
    required this.onOk,
    required this.onLater,
    required this.onSendQuote,
    required this.onBrowseOpen,
    this.timerProgress = 0,
    this.remainingSeconds = 60,
    this.timerUrgent = false,
    this.onPrevious,
    this.onNext,
  });

  final IncomingRequestState state;
  final double timerProgress;
  final int remainingSeconds;
  final bool timerUrgent;
  final VoidCallback onNotNow;
  final VoidCallback onApprove;
  final VoidCallback onReview;
  final VoidCallback onOk;
  final VoidCallback onLater;
  final VoidCallback onSendQuote;
  final VoidCallback onBrowseOpen;
  final VoidCallback? onPrevious;
  final VoidCallback? onNext;

  static const Color _feePanelSurface = Color(0xFFF8FBFB);

  static final ButtonStyle _outlinedActionStyle = OutlinedButton.styleFrom(
    minimumSize: const Size(0, 48),
    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
    foregroundColor: AppPalette.navy,
    backgroundColor: AppPalette.white,
    side: const BorderSide(color: AppSemanticColors.borderStrong),
    shape: const RoundedRectangleBorder(borderRadius: AppRadius.fieldAll),
    textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
  );

  static final ButtonStyle _filledActionStyle = FilledButton.styleFrom(
    minimumSize: const Size(0, 48),
    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
    backgroundColor: AppPalette.royalBlue,
    foregroundColor: AppPalette.white,
    shape: const RoundedRectangleBorder(borderRadius: AppRadius.fieldAll),
    textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
  );

  @override
  Widget build(BuildContext context) {
    final EnpRecord? record = state.record;
    if (record == null) return const SizedBox.shrink();

    return DecoratedBox(
      decoration: const BoxDecoration(
        borderRadius: AppRadius.cardAll,
        boxShadow: <BoxShadow>[
          BoxShadow(
            offset: Offset(0, 12),
            blurRadius: 40,
            color: Color(0x470B2A68),
          ),
        ],
      ),
      child: Material(
        key: const Key('enp-incoming-request-card'),
        elevation: 0,
        color: AppPalette.white,
        borderRadius: AppRadius.cardAll,
        clipBehavior: Clip.antiAlias,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            if (state.phase == IncomingRequestPhase.offer)
              IncomingTimerBar(
                progress: timerProgress,
                urgent: timerUrgent,
              ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 6),
              child: switch (state.phase) {
                IncomingRequestPhase.hidden => const SizedBox.shrink(),
                IncomingRequestPhase.taken => _TakenBody(
                  record: record,
                  moreOpen: state.moreOpen,
                  onOk: onOk,
                  onBrowseOpen: onBrowseOpen,
                  filledStyle: _filledActionStyle,
                ),
                IncomingRequestPhase.approved => _ApprovedBody(
                  onSendQuote: onSendQuote,
                  onLater: onLater,
                  outlinedStyle: _outlinedActionStyle,
                  filledStyle: _filledActionStyle,
                ),
                IncomingRequestPhase.offer => _OfferBody(
                  key: ValueKey<String>(record.id),
                  record: record,
                  estimateTokens: state.estimateTokens,
                  busy: state.busy,
                  currentIndex: state.clampedFrontIndex,
                  visibleCount: state.visibleCount,
                  overflowCount: state.overflowCount,
                  remainingSeconds: remainingSeconds,
                  timerUrgent: timerUrgent,
                  onNotNow: onNotNow,
                  onApprove: onApprove,
                  onReview: onReview,
                  onBrowseOpen: onBrowseOpen,
                  onPrevious: onPrevious,
                  onNext: onNext,
                  outlinedStyle: _outlinedActionStyle,
                  filledStyle: _filledActionStyle,
                ),
              },
            ),
          ],
        ),
      ),
    );
  }
}

class _OfferBody extends StatefulWidget {
  const _OfferBody({
    super.key,
    required this.record,
    required this.estimateTokens,
    required this.busy,
    required this.currentIndex,
    required this.visibleCount,
    required this.overflowCount,
    required this.remainingSeconds,
    required this.timerUrgent,
    required this.onNotNow,
    required this.onApprove,
    required this.onReview,
    required this.onBrowseOpen,
    required this.onPrevious,
    required this.onNext,
    required this.outlinedStyle,
    required this.filledStyle,
  });

  final EnpRecord record;
  final int? estimateTokens;
  final bool busy;
  final int currentIndex;
  final int visibleCount;
  final int overflowCount;
  final int remainingSeconds;
  final bool timerUrgent;
  final VoidCallback onNotNow;
  final VoidCallback onApprove;
  final VoidCallback onReview;
  final VoidCallback onBrowseOpen;
  final VoidCallback? onPrevious;
  final VoidCallback? onNext;
  final ButtonStyle outlinedStyle;
  final ButtonStyle filledStyle;

  @override
  State<_OfferBody> createState() => _OfferBodyState();
}

class _OfferBodyState extends State<_OfferBody> {
  bool _whyExpanded = false;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final EnpRecord record = widget.record;
    final int pages = availableDocumentPages(record);
    final DateTime? created = record.date('createdAt');
    final String mode = switch (record.text('sessionMode')) {
      'remote' => l10n.enpIncomingModeVideo,
      'in_person' => l10n.enpIncomingModeInPerson,
      _ => l10n.enpIncomingModeVideo,
    };
    final int signers = record.number('signerCount', 1);
    final String fullName = availableDocumentName(record);
    final TextStyle fileNameStyle =
        (theme.textTheme.titleMedium ?? const TextStyle()).copyWith(
          fontSize: 16,
          height: 21 / 16,
          fontWeight: FontWeight.w700,
          color: AppPalette.navy,
        );
    final TextStyle bodyStyle =
        (theme.textTheme.bodySmall ?? const TextStyle()).copyWith(
          fontSize: 12.5,
          height: 18 / 12.5,
          color: AppSemanticColors.textSecondary,
        );
    final String whyText = record.text('directEnpUserId').isNotEmpty
        ? l10n.enpIncomingWhyDirect
        : l10n.enpIncomingWhyYouSeeThis;

    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        if (widget.visibleCount > 1)
          _PagerRow(
            currentIndex: widget.currentIndex,
            visibleCount: widget.visibleCount,
            overflowCount: widget.overflowCount,
            onPrevious: widget.onPrevious,
            onNext: widget.onNext,
            onViewAll: widget.onBrowseOpen,
          )
        else
          const SizedBox(height: AppSpacing.xs),
        Wrap(
          spacing: 6,
          runSpacing: 6,
          children: <Widget>[
            _Pill(label: l10n.enpIncomingNewRequest, filled: true),
            _Pill(label: l10n.enpIncomingSharedPool, filled: false),
          ],
        ),
        const SizedBox(height: 10),
        LayoutBuilder(
          builder: (BuildContext context, BoxConstraints constraints) {
            final String displayed = middleEllipsis(
              fullName,
              style: fileNameStyle,
              maxWidth: constraints.maxWidth,
              textScaler: MediaQuery.textScalerOf(context),
              textDirection: Directionality.of(context),
              maxLines: 2,
            );
            return Tooltip(
              message: fullName,
              triggerMode: TooltipTriggerMode.longPress,
              child: Text(
                displayed,
                style: fileNameStyle,
                maxLines: 2,
                semanticsLabel: fullName,
              ),
            );
          },
        ),
        const SizedBox(height: AppSpacing.xxs),
        Text(
          <String>[
            if (record.clientShortName.isNotEmpty)
              l10n.enpIncomingFromClient(record.clientShortName),
            if (pages > 0) l10n.enpIncomingPages(pages),
            if (created != null)
              l10n.enpIncomingUploadedAt(DateFormat('h:mm a').format(created)),
          ].join(' · '),
          style: bodyStyle,
        ),
        const SizedBox(height: AppSpacing.xs),
        Wrap(
          spacing: 6,
          runSpacing: 6,
          children: <Widget>[
            const _Pill(label: 'REN', filled: false),
            _Pill(label: mode, filled: false),
            _Pill(label: l10n.enpIncomingSigners(signers), filled: false),
          ],
        ),
        const SizedBox(height: 10),
        DecoratedBox(
          decoration: const BoxDecoration(
            color: IncomingRequestCard._feePanelSurface,
            borderRadius: AppRadius.fieldAll,
          ),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                _FeeRow(
                  label: l10n.enpIncomingUsesLabel,
                  value: widget.estimateTokens == null
                      ? l10n.enpIncomingUsesQreditsUnknown
                      : l10n.enpIncomingUsesQreditsValue(
                          widget.estimateTokens!,
                        ),
                ),
                const SizedBox(height: 2),
                _FeeRow(
                  label: l10n.enpIncomingFeeLabel,
                  value: l10n.enpIncomingFeeValue,
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.xxs),
        _WhyDisclosure(
          expanded: _whyExpanded,
          heading: l10n.enpIncomingWhyHeading,
          body: whyText,
          onToggle: () => setState(() => _whyExpanded = !_whyExpanded),
        ),
        const SizedBox(height: 10),
        IncomingTimerLine(
          remainingSeconds: widget.remainingSeconds,
          urgent: widget.timerUrgent,
        ),
        const SizedBox(height: 10),
        Row(
          children: <Widget>[
            Expanded(
              child: OutlinedButton(
                style: widget.outlinedStyle,
                onPressed: widget.busy ? null : widget.onNotNow,
                child: Text(l10n.enpIncomingNotNow),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: FilledButton(
                style: widget.filledStyle,
                onPressed: widget.busy ? null : widget.onApprove,
                child: Text(
                  widget.busy
                      ? l10n.enpDailyApproving
                      : l10n.enpIncomingApprove,
                ),
              ),
            ),
          ],
        ),
        Center(
          child: TextButton(
            style: TextButton.styleFrom(
              minimumSize: const Size(0, 44),
              tapTargetSize: MaterialTapTargetSize.shrinkWrap,
              foregroundColor: AppPalette.royalBlue,
              textStyle: const TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
              ),
            ),
            onPressed: widget.busy ? null : widget.onReview,
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: <Widget>[
                const Icon(Icons.visibility_outlined, size: 18),
                const SizedBox(width: 6),
                Text(l10n.enpIncomingReviewFirst),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class _PagerRow extends StatelessWidget {
  const _PagerRow({
    required this.currentIndex,
    required this.visibleCount,
    required this.overflowCount,
    required this.onPrevious,
    required this.onNext,
    required this.onViewAll,
  });

  final int currentIndex;
  final int visibleCount;
  final int overflowCount;
  final VoidCallback? onPrevious;
  final VoidCallback? onNext;
  final VoidCallback onViewAll;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final bool canPrev = currentIndex > 0 && onPrevious != null;
    final bool canNext = currentIndex < visibleCount - 1 && onNext != null;
    final int current = currentIndex + 1;

    return SizedBox(
      height: 48,
      child: Row(
        children: <Widget>[
          Semantics(
            button: true,
            enabled: canPrev,
            label: l10n.enpIncomingPreviousRequest,
            child: InkWell(
              onTap: canPrev ? onPrevious : null,
              borderRadius: AppRadius.fieldAll,
              child: SizedBox(
                width: 44,
                height: 48,
                child: Icon(
                  Icons.chevron_left,
                  size: 22,
                  color: canPrev
                      ? AppPalette.navy
                      : AppSemanticColors.disabledForeground,
                ),
              ),
            ),
          ),
          Semantics(
            label: l10n.enpIncomingPagerSemantics(current, visibleCount),
            excludeSemantics: true,
            child: ConstrainedBox(
              constraints: const BoxConstraints(minWidth: 44),
              child: Text(
                l10n.enpIncomingPagerCount(current, visibleCount),
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.labelLarge?.copyWith(
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                  color: AppPalette.navy,
                  fontFeatures: const <FontFeature>[
                    FontFeature.tabularFigures(),
                  ],
                ),
              ),
            ),
          ),
          Semantics(
            button: true,
            enabled: canNext,
            label: l10n.enpIncomingNextRequest,
            child: InkWell(
              onTap: canNext ? onNext : null,
              borderRadius: AppRadius.fieldAll,
              child: SizedBox(
                width: 44,
                height: 48,
                child: Icon(
                  Icons.chevron_right,
                  size: 22,
                  color: canNext
                      ? AppPalette.navy
                      : AppSemanticColors.disabledForeground,
                ),
              ),
            ),
          ),
          const Spacer(),
          if (overflowCount > 0)
            InkWell(
              onTap: onViewAll,
              borderRadius: AppRadius.fieldAll,
              child: SizedBox(
                height: 48,
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 8),
                  child: Center(
                    child: Text(
                      l10n.enpIncomingMoreViewAll(overflowCount),
                      style: Theme.of(context).textTheme.labelMedium?.copyWith(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w600,
                        color: AppPalette.royalBlue,
                      ),
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _FeeRow extends StatelessWidget {
  const _FeeRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: <Widget>[
        Flexible(
          child: Text(
            label,
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
              fontSize: 12.5,
              height: 20 / 12.5,
              color: AppSemanticColors.textSecondary,
            ),
          ),
        ),
        const SizedBox(width: AppSpacing.sm),
        Flexible(
          child: Text(
            value,
            textAlign: TextAlign.end,
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
              fontSize: 12.5,
              height: 20 / 12.5,
              fontWeight: FontWeight.w600,
              color: AppPalette.navy,
              fontFeatures: const <FontFeature>[FontFeature.tabularFigures()],
            ),
          ),
        ),
      ],
    );
  }
}

class _WhyDisclosure extends StatelessWidget {
  const _WhyDisclosure({
    required this.expanded,
    required this.heading,
    required this.body,
    required this.onToggle,
  });

  final bool expanded;
  final String heading;
  final String body;
  final VoidCallback onToggle;

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        Semantics(
          button: true,
          expanded: expanded,
          child: InkWell(
            onTap: onToggle,
            borderRadius: AppRadius.fieldAll,
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 44),
              child: DecoratedBox(
                decoration: BoxDecoration(
                  border: expanded
                      ? null
                      : const Border(
                          bottom: BorderSide(color: AppSurfaces.hairline),
                        ),
                ),
                child: Row(
                  children: <Widget>[
                    const Icon(
                      Icons.info_outline,
                      size: 18,
                      color: AppPalette.royalBlue,
                    ),
                    const SizedBox(width: 6),
                    Expanded(
                      child: Text(
                        heading,
                        style: Theme.of(context).textTheme.labelMedium?.copyWith(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w600,
                          color: AppPalette.royalBlue,
                        ),
                      ),
                    ),
                    Icon(
                      expanded
                          ? Icons.keyboard_arrow_up
                          : Icons.keyboard_arrow_down,
                      size: 20,
                      color: AppPalette.navy,
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
        if (expanded)
          DecoratedBox(
            decoration: const BoxDecoration(
              color: AppPalette.lightBlue,
              borderRadius: BorderRadius.vertical(bottom: Radius.circular(12)),
            ),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              child: Text(
                body,
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  fontSize: 12,
                  height: 17 / 12,
                  color: AppPalette.navy,
                ),
              ),
            ),
          ),
      ],
    );
  }
}

class _ApprovedBody extends StatelessWidget {
  const _ApprovedBody({
    required this.onSendQuote,
    required this.onLater,
    required this.outlinedStyle,
    required this.filledStyle,
  });

  final VoidCallback onSendQuote;
  final VoidCallback onLater;
  final ButtonStyle outlinedStyle;
  final ButtonStyle filledStyle;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.xs),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Text(
            l10n.enpIncomingApprovedTitle,
            style: theme.textTheme.titleMedium?.copyWith(
              color: AppPalette.navy,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
          Text(l10n.enpIncomingApprovedBody, style: theme.textTheme.bodyMedium),
          const SizedBox(height: AppSpacing.md),
          Row(
            children: <Widget>[
              Expanded(
                child: OutlinedButton(
                  style: outlinedStyle,
                  onPressed: onLater,
                  child: Text(l10n.enpIncomingLater),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: FilledButton(
                  style: filledStyle,
                  onPressed: onSendQuote,
                  child: Text(l10n.enpIncomingSendQuote),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _TakenBody extends StatelessWidget {
  const _TakenBody({
    required this.record,
    required this.moreOpen,
    required this.onOk,
    required this.onBrowseOpen,
    required this.filledStyle,
  });

  final EnpRecord record;
  final int moreOpen;
  final VoidCallback onOk;
  final VoidCallback onBrowseOpen;
  final ButtonStyle filledStyle;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.xs),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Row(
            children: <Widget>[
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  color: theme.colorScheme.surfaceContainerHighest,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: const Icon(Icons.person_off_outlined),
              ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Text(
                  l10n.enpIncomingTakenTitle,
                  style: theme.textTheme.titleMedium?.copyWith(
                    color: AppPalette.navy,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          Text(
            l10n.enpIncomingClaimedElsewhere,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: AppPalette.navy,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: AppSpacing.xxs),
          Text(
            l10n.enpIncomingTakenBody(
              availableDocumentName(record),
              record.clientShortName.isEmpty
                  ? record.clientName
                  : record.clientShortName,
            ),
            style: theme.textTheme.bodySmall?.copyWith(
              color: AppSemanticColors.textSecondary,
            ),
          ),
          const SizedBox(height: AppSpacing.xxs),
          Text(
            l10n.enpIncomingNothingCharged,
            style: theme.textTheme.bodySmall?.copyWith(
              color: AppSemanticColors.textSecondary,
            ),
          ),
          if (moreOpen > 0) ...<Widget>[
            const SizedBox(height: AppSpacing.sm),
            Material(
              color: theme.colorScheme.surfaceContainerHighest,
              borderRadius: AppRadius.fieldAll,
              child: InkWell(
                onTap: onBrowseOpen,
                borderRadius: AppRadius.fieldAll,
                child: Padding(
                  padding: const EdgeInsets.all(AppSpacing.sm),
                  child: Row(
                    children: <Widget>[
                      const Icon(Icons.description_outlined),
                      const SizedBox(width: AppSpacing.sm),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            Text(
                              l10n.enpIncomingMoreUploadsOpen(moreOpen),
                              style: theme.textTheme.bodyMedium?.copyWith(
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                            Text(
                              l10n.enpIncomingAvailableDocumentsLink,
                              style: theme.textTheme.bodySmall,
                            ),
                          ],
                        ),
                      ),
                      const Icon(Icons.chevron_right),
                    ],
                  ),
                ),
              ),
            ),
          ],
          const SizedBox(height: AppSpacing.md),
          FilledButton(
            style: filledStyle,
            onPressed: onOk,
            child: Text(l10n.enpIncomingOk),
          ),
        ],
      ),
    );
  }
}

class _Pill extends StatelessWidget {
  const _Pill({required this.label, required this.filled});

  final String label;
  final bool filled;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: filled ? AppPalette.lightBlue : AppPalette.white,
        borderRadius: AppRadius.pillAll,
        border: filled
            ? null
            : Border.all(color: AppSurfaces.hairline),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        child: Text(
          label,
          style: Theme.of(context).textTheme.labelSmall?.copyWith(
            fontSize: 11.5,
            color: filled
                ? AppPalette.royalBlue
                : AppSemanticColors.textSecondary,
            fontWeight: FontWeight.w600,
          ),
        ),
      ),
    );
  }
}
