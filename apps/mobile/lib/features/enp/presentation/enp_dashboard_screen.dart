import 'dart:io';
import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/enp_theme.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_pdf_viewer_screen.dart';
import 'package:mobile/features/enp/data/enp_dashboard.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/help/presentation/screens/messages_route.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'enp_dashboard_charts.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/core/theme/app_typography.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/shared/widgets/q_screen_header.dart';
import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/shared/widgets/q_kpi_card.dart';
import 'package:mobile/shared/widgets/q_skeleton.dart';
import 'package:mobile/shared/widgets/q_status_badge.dart';
import 'package:mobile/features/enp/presentation/enp_appointments_screen.dart'
    show EnpRecordDetailScreen;
import 'package:mobile/features/enp/presentation/daily/available_documents_data.dart';
import 'package:mobile/features/enp/presentation/daily/daily_strings.dart';
import 'package:mobile/features/enp/presentation/daily/daily_widgets.dart';
import 'package:mobile/features/enp/presentation/notarial_book/notarial_book_client.dart'
    show EnbSyncCounts, enbSyncCountsProvider;

class EnpDashboardScreen extends StatelessWidget {
  const EnpDashboardScreen({super.key, required this.profile});
  final UserProfile profile;
  @override
  Widget build(BuildContext context) => Theme(
    data: EnpTheme.from(Theme.of(context)),
    child: _Dashboard(profile: profile),
  );
}

class _Dashboard extends ConsumerStatefulWidget {
  const _Dashboard({required this.profile});
  final UserProfile profile;
  @override
  ConsumerState<_Dashboard> createState() => _DashboardState();
}

class _DashboardState extends ConsumerState<_Dashboard>
    with WidgetsBindingObserver {
  AppL10n get l10n => context.l10n;

  bool _certificateBusy = false;
  final _now = DateTime.now();
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      ref.invalidate(enpDashboardProvider);
    }
  }

  Future<DashboardData> _refresh() => ref.refresh(enpDashboardProvider.future);

  void _appointments([bool inPerson = false]) => context.go(
    '${AppRoutes.enpAppointments}${inPerson ? '?tab=in-person' : ''}',
  );
  void _say(Object e) {
    if (mounted) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(enpError(e))));
    }
  }

  Future<void> _web(String path) async {
    final base = AppConfig.webPortalUrl;
    final uri = path.startsWith('https://')
        ? Uri.parse(path)
        : Uri.parse(base).resolve(path);
    if (!['http', 'https'].contains(uri.scheme)) return;
    final String portalFailed = context.l10n.enpDashOpenPortalFailed;
    try {
      if (!await launchUrl(uri, mode: LaunchMode.externalApplication)) {
        throw StateError(portalFailed);
      }
    } catch (e) {
      _say(e);
    }
  }

  Future<void> _certificate({bool share = false, bool sync = false}) async {
    if (_certificateBusy) return;
    setState(() => _certificateBusy = true);
    try {
      final client = ref.read(enpDashboardClientProvider);
      if (sync) {
        await client.syncCertificate();
        await _refresh();
      } else {
        final bytes = Uint8List.fromList(await client.certificatePdf());
        if (!mounted) return;
        if (share) {
          final box = context.findRenderObject() as RenderBox;
          await SharePlus.instance.share(
            ShareParams(
              files: [XFile.fromData(bytes, mimeType: 'application/pdf')],
              fileNameOverrides: ['ENP-certificate.pdf'],
              sharePositionOrigin: box.localToGlobal(Offset.zero) & box.size,
            ),
          );
        } else {
          final dir = await Directory(
            '${(await getTemporaryDirectory()).path}/enp-certificate',
          ).create();
          final file = await File(
            '${dir.path}/certificate.pdf',
          ).writeAsBytes(bytes);
          try {
            if (mounted) {
              await Navigator.of(context).push(
                QPage.imperative<void>(
                  builder: (ctx) => Scaffold(
                    body: NotarizedPdfViewerScreen(
                      path: file.path,
                      title: ctx.l10n.enpDashCertificateTitle,
                      onBack: () => Navigator.pop(ctx),
                    ),
                  ),
                ),
              );
            }
          } finally {
            if (await file.exists()) await file.delete();
          }
        }
      }
    } catch (e) {
      _say(e);
    } finally {
      if (mounted) setState(() => _certificateBusy = false);
    }
  }

  Widget _copy(String text) => Text(
    text,
    style: TextStyle(
      fontSize: AppTypeScale.caption.fontSize,
      color: EnpTheme.muted,
      height: 1.6,
    ),
  );
  Widget _heading(String label, IconData icon) => Padding(
    padding: const EdgeInsets.only(bottom: AppSpacing.sm),
    child: Row(
      children: [
        Icon(icon, size: 16, color: EnpTheme.muted),
        const SizedBox(width: AppSpacing.xs),
        Expanded(
          child: Text(
            label.toUpperCase(),
            style: TextStyle(
              fontSize: AppTypeScale.caption.fontSize,
              fontWeight: FontWeight.w600,
              letterSpacing: .6,
              color: EnpTheme.muted,
            ),
          ),
        ),
      ],
    ),
  );
  Widget _tile(
    String label,
    IconData icon,
    List<Widget> children, {
    VoidCallback? onTap,
    double minHeight = 0,
    Color? tint,
  }) => Padding(
    padding: const EdgeInsets.only(bottom: AppSpacing.md),
    child: Material(
      color: tint ?? Theme.of(context).colorScheme.surfaceContainer,
      borderRadius: AppRadius.cardAll,
      clipBehavior: Clip.antiAlias,
      child: Semantics(
        container: true,
        button: onTap != null,
        child: InkWell(
          onTap: onTap,
          child: Container(
            constraints: BoxConstraints(minHeight: minHeight),
            padding: const EdgeInsets.all(AppSpacing.lg),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Text(
                        label.toUpperCase(),
                        style: const TextStyle(
                          fontSize: AppTypeScale.sizeCompact,
                          fontWeight: FontWeight.w600,
                          letterSpacing: .6,
                          color: EnpTheme.muted,
                        ),
                      ),
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    Container(
                      padding: const EdgeInsets.all(AppSpacing.xs),
                      decoration: BoxDecoration(
                        color: Theme.of(
                          context,
                        ).colorScheme.surfaceContainerLowest,
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Icon(icon, size: 18, color: EnpTheme.primary),
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.sm),
                ...children,
              ],
            ),
          ),
        ),
      ),
    ),
  );
  Widget _accountCell(String label, String value, {bool good = false}) =>
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.xxs),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(
              label,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: AppTypeScale.sizeCompact,
                fontWeight: FontWeight.w500,
                color: Theme.of(context).hintColor,
              ),
            ),
            const SizedBox(height: AppSpacing.xxs),
            Row(
              children: <Widget>[
                if (good) ...[
                  Container(
                    width: AppSpacing.xs,
                    height: 6,
                    decoration: const BoxDecoration(
                      color: EnpTheme.primary,
                      shape: BoxShape.circle,
                    ),
                  ),
                  const SizedBox(width: AppSpacing.xs),
                ],
                Expanded(
                  child: Text(
                    value,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: AppTypeScale.caption.fontSize,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
      );

  Widget _stat(
    String label,
    String value,
    String subtitle,
    IconData icon, {
    bool good = false,
    VoidCallback? tap,
  }) => _tile(label, icon, [
    Row(
      children: [
        if (good) ...[
          Container(
            width: AppSpacing.xs,
            height: 6,
            decoration: const BoxDecoration(
              color: EnpTheme.primary,
              shape: BoxShape.circle,
            ),
          ),
          const SizedBox(width: AppSpacing.xs),
        ],
        Expanded(
          child: Text(
            value,
            style: TextStyle(
              fontSize: AppTypeScale.bodyMedium.fontSize,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
      ],
    ),
    const SizedBox(height: AppSpacing.xs),
    _copy(subtitle),
  ], onTap: tap);
  Widget _error(String section, String message) =>
      _tile('$section unavailable', Icons.error_outline, [
        _copy(message),
        Align(
          alignment: Alignment.centerLeft,
          child: OutlinedButton(
            onPressed: () => ref.invalidate(enpDashboardProvider),
            child: Text(context.l10n.enpDashTryAgain),
          ),
        ),
      ]);
  Widget _service(
    String title,
    String subtitle,
    IconData icon,
    VoidCallback action,
  ) => Padding(
    padding: const EdgeInsets.only(bottom: AppSpacing.sm),
    child: Material(
      color: Theme.of(context).colorScheme.surfaceContainerLowest,
      borderRadius: BorderRadius.circular(12),
      clipBehavior: Clip.antiAlias,
      child: ListTile(
        contentPadding: const EdgeInsets.all(AppSpacing.sm),
        leading: Icon(icon, color: EnpTheme.primary),
        title: Text(
          title,
          style: TextStyle(
            fontSize: AppTypeScale.caption.fontSize,
            fontWeight: FontWeight.w600,
          ),
        ),
        subtitle: Text(
          subtitle,
          style: const TextStyle(
            fontSize: AppTypeScale.sizeCompact,
            color: EnpTheme.muted,
          ),
        ),
        trailing: const Icon(Icons.chevron_right, size: 18),
        onTap: action,
      ),
    ),
  );
  void _guide() => showModalBottomSheet<void>(
    context: context,
    useSafeArea: true,
    isScrollControlled: true,
    builder: (ctx) => Padding(
      padding: const EdgeInsets.all(AppSpacing.xl),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            ctx.l10n.enpDashPortalGuide,
            style: TextStyle(
              fontSize: AppTypeScale.headingSmall.fontSize,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          _copy(context.l10n.enpDashReviewYourQreditBalance),
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: Text(ctx.l10n.enpDashClose),
          ),
        ],
      ),
    ),
  );
  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    if (!widget.profile.isEnp) {
      return Center(child: Text(context.l10n.enpDashNotEnpAccount));
    }
    final state = ref.watch(enpDashboardProvider);
    final profile = state.value?.profile;
    final name = '${profile?['name'] ?? widget.profile.name}'
        .trim()
        .split(RegExp(r'\s+'))
        .last;
    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: RefreshIndicator(
          onRefresh: () async {
            ref.invalidate(enpAvailableDocumentsProvider);
            try {
              await _refresh();
            } catch (_) {}
          },
          child: SingleChildScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            // Top as every other tab (MQA-13 I): see the Appointments screen.
            padding: AppLayout.behindBottomBar(
              context,
              EdgeInsets.fromLTRB(
                AppLayout.pageGutter,
                AppLayout.pagePadding.top,
                AppLayout.pageGutter,
                AppSpacing.xxl,
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // Client home redesign pattern (ClientTopBar): logo left, actions right,
                // no avatar — Profile lives under More.
                QScreenHeader(
                  onOpenQchat: () => context.push(AppRoutes.messages),
                  qchatUnread:
                      ref.watch(unreadConversationsProvider).value ?? 0,
                  onOpenNotifications: () =>
                      context.go(AppRoutes.notifications),
                  unread: ref.watch(
                    notificationCentreProvider.select(
                      (AsyncValue<NotificationInbox> inbox) =>
                          inbox.value?.unreadCount ?? 0,
                    ),
                  ),
                ),
                const SizedBox(height: AppSpacing.sm),
                Text(
                  DateFormat('EEEE, d MMM').format(_now),
                  style: Theme.of(
                    context,
                  ).textTheme.bodySmall?.copyWith(color: EnpTheme.muted),
                ),
                Semantics(
                  header: true,
                  child: Text(
                    name.isEmpty
                        ? context.l10n.enpDashWelcomeBack
                        : DailyStrings.greeting(l10n, _now, name),
                    style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                      color: AppPalette.navy,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                const SizedBox(height: AppSpacing.md),
                if (state.value == null && state.isLoading) ...[
                  const QSkeletonRows(count: 1),
                  const SizedBox(height: AppSpacing.sm),
                  const QSkeletonKpi(),
                  const SizedBox(height: AppSpacing.sm),
                  const QSkeletonRows(),
                ],
                if (state.hasError && state.value == null)
                  _error(context.l10n.enpDashDashboard, enpError(state.error!)),
                if (state.value != null) ..._content(state.value!),
              ],
            ),
          ),
        ),
      ),
    );
  }

  String _documentTypeLabelOf(EnpRecord a) => a.text('notarizationType').isEmpty
      ? ''
      : _documentTypeLabel(a.text('notarizationType'));

  List<EnpRecord> _allUpcoming(DashboardData d) => d.appointments
      .where(
        (a) =>
            !['cancelled', 'declined', 'ended'].contains(a.status) &&
            a.date('scheduledAt') != null &&
            a
                .date('scheduledAt')!
                .isAfter(_now.subtract(const Duration(hours: 1))),
      )
      .toList();

  /// Root navigator so the shell bar is covered (client request-detail pattern).
  Future<void> _openDetail(EnpRecord a) =>
      Navigator.of(context, rootNavigator: true).push<void>(
        QPage.imperative<void>(
          builder: (_) => EnpRecordDetailScreen(id: a.id, review: false),
        ),
      );

  /// The one-row practice status (spec §4.1 item 3): ready, or the single unlocking action.
  Widget _practiceStatus(DashboardData d) {
    final p = d.profile;
    final verified = p['identityStatus'] == 'verified';
    final certified = p['certificateStatus'] == 'active';
    final validation = Map<String, dynamic>.from(
      p['commissionValidation'] as Map? ?? {},
    );
    final blocked = validation['blocked'] == true;
    final missing = d.missingCredentials;
    final l10n = context.l10n;
    final (
      String title,
      String detail,
      VoidCallback action,
      bool ready,
    ) = !verified
        ? (
            l10n.enpDashKycStatus,
            l10n.enpDashCompleteKycVerification,
            () => _web('/profile?focus=kyc'),
            false,
          )
        : blocked
        ? (
            l10n.enpDashScCommission,
            '${validation['blockReason'] ?? l10n.enpDashCommissionNotActive}',
            () => context.push(AppRoutes.settings),
            false,
          )
        : missing.isNotEmpty
        ? (
            l10n.enpDashCompleteYourEnpProfile,
            l10n.enpDashCompleteTheseFieldsFor,
            () => _web('/profile?focus=notarial'),
            false,
          )
        : !certified
        ? (
            l10n.enpDashCertification,
            l10n.enpDashCompleteCertification,
            () => context.push(AppRoutes.settings),
            false,
          )
        : (
            DailyStrings.practiceReady(l10n),
            DailyStrings.practiceReadyDetail(l10n),
            () => context.push(AppRoutes.settings),
            true,
          );
    return DailyNotice(
      icon: ready ? Icons.verified_user_outlined : Icons.warning_amber_rounded,
      iconColor: ready ? AppSemanticColors.success : AppSemanticColors.warning,
      onTap: action,
      semanticLabel: '$title. $detail',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: Theme.of(context).textTheme.titleSmall?.copyWith(
              color: AppPalette.navy,
              fontWeight: FontWeight.w700,
            ),
          ),
          Text(detail, style: Theme.of(context).textTheme.bodySmall),
        ],
      ),
    );
  }

  /// The royal "Next session" hero (spec §4.1 item 4); hidden when nothing is scheduled.
  Widget? _hero(DashboardData d) {
    final next = d
        .upcoming(_now)
        .where((a) => ['confirmed', 'in_session'].contains(a.status))
        .firstOrNull;
    if (next == null) return null;
    final when = next.date('scheduledAt')!;
    final minutes = when.difference(_now).inMinutes;
    final live = next.status == 'in_session' || minutes <= 0;
    final remote = ['remote', 'hybrid'].contains(next.text('sessionMode'));
    final blocked = enpCommissionBlocks(widget.profile, next);
    final rejoin = next.status == 'in_session' || next.flag('canRejoin');
    final theme = Theme.of(context);
    final title = next.text('title').isEmpty ? next.clientName : next.title;
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.md),
      child: Semantics(
        container: true,
        label: '${DailyStrings.nextSession(l10n)}: $title',
        child: Container(
          key: const Key('enp-home-hero'),
          padding: const EdgeInsets.all(AppSpacing.lg),
          decoration: BoxDecoration(
            color: AppPalette.royalBlue,
            borderRadius: BorderRadius.circular(24),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                '${DailyStrings.nextSession(l10n).toUpperCase()} · ${live ? DailyStrings.nextSessionNow(l10n).toUpperCase() : DailyStrings.inMinutes(l10n, minutes).toUpperCase()}',
                style: theme.textTheme.labelSmall?.copyWith(
                  color: AppPalette.white,
                  fontWeight: FontWeight.w700,
                  letterSpacing: .8,
                ),
              ),
              const SizedBox(height: AppSpacing.xs),
              Text(
                title,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: theme.textTheme.titleLarge?.copyWith(
                  color: AppPalette.white,
                  fontWeight: FontWeight.w700,
                ),
              ),
              Text(
                [
                  if (next.clientName.isNotEmpty) next.clientName,
                  DateFormat('h:mm a').format(when),
                  if (next.number('durationMinutes') > 0)
                    '${next.number('durationMinutes')} min',
                ].join(' · '),
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: AppPalette.white,
                ),
              ),
              const SizedBox(height: AppSpacing.md),
              Row(
                children: [
                  if (remote)
                    Expanded(
                      child: FilledButton(
                        key: const Key('enp-home-open-lobby'),
                        style: FilledButton.styleFrom(
                          backgroundColor: AppPalette.white,
                          foregroundColor: AppPalette.royalBlue,
                        ),
                        onPressed: blocked
                            ? null
                            : () => context.push(
                                AppRoutes.sessionLobbyFor(next.id),
                              ),
                        child: Text(
                          rejoin ? DailyStrings.rejoin(l10n) : DailyStrings.openLobby(l10n),
                        ),
                      ),
                    ),
                  if (remote) const SizedBox(width: AppSpacing.sm),
                  Expanded(
                    child: FilledButton(
                      key: const Key('enp-home-hero-details'),
                      style: FilledButton.styleFrom(
                        backgroundColor: AppPalette.white.withValues(
                          alpha: .18,
                        ),
                        foregroundColor: AppPalette.white,
                      ),
                      onPressed: () => _openDetail(next),
                      child: Text(DailyStrings.details(l10n)),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _kpi(DashboardData d) {
    final tokensFailed = d.errors.containsKey('tokens');
    final balance = (d.map('tokens')['availableTokens'] ?? 0).toString();
    final quoted = d.monthly(_now).last.amount;
    return QKpiCard(
      key: const Key('enp-home-kpi'),
      cells: [
        QKpiCell(
          label: DailyStrings.kpiAwaiting(l10n),
          value: '${d.counts['pending'] ?? 0}',
          onTap: _appointments,
        ),
        QKpiCell(
          label: DailyStrings.kpiUpcoming(l10n),
          value: '${_allUpcoming(d).length}',
          onTap: _appointments,
        ),
        QKpiCell(
          label: DailyStrings.kpiQredits(l10n),
          value: tokensFailed ? '—' : balance,
          onTap: () => context.push(AppRoutes.enpQredits),
        ),
        QKpiCell(
          label:
              '${DailyStrings.kpiQuoted(l10n)} (${DateFormat('MMM').format(_now)})',
          value: '₱${NumberFormat('#,##0').format(quoted)}',
        ),
      ],
    );
  }

  /// Qredit debt, paid-and-waiting and cancellation notes, then the purchase action
  /// (the line under the KPI card, spec §4.1 item 5).
  Widget _qreditNotes(DashboardData d) {
    final p = d.profile;
    final tokens = d.map('tokens');
    final debt = (tokens['tokenDebt'] as num? ?? 0) > 0;
    final grant = p['tokenGrantFromSubOrg'] == true;
    final enabled = p['tokenPurchaseModuleEnabled'] == true;
    final note = debt
        ? context.l10n.enpDashOutstandingDebtQreditsClear(tokens['tokenDebt'])
        // **Paid for, and not spendable yet** (`WN-289`): `availableTokens` excludes
        // Qredits whose AltPayNet approval has not come back, so the balance did not move.
        : (tokens['pendingApprovalTokens'] as num? ?? 0) > 0
        ? context.l10n.enpDashQreditsPaidAndWaiting(
            tokens['pendingApprovalTokens'],
          )
        : (tokens['fromCancellationTokens'] as num? ?? 0) > 0
        ? context.l10n.enpDashFromCancelledBookings(
            tokens['fromCancellationTokens'],
          )
        : null;
    return Padding(
      padding: const EdgeInsets.only(top: AppSpacing.sm),
      child: Row(
        children: [
          Expanded(
            child: note == null
                ? (!enabled && !grant
                      ? _copy(context.l10n.enpDashQreditsComingSoon)
                      : const SizedBox.shrink())
                : _copy(note),
          ),
          if (grant || enabled)
            TextButton(
              onPressed: () => _web('/profile?focus=tokens'),
              child: Text(
                grant
                    ? context.l10n.enpDashRequestQredits
                    : context.l10n.enpDashPurchaseQredits,
              ),
            ),
        ],
      ),
    );
  }

  Widget _availableSection() {
    final docs = ref.watch(enpAvailableDocumentsProvider);
    final rows = docs.value == null
        ? <EnpRecord>[]
        : availableDocumentRows(docs.value!, widget.profile, now: _now);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        DailySectionHeader(
          title: DailyStrings.availableDocuments(l10n),
          action: DailyStrings.viewAll(l10n),
          onAction: () => context.go(AppRoutes.enpAvailable),
        ),
        if (docs.hasError && docs.value == null)
          _error(
            DailyStrings.availableDocuments(l10n),
            DailyStrings.sectionUnavailable(l10n),
          )
        else if (docs.value == null)
          const QSkeletonRows(count: 2)
        else if (rows.isEmpty)
          DailyNotice(
            icon: Icons.inbox_outlined,
            child: Text(DailyStrings.noAvailable(l10n)),
          )
        else
          DailyGroup(
            children: [
              for (final r in rows.take(2))
                DailyRow(
                  key: Key('enp-home-available-${r.id}'),
                  semanticLabel: '${availableDocumentName(r)}, ${r.clientName}',
                  onTap: () => context.go(AppRoutes.enpAvailable),
                  leading: Container(
                    width: 40,
                    height: 40,
                    decoration: BoxDecoration(
                      color: Theme.of(
                        context,
                      ).colorScheme.surfaceContainerLowest,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: const Icon(
                      Icons.description_outlined,
                      color: AppPalette.royalBlue,
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        availableDocumentName(r),
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: Theme.of(context).textTheme.titleSmall?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Wrap(
                        spacing: AppSpacing.xs,
                        runSpacing: AppSpacing.xxs,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          // Deck countdown removed — web has no pool-rotation UI.
                          QStatusBadge(
                            label: DailyStrings.openForQuotes(l10n),
                            tone: QStatusTone.inProgress,
                            wordSafe: true,
                          ),
                          if (r.date('createdAt') != null)
                            Text(
                              DateFormat('h:mm a').format(r.date('createdAt')!),
                              style: Theme.of(context).textTheme.bodySmall,
                            ),
                        ],
                      ),
                    ],
                  ),
                ),
            ],
          ),
      ],
    );
  }

  Widget _upcomingSection(DashboardData d) {
    final upcoming = d.upcoming(_now).take(3).toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        DailySectionHeader(
          title: DailyStrings.upcomingSessions(l10n),
          action: DailyStrings.viewAll(l10n),
          onAction: _appointments,
        ),
        if (d.errors['appointments'] != null)
          _error(DailyStrings.upcomingSessions(l10n), d.errors['appointments']!)
        else if (upcoming.isEmpty)
          DailyNotice(
            icon: Icons.event_available_outlined,
            child: Text(context.l10n.enpDashNoUpcomingSessions),
          )
        else
          DailyGroup(
            children: [
              for (final a in upcoming)
                DailyRow(
                  key: Key('enp-home-upcoming-${a.id}'),
                  semanticLabel:
                      '${a.displayTitle(documentFallback: context.l10n.enpApptsDocument)}, ${a.statusLabel}, ${DateFormat('MMM d, h:mm a').format(a.date('scheduledAt')!)}',
                  onTap: () => _openDetail(a),
                  leading: DailyDateBlock(
                    top: DateFormat('d').format(a.date('scheduledAt')!),
                    bottom: DateFormat(
                      'MMM',
                    ).format(a.date('scheduledAt')!).toUpperCase(),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        a.displayTitle(
                          documentFallback: context.l10n.enpApptsDocument,
                        ),
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: Theme.of(context).textTheme.titleSmall?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      // The same label mapping as the Document type overview
                      // ("Acknowledgment"), not the raw key.
                      if (_documentTypeLabelOf(a).isNotEmpty)
                        Text(
                          _documentTypeLabelOf(a),
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                      const SizedBox(height: 2),
                      Wrap(
                        spacing: AppSpacing.xs,
                        runSpacing: AppSpacing.xxs,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          QStatusBadge.enp(
                            label: a.statusLabel,
                            status: a.status,
                          ),
                          Text(
                            DateFormat('h:mm a').format(a.date('scheduledAt')!),
                            style: Theme.of(context).textTheme.bodySmall,
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
            ],
          ),
      ],
    );
  }

  /// The monthly book reminder (spec §4.1 item 8): pending SC sync from the
  /// shared [enbSyncCountsProvider] (ENP-005 / R-08) plus the due date.
  Widget _bookSection() {
    final due = DateTime(_now.year, _now.month, 10);
    final month = DateFormat(
      'MMMM',
    ).format(DateTime(_now.year, _now.month - 1));
    final AsyncValue<EnbSyncCounts> sync = ref.watch(enbSyncCountsProvider);
    final EnbSyncCounts? counts = sync.whenOrNull(data: (EnbSyncCounts c) => c);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        DailySectionHeader(
          title: DailyStrings.notarialBook(l10n),
          action: DailyStrings.open(l10n),
          onAction: () => context.push(AppRoutes.enpNotarialBook),
        ),
        DailyNotice(
          key: const Key('enp-home-book'),
          icon: Icons.menu_book_outlined,
          iconColor: AppSemanticColors.warning,
          onTap: () => context.push(AppRoutes.enpNotarialBook),
          semanticLabel: DailyStrings.notarialBook(l10n),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                counts == null
                    ? DailyStrings.notarialBookRow(l10n)
                    : l10n.enpDailyPendingScSyncAcrossBooks(counts.pendingAll),
                style: Theme.of(context).textTheme.titleSmall?.copyWith(
                  color: AppPalette.navy,
                  fontWeight: FontWeight.w700,
                ),
              ),
              if (counts != null && counts.failedAll > 0)
                Text(
                  l10n.enpDailyFailedScSync(counts.failedAll),
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: AppSurfaces.formError,
                  ),
                ),
              Text(
                l10n.enpDailyBookDue(
                  month,
                  DateFormat('d MMM yyyy').format(due),
                ),
                style: Theme.of(context).textTheme.bodySmall,
              ),
            ],
          ),
        ),
      ],
    );
  }

  List<Widget> _content(DashboardData d) {
    final p = d.profile;
    final counts = d.counts;
    final active =
        (counts['confirmed'] as num? ?? 0) +
        (counts['in_session'] as num? ?? 0);
    final upcoming = d.upcoming(_now);
    final types = d.documentTypeCounts();
    final duplicate = p['identityReviewReason'] == 'dedupe_match';
    final verified = p['identityStatus'] == 'verified';
    final pendingKyc = p['identityStatus'] == 'pending';
    final certified = p['certificateStatus'] == 'active';
    final complete = p['onboardingStep'] == 'complete';
    final validation = Map<String, dynamic>.from(
      p['commissionValidation'] as Map? ?? {},
    );
    final sc = !certified
        ? '—'
        : validation['blocked'] == true
        ? context.l10n.enpDashBlocked
        : validation['status'] == 'expiring' &&
              validation['warningTier'] != null
        ? context.l10n.enpDashDayNotice(validation['warningTier'])
        : '${p['commissionNumber'] ?? ''}'.isEmpty || !complete
        ? context.l10n.enpDashPending
        : context.l10n.enpDashActive;
    final scHint = !certified
        ? context.l10n.enpDashCompleteCertificationFirst
        : validation['blocked'] == true
        ? '${validation['blockReason'] ?? context.l10n.enpDashCommissionNotActive}'
        : sc.contains('notice')
        ? context.l10n.enpDashCommissionExpiresInDays(
            validation['daysRemaining'] ?? 'a few',
          )
        : sc == context.l10n.enpDashPending
        ? context.l10n.enpDashAwaitingScActivation
        : context.l10n.enpDashCommissionOnFileWith;
    final lms = p['lmsCertificationEnabled'] == true;
    final cert = d.map('certificate');
    final canView =
        lms || (certified && '${p['certificateId'] ?? ''}'.startsWith('QLRN-'));
    final certId = cert['issued'] == true
        ? '${cert['certificateNumber']}'
        : lms
        ? certified
              ? context.l10n.enpDashCertifiedUseViewTo
              : context.l10n.enpDashNotIssuedByQlearn
        : _localCertificate(p);
    return [
      for (final key in ['maintenance', 'tokens', 'commissions'])
        if (d.errors[key] != null) _error(key, d.errors[key]!),
      for (final notice in d.list('maintenance'))
        _tile(
          context.l10n.enpDashUpcomingMaintenanceWindows,
          Icons.build_outlined,
          [
            Text(
              (notice['title']).toString(),
              style: TextStyle(
                fontSize: AppTypeScale.bodyMedium.fontSize,
                fontWeight: FontWeight.w600,
              ),
            ),
            _copy(
              '${notice['startsAt']} to ${notice['endsAt']} (${notice['durationMinutes']}m)',
            ),
            _copy('${notice['message']}'),
          ],
        ),
      // R-15: practice → available → upcoming → book → KPIs, then denser stats.
      Padding(
        padding: const EdgeInsets.only(bottom: AppSpacing.md),
        child: _practiceStatus(d),
      ),
      ..._hearing(d),
      if (_hero(d) case final Widget hero) hero,
      _availableSection(),
      _upcomingSection(d),
      _bookSection(),
      _kpi(d),
      if (!d.errors.containsKey('tokens')) _qreditNotes(d),
      DailySectionHeader(
        title: DailyStrings.practiceSection(l10n),
        action: context.l10n.enpDashPortalGuide,
        onAction: _guide,
      ),
      _heading(context.l10n.enpDashActivityStatistics, Icons.approval_outlined),
      if (d.errors['appointments'] != null)
        _error(
          context.l10n.enpDashActivityStatistics,
          d.errors['appointments']!,
        )
      else ...[
        _stat(
          context.l10n.enpDashTotalAppointments,
          '${counts['all'] ?? d.appointments.length}',
          context.l10n.enpDashAllAppointmentRequests,
          Icons.chat_bubble_outline,
          tap: _appointments,
        ),
        _stat(
          context.l10n.enpDashActiveSessions,
          '$active',
          context.l10n.enpDashConfirmedOrCurrentlyIn,
          Icons.check_circle_outline,
          good: active > 0,
          tap: _appointments,
        ),
        _stat(
          context.l10n.enpDashTotalEarnings,
          '₱${NumberFormat('#,##0').format(d.earnings)}',
          context.l10n.enpDashQuotedEarningsFromLoaded,
          Icons.calendar_today,
          good: d.earnings > 0,
        ),
        _stat(
          context.l10n.enpDashUpcomingSessions,
          '${upcoming.length}',
          context.l10n.enpDashUpcomingActiveRequests,
          Icons.event_outlined,
          tap: _appointments,
        ),
        _tile(
          context.l10n.enpDashDocumentTypeOverview,
          Icons.approval_outlined,
          [
            DashboardDonut(
              items: [
                for (final t in types)
                  {'label': _documentTypeLabel(t.key), 'value': t.value},
              ],
              total: types.fold<num>(0, (sum, t) => sum + t.value),
            ),
          ],
          minHeight: 360,
          onTap: _appointments,
        ),
        _tile(context.l10n.enpDashMonthlyEarnings, Icons.calendar_today, [
          DashboardBars(values: d.monthly(_now)),
        ], minHeight: 360),
      ],
      const SizedBox(height: AppSpacing.md),
      _heading(
        context.l10n.enpDashAccountStatus,
        Icons.workspace_premium_outlined,
      ),
      // R-15: collapse ENP / KYC / SC into one row; keep all former subtitles.
      _tile(context.l10n.enpDashAccountStatus, Icons.workspace_premium_outlined, [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Expanded(
              child: _accountCell(
                context.l10n.enpDashCertification,
                certified
                    ? context.l10n.enpDashEnpCertified
                    : p['certificateStatus'] == 'passed'
                    ? context.l10n.enpDashExamPassed
                    : context.l10n.enpDashNotCertified,
                good: certified,
              ),
            ),
            Expanded(
              child: _accountCell(
                context.l10n.enpDashKycStatus,
                verified
                    ? context.l10n.enpDashVerified
                    : pendingKyc
                    ? context.l10n.enpDashInProgress
                    : context.l10n.enpDashNotDone,
                good: verified,
              ),
            ),
            Expanded(
              child: _accountCell(
                context.l10n.enpDashScCommission,
                sc,
                good: sc == context.l10n.enpDashActive,
              ),
            ),
          ],
        ),
        const SizedBox(height: AppSpacing.sm),
        _copy(
          certified
              ? context.l10n.enpDashCommissionId(
                  '${p['commissionNumber'] ?? '${p['id']}'.replaceAll('-', '').toUpperCase().split('').reversed.take(8).toList().reversed.join()}',
                )
              : p['certificateStatus'] == 'passed'
              ? context.l10n.enpDashFinalizeCertificate
              : context.l10n.enpDashCompleteCertification,
        ),
        _copy(
          verified
              ? context.l10n.enpDashKycComplete
              : pendingKyc
              ? context.l10n.enpDashVerificationUnderReview
              : context.l10n.enpDashCompleteKycVerification,
        ),
        _copy(scHint),
      ]),
      _stat(
        context.l10n.enpDashOnboarding,
        complete
            ? context.l10n.enpDashComplete
            : p['onboardingStep'] == 'profile'
            ? context.l10n.enpDashGetStarted
            : p['onboardingStep'] == 'client_profile'
            ? context.l10n.enpDashClientProfile
            : context.l10n.enpDashInProgress,
        complete
            ? context.l10n.enpDashAllStepsComplete
            : p['onboardingStep'] == 'profile'
            ? context.l10n.enpDashAccountSetup
            : p['onboardingStep'] == 'client_profile'
            ? context.l10n.enpDashOptionalOrganizationDetails
            : context.l10n.enpDashFinishRemainingOnboardingSteps,
        Icons.task_alt,
        good: complete,
      ),
      _stat(
        context.l10n.enpDashAccountRole,
        p['accountRoleBadge'] == 'lawyer'
            ? context.l10n.enpDashLawyer
            : p['accountRoleBadge'] == 'client'
            ? context.l10n.enpDashClient
            : 'ENP',
        p['subOrgName'] == null
            ? context.l10n.enpDashPlatformAccessLevel
            : context.l10n.enpDashMemberOf(p['subOrgName']),
        Icons.admin_panel_settings_outlined,
      ),
      const SizedBox(height: AppSpacing.md),
      _tile(
        d.missingCredentials.isEmpty
            ? context.l10n.enpDashEnpProfileAlreadySet
            : context.l10n.enpDashCompleteYourEnpProfile,
        d.missingCredentials.isEmpty
            ? Icons.check_circle_outline
            : Icons.error_outline,
        [
          _copy(
            d.missingCredentials.isEmpty
                ? context.l10n.enpDashYourNotarialCredentialsAre
                : context.l10n.enpDashCompleteTheseFieldsFor,
          ),
          if (d.missingCredentials.isNotEmpty) ...[
            const SizedBox(height: AppSpacing.md),
            Text(
              context.l10n.enpDashMissingFields,
              style: TextStyle(
                fontSize: AppTypeScale.caption.fontSize,
                fontWeight: FontWeight.w500,
              ),
            ),
            for (final missing in d.missingCredentials) _copy('• $missing'),
            const SizedBox(height: AppSpacing.md),
            Align(
              alignment: Alignment.centerLeft,
              child: FilledButton(
                onPressed: () => _web('/profile?focus=notarial'),
                child: Text(context.l10n.enpDashCompleteProfile),
              ),
            ),
          ],
        ],
        tint: d.missingCredentials.isEmpty
            ? AppSemanticColors.successContainer
            : AppSemanticColors.warningContainer,
      ),
      if (certified && p['commissionApplicationsModuleEnabled'] == true)
        _tile(
          context.l10n.enpDashElectronicNotarialCommission,
          Icons.account_balance_outlined,
          [
            _copy(context.l10n.enpDashSubmitYourPersonalQualifications),
            const SizedBox(height: AppSpacing.md),
            Align(
              alignment: Alignment.centerLeft,
              child: FilledButton(
                onPressed: () => _web(_commissionAction(d).$2),
                child: Text(_commissionAction(d).$1),
              ),
            ),
          ],
        ),
      const SizedBox(height: AppSpacing.md),
      _tile(
        lms
            ? context.l10n.enpDashYourNotariophEnpCertificate
            : context.l10n.enpDashYourCertificate,
        Icons.article_outlined,
        [
          Container(
            padding: const EdgeInsets.all(AppSpacing.sm),
            decoration: BoxDecoration(
              color: EnpTheme.background,
              border: Border.all(color: EnpTheme.border),
              borderRadius: BorderRadius.circular(AppRadius.control),
            ),
            child: SelectableText(
              certId,
              style: TextStyle(fontSize: AppTypeScale.caption.fontSize),
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          if (d.errors['certificate'] != null)
            _copy(context.l10n.enpDashQlearnMetadataUnavailableTry),
          if (cert['issued'] == true)
            _copy(
              context.l10n.enpDashCertIssued(
                '${cert['issuedAt']}',
                '${cert['certificateNumber']}',
              ),
            )
          else
            _copy(
              lms
                  ? context.l10n.enpDashClickViewToLoad
                  : context.l10n.enpDashViewDownloadAreUnavailable,
            ),
          const SizedBox(height: AppSpacing.md),
          if (canView) ...[
            FilledButton(
              onPressed: _certificateBusy ? null : () => _certificate(),
              child: Text(context.l10n.enpDashCertView),
            ),
            const SizedBox(height: AppSpacing.xs),
            OutlinedButton(
              onPressed: _certificateBusy
                  ? null
                  : () => _certificate(share: true),
              child: Text(context.l10n.enpDashCertDownload),
            ),
          ],
          if (lms)
            Wrap(
              spacing: 8,
              children: [
                OutlinedButton(
                  onPressed: () =>
                      _web('https://qlearns.com/student/certificates'),
                  child: Text(context.l10n.enpDashCertCourse),
                ),
                OutlinedButton(
                  onPressed: _certificateBusy
                      ? null
                      : () => _certificate(sync: true),
                  child: Text(
                    _certificateBusy
                        ? context.l10n.enpDashRefreshing
                        : context.l10n.enpDashRefresh,
                  ),
                ),
              ],
            ),
          if (cert['publicVerifyUrl'] is String)
            OutlinedButton(
              onPressed: () => _web(cert['publicVerifyUrl'] as String),
              child: Text(context.l10n.enpDashCertVerify),
            ),
        ],
        minHeight: 360,
      ),
      _tile(
        context.l10n.enpDashIdentityVerification,
        Icons.shield_outlined,
        [
          Align(
            alignment: Alignment.centerLeft,
            child: Chip(
              label: Text(
                duplicate
                    ? context.l10n.enpDashBlocked
                    : verified
                    ? context.l10n.enpDashVerified
                    : pendingKyc
                    ? context.l10n.enpDashUnderReview
                    : p['identityStatus'] == 'rejected'
                    ? context.l10n.enpDashDeclined
                    : p['identityStatus'] == 'expired'
                    ? context.l10n.enpDashExpired
                    : context.l10n.enpDashNotVerified,
              ),
            ),
          ),
          _copy(
            duplicate
                ? context.l10n.enpDashThisIdentityIsAlready
                : verified
                ? context.l10n.enpDashYourIdentityIsVerified
                : context.l10n.enpDashCompleteLivenessCheckAnd,
          ),
          if (verified && p['identityDedupeEnrolled'] == true)
            Text(context.l10n.enpDashFaceAuthEnabled),
          if (duplicate && p['identityBlockedReference'] != null)
            _copy(context.l10n.enpDashReference(p['identityBlockedReference'])),
          const SizedBox(height: AppSpacing.md),
          for (final step in [
            (context.l10n.enpDashLivenessCheck, verified || pendingKyc),
            (context.l10n.enpDashGovernmentIdUpload, verified || pendingKyc),
            (context.l10n.enpDashIdentityVerification, verified),
          ]) ...[
            Row(
              children: [
                Expanded(child: _copy(step.$1)),
                Text(
                  step.$2
                      ? context.l10n.enpDashComplete
                      : context.l10n.enpDashPending,
                  style: TextStyle(
                    color: step.$2
                        ? AppSemanticColors.success
                        : AppSemanticColors.warning,
                  ),
                ),
              ],
            ),
            const Divider(height: 24),
          ],
        ],
        minHeight: 360,
        onTap: () => _web('/profile?focus=kyc'),
      ),
      _tile(context.l10n.enpDashNotarizationServices, Icons.approval_outlined, [
        _service(
          context.l10n.enpDashManageAppointments,
          (counts['pending'] as num? ?? 0) == 0
              ? context.l10n.enpDashNoPendingRequests
              : context.l10n.enpDashPendingRequests(counts['pending']),
          Icons.event,
          _appointments,
        ),
        _service(
          context.l10n.enpDashIenSession,
          context.l10n.enpDashResumeInPersonElectronic,
          Icons.draw_outlined,
          () => _appointments(true),
        ),
        _service(
          context.l10n.enpDashDocumentVerifier,
          context.l10n.enpDashConfirmANotarizedPdf,
          Icons.verified_user_outlined,
          () => _web('/verify/document'),
        ),
      ], minHeight: 360),
    ];
  }

  String _documentTypeLabel(String key) {
    final l10n = context.l10n;
    return switch (key) {
      '' => l10n.enpApptsOther,
      'acknowledgment' => l10n.enpDetailAcknowledgment,
      'jurat' => l10n.enpDetailJurat,
      'oath_affirmation' => l10n.enpDetailOathAffirmation,
      'copy_certification' => l10n.enpDetailCopyCertification,
      'signature_witnessing' => l10n.enpDetailSignatureWitnessing,
      'consultation' => l10n.enpDetailConsultation,
      _ => key.replaceAll('_', ' '),
    };
  }

  String _localCertificate(Map<String, dynamic> p) {
    final certificate = '${p['certificateId'] ?? ''}';
    if (certificate.isNotEmpty && !certificate.startsWith('QL-ENP')) {
      return certificate;
    }
    final id = '${p['id']}'.replaceAll('-', '').toUpperCase();
    final date = DateTime.tryParse('${p['createdAt']}');
    return date == null
        ? 'QL-ENP-${id.substring(0, id.length.clamp(0, 20))}'
        : 'QL-ENP-${DateFormat('yyyyMMdd').format(date)}-${id.substring(0, id.length.clamp(0, 12))}';
  }

  (String, String) _commissionAction(DashboardData d) {
    final apps = d.list('commissions');
    const path = '/enp-commission-application/apply';
    if (apps.isEmpty) return (context.l10n.enpDashSubmitRequirements, path);
    final a = apps.first;
    final hearing = Map<String, dynamic>.from(
      a['summaryHearing'] as Map? ?? {},
    );
    if (hearing['roomId'] != null &&
        (a['hearingStatus'] == 'ended' ||
            ['approved', 'rejected'].contains(a['status']))) {
      return (
        context.l10n.enpDashViewHearingOutcome,
        '/commission-hearings/${hearing['roomId']}/notice',
      );
    }
    if (a['status'] == 'hearing_scheduled' && hearing['lobbyPath'] is String) {
      return (
        context.l10n.enpDashOpenHearingLobby2,
        hearing['lobbyPath'] as String,
      );
    }
    return (
      a['status'] == 'rejected'
          ? context.l10n.enpDashReviewApplication
          : context.l10n.enpDashViewSubmittedRequirements,
      path,
    );
  }

  List<Widget> _hearing(DashboardData d) {
    final scheduled = d
        .list('commissions')
        .map(
          (a) => Map<String, dynamic>.from(a['summaryHearing'] as Map? ?? {}),
        )
        .where((h) => h['scheduledAt'] != null);
    if (scheduled.isEmpty) return [];
    final hearing = scheduled.first;
    return [
      _tile(
        context.l10n.enpDashCommissionSummaryHearing,
        Icons.account_balance_outlined,
        [
          _copy(context.l10n.enpDashScheduled(hearing['scheduledAt'])),
          if (hearing['lobbyPath'] is String)
            FilledButton(
              onPressed: () => _web(hearing['lobbyPath'] as String),
              child: Text(context.l10n.enpDashOpenHearingLobby),
            ),
        ],
      ),
    ];
  }
}
