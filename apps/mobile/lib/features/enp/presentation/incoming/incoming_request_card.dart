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
import 'package:mobile/features/enp/presentation/deck_turn_countdown.dart';
import 'package:mobile/features/enp/presentation/enp_quote_sheet.dart';
import 'package:mobile/features/enp/presentation/home/enp_availability.dart';
import 'package:mobile/features/enp/presentation/incoming/incoming_request_controller.dart';
import 'package:mobile/features/enp/presentation/incoming/incoming_request_state.dart';
import 'package:mobile/features/request/presentation/widgets/service_select_sheet.dart';
import 'package:mobile/features/session/presentation/widgets/session_signing_sheet.dart'
    show activeSigningWebViewCount;

/// Floating incoming-request card above the frosted nav (spec §9, mockups 09/17/19).
///
/// Mounted from [QAppShell] and rendered in the root navigator's [Overlay] so it
/// appears above any ENP screen (including root-navigator pushed routes) while
/// deferring during live notarial sessions and QSign/IEN WebView flows.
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
  String? _announcedId;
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

  @override
  Widget build(BuildContext context) {
    final IncomingRequestState offer = widget.enabled
        ? ref.watch(incomingRequestControllerProvider)
        : const IncomingRequestState.hidden();
    final bool sheetOpen = ref.watch(serviceSelectSheetVisibilityProvider);
    // Watch so a DND flip rebuilds and the controller can hide the card.
    ref.watch(enpAvailabilityProvider);
    final double navHeight = ref.watch(bottomObstructionProvider);

    final String currentLocation = _currentLocation;
    final bool deferred =
        sheetOpen ||
        activeSigningWebViewCount.value > 0 ||
        IncomingRequestHost.isDeferredLocation(currentLocation);

    // Sync deferred state to controller so queued events flush when leaving.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      ref.read(incomingRequestControllerProvider.notifier).setDeferred(deferred);
    });

    final bool shouldShow = widget.enabled && !deferred && offer.visible;
    final bool onShellRouteWithNav =
        widget.navVisible && currentLocation == widget.location;
    final double bottomOffset = onShellRouteWithNav
        ? navHeight + AppSpacing.sm
        : MediaQuery.paddingOf(context).bottom + AppSpacing.sm;

    if (shouldShow &&
        offer.phase == IncomingRequestPhase.offer &&
        offer.record != null &&
        _announcedId != offer.record!.id) {
      final EnpRecord record = offer.record!;
      _announcedId = record.id;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        // Spec §9.4: Sound / Vibrate switches — haptic and alert only when on.
        final EnpAvailabilityState prefs = ref.read(enpAvailabilityProvider);
        if (prefs.vibrate) {
          unawaited(HapticFeedback.mediumImpact());
        }
        if (prefs.sound) {
          unawaited(SystemSound.play(SystemSoundType.alert));
        }
        unawaited(
          QSemantics.announce(
            context,
            context.l10n.enpIncomingAnnouncement(
              availableDocumentName(record),
            ),
            assertiveness: Assertiveness.assertive,
          ),
        );
      });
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
    // Spec §9.2: float above frosted nav, 12 dp sides, light scrim (mockup 09/17).
    return Positioned.fill(
      child: Stack(
        children: <Widget>[
          Positioned.fill(
            child: GestureDetector(
              onTap: () {}, // Scrim absorbs taps; dismiss is Not now / OK.
              behavior: HitTestBehavior.opaque,
              child: ColoredBox(
                color: Colors.black.withValues(alpha: 0.18),
              ),
            ),
          ),
          Positioned(
            left: AppSpacing.sm,
            right: AppSpacing.sm,
            bottom: bottomOffset,
            child: IncomingRequestCard(
              state: offer,
              onNotNow: () {
                final AppL10n l10n = overlayContext.l10n;
                ref.read(incomingRequestControllerProvider.notifier).notNow();
                ScaffoldMessenger.maybeOf(overlayContext)?.showSnackBar(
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
                ref.read(incomingRequestControllerProvider.notifier).dismiss();
                _router.go(AppRoutes.enpAvailable);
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
      if (claimed != null &&
          ref.read(enpAvailabilityProvider).vibrate) {
        unawaited(HapticFeedback.lightImpact());
      }
    } on StateError catch (e) {
      if (!context.mounted) return;
      if (e.message == 'qredits') {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(context.l10n.enpApptsYouNeedMoreQredits)),
        );
      }
    } catch (e) {
      if (!context.mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(enpError(e))));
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
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(enpError(e))));
    }
  }
}

/// The white floating card itself (offer / approved / taken).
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
  });

  final IncomingRequestState state;
  final VoidCallback onNotNow;
  final VoidCallback onApprove;
  final VoidCallback onReview;
  final VoidCallback onOk;
  final VoidCallback onLater;
  final VoidCallback onSendQuote;
  final VoidCallback onBrowseOpen;

  static const ButtonStyle _actionStyle = ButtonStyle(
    minimumSize: WidgetStatePropertyAll<Size>(Size(0, 52)),
    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
  );

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final EnpRecord record = state.record!;

    return Material(
      key: const Key('enp-incoming-request-card'),
      elevation: 8,
      shadowColor: Colors.black26,
      color: theme.colorScheme.surface,
      borderRadius: AppRadius.dialogAll,
      clipBehavior: Clip.antiAlias,
      child: Semantics(
        liveRegion: true,
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.md),
          child: switch (state.phase) {
            IncomingRequestPhase.hidden => const SizedBox.shrink(),
            IncomingRequestPhase.taken => _TakenBody(
              record: record,
              moreOpen: state.moreOpen,
              onOk: onOk,
              onBrowseOpen: onBrowseOpen,
              actionStyle: _actionStyle,
            ),
            IncomingRequestPhase.approved => _ApprovedBody(
              onSendQuote: onSendQuote,
              onLater: onLater,
              actionStyle: _actionStyle,
            ),
            IncomingRequestPhase.offer => _OfferBody(
              record: record,
              moreOpen: state.moreOpen,
              estimateTokens: state.estimateTokens,
              busy: state.busy,
              onNotNow: onNotNow,
              onApprove: onApprove,
              onReview: onReview,
              actionStyle: _actionStyle,
            ),
          },
        ),
      ),
    );
  }
}

class _OfferBody extends StatelessWidget {
  const _OfferBody({
    required this.record,
    required this.moreOpen,
    required this.estimateTokens,
    required this.busy,
    required this.onNotNow,
    required this.onApprove,
    required this.onReview,
    required this.actionStyle,
  });

  final EnpRecord record;
  final int moreOpen;
  final int? estimateTokens;
  final bool busy;
  final VoidCallback onNotNow;
  final VoidCallback onApprove;
  final VoidCallback onReview;
  final ButtonStyle actionStyle;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final l10n = context.l10n;
    final int pages = availableDocumentPages(record);
    final DateTime? created = record.date('createdAt');
    final DateTime? poolUntil = record.poolOpenUntil;
    final String mode = switch (record.text('sessionMode')) {
      'remote' => l10n.enpIncomingModeVideo,
      'in_person' => l10n.enpIncomingModeInPerson,
      _ => l10n.enpIncomingModeVideo,
    };
    final int signers = record.number('signerCount', 1);

    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            _Pill(label: l10n.enpIncomingNewRequest, filled: true),
            const SizedBox(width: AppSpacing.xs),
            _Pill(label: l10n.enpIncomingSharedPool, filled: false),
            const Spacer(),
            if (poolUntil != null && record.poolOpenVisible())
              DeckTurnCountdown(expiresAt: poolUntil),
          ],
        ),
        const SizedBox(height: AppSpacing.sm),
        Text(
          availableDocumentName(record),
          style: theme.textTheme.titleLarge?.copyWith(
            color: AppPalette.navy,
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: AppSpacing.xxs),
        Text(
          [
            if (record.clientShortName.isNotEmpty)
              l10n.enpIncomingFromClient(record.clientShortName),
            if (pages > 0) l10n.enpIncomingPages(pages),
            if (created != null)
              l10n.enpIncomingUploadedAt(DateFormat('h:mm a').format(created)),
          ].join(' · '),
          style: theme.textTheme.bodySmall?.copyWith(
            color: AppSemanticColors.textSecondary,
          ),
        ),
        const SizedBox(height: AppSpacing.xs),
        Wrap(
          spacing: AppSpacing.xs,
          runSpacing: AppSpacing.xxs,
          children: [
            _Pill(label: 'REN', filled: false),
            _Pill(label: mode, filled: false),
            _Pill(label: l10n.enpIncomingSigners(signers), filled: false),
          ],
        ),
        const SizedBox(height: AppSpacing.sm),
        Row(
          children: [
            Expanded(
              child: Text(
                estimateTokens == null
                    ? l10n.enpIncomingUsesQreditsEst
                    : l10n.enpIncomingUsesQredits(estimateTokens!),
                style: theme.textTheme.bodySmall,
                textAlign: TextAlign.end,
              ),
            ),
          ],
        ),
        Text(
          l10n.enpIncomingFeeToClient,
          style: theme.textTheme.bodySmall?.copyWith(
            color: AppSemanticColors.textSecondary,
          ),
          textAlign: TextAlign.end,
        ),
        const SizedBox(height: AppSpacing.sm),
        DecoratedBox(
          decoration: BoxDecoration(
            color: theme.colorScheme.primaryContainer.withValues(alpha: 0.45),
            borderRadius: AppRadius.controlAll,
          ),
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.sm),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(
                  Icons.info_outline,
                  size: AppSizing.iconSm,
                  color: theme.colorScheme.primary,
                ),
                const SizedBox(width: AppSpacing.xs),
                Expanded(
                  child: Text(
                    // Spec §9.3: shared-pool vs direct; pop-up only while Available.
                    record.text('directEnpUserId').isNotEmpty
                        ? l10n.enpIncomingWhyDirect
                        : l10n.enpIncomingWhyYouSeeThis,
                    style: theme.textTheme.bodySmall,
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.md),
        Row(
          children: [
            Expanded(
              child: OutlinedButton(
                style: actionStyle,
                onPressed: busy ? null : onNotNow,
                child: Text(l10n.enpIncomingNotNow),
              ),
            ),
            const SizedBox(width: AppSpacing.xs),
            Expanded(
              child: FilledButton(
                style: actionStyle,
                onPressed: busy ? null : onApprove,
                child: Text(
                  busy ? l10n.enpDailyApproving : l10n.enpIncomingApprove,
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: AppSpacing.xs),
        Row(
          children: [
            TextButton(
              style: TextButton.styleFrom(
                minimumSize: const Size(0, 44),
                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
              ),
              onPressed: busy ? null : onReview,
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(Icons.visibility_outlined, size: 18),
                  const SizedBox(width: AppSpacing.xxs),
                  Text(l10n.enpIncomingReviewFirst),
                ],
              ),
            ),
            const Spacer(),
            if (moreOpen > 0)
              Text(
                l10n.enpIncomingMoreOpen(moreOpen),
                style: theme.textTheme.bodySmall?.copyWith(
                  color: AppSemanticColors.textSecondary,
                ),
              ),
          ],
        ),
      ],
    );
  }
}

class _ApprovedBody extends StatelessWidget {
  const _ApprovedBody({
    required this.onSendQuote,
    required this.onLater,
    required this.actionStyle,
  });

  final VoidCallback onSendQuote;
  final VoidCallback onLater;
  final ButtonStyle actionStyle;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final l10n = context.l10n;
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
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
          children: [
            Expanded(
              child: OutlinedButton(
                style: actionStyle,
                onPressed: onLater,
                child: Text(l10n.enpIncomingLater),
              ),
            ),
            const SizedBox(width: AppSpacing.xs),
            Expanded(
              child: FilledButton(
                style: actionStyle,
                onPressed: onSendQuote,
                child: Text(l10n.enpIncomingSendQuote),
              ),
            ),
          ],
        ),
      ],
    );
  }
}

class _TakenBody extends StatelessWidget {
  const _TakenBody({
    required this.record,
    required this.moreOpen,
    required this.onOk,
    required this.onBrowseOpen,
    required this.actionStyle,
  });

  final EnpRecord record;
  final int moreOpen;
  final VoidCallback onOk;
  final VoidCallback onBrowseOpen;
  final ButtonStyle actionStyle;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final l10n = context.l10n;
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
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
          l10n.enpIncomingTakenBody(
            availableDocumentName(record),
            record.clientShortName.isEmpty
                ? record.clientName
                : record.clientShortName,
          ),
          style: theme.textTheme.bodyMedium,
        ),
        const SizedBox(height: AppSpacing.xxs),
        Text(
          l10n.enpIncomingNothingCharged,
          style: theme.textTheme.bodySmall?.copyWith(
            color: AppSemanticColors.textSecondary,
          ),
        ),
        if (moreOpen > 0) ...[
          const SizedBox(height: AppSpacing.sm),
          Material(
            color: theme.colorScheme.surfaceContainerHighest,
            borderRadius: AppRadius.controlAll,
            child: InkWell(
              onTap: onBrowseOpen,
              borderRadius: AppRadius.controlAll,
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.sm),
                child: Row(
                  children: [
                    const Icon(Icons.description_outlined),
                    const SizedBox(width: AppSpacing.sm),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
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
          style: actionStyle,
          onPressed: onOk,
          child: Text(l10n.enpIncomingOk),
        ),
      ],
    );
  }
}

class _Pill extends StatelessWidget {
  const _Pill({required this.label, required this.filled});

  final String label;
  final bool filled;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return DecoratedBox(
      decoration: BoxDecoration(
        color: filled
            ? theme.colorScheme.primaryContainer
            : theme.colorScheme.surface,
        borderRadius: AppRadius.pillAll,
        border: filled
            ? null
            : Border.all(color: theme.colorScheme.outlineVariant),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.sm,
          vertical: AppSpacing.xxs,
        ),
        child: Text(
          label,
          style: theme.textTheme.labelSmall?.copyWith(
            color: filled ? theme.colorScheme.primary : AppPalette.navy,
            fontWeight: FontWeight.w600,
          ),
        ),
      ),
    );
  }
}
