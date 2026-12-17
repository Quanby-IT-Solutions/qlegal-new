import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/enp_theme.dart';
import 'package:mobile/features/enp/data/enp_dashboard.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/help/presentation/screens/messages_route.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/core/theme/app_typography.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/features/enp/presentation/enp_appointments_screen.dart'
    show EnpRecordDetailScreen;
import 'package:mobile/features/enp/presentation/daily/available_documents_data.dart';
import 'package:mobile/features/enp/presentation/daily/daily_strings.dart';
import 'package:mobile/features/enp/presentation/daily/daily_widgets.dart';
import 'package:mobile/features/enp/presentation/home/enp_availability.dart';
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

  void _appointments({bool inPerson = false, bool sessions = false}) =>
      context.go(
        '${AppRoutes.enpAppointments}${inPerson
            ? '?tab=in-person'
            : sessions
            ? '?tab=sessions'
            : ''}',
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

  Widget _copy(String text) => Text(
    text,
    style: TextStyle(
      fontSize: AppTypeScale.caption.fontSize,
      color: EnpTheme.muted,
      height: 1.6,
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
                AppLayout.compactPageGutter,
                AppLayout.pagePadding.top,
                AppLayout.compactPageGutter,
                AppSpacing.xxl,
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                QPageHeader.brand(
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
                  DateFormat('EEEE, d MMM').format(_now).toUpperCase(),
                  style: Theme.of(context).textTheme.labelSmall?.copyWith(
                    color: AppSemanticColors.textSecondary,
                    letterSpacing: 0.66,
                    fontWeight: FontWeight.w600,
                    fontSize: 11,
                  ),
                ),
                Semantics(
                  header: true,
                  child: Text(
                    name.isEmpty
                        ? context.l10n.enpDashWelcomeBack
                        : DailyStrings.greeting(l10n, _now, name),
                    style: Theme.of(context).textTheme.titleLarge?.copyWith(
                      fontSize: 22,
                      color: AppPalette.navy,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                const SizedBox(height: AppSpacing.md),
                if (state.value == null && state.isLoading)
                  const QPageListSkeleton(
                    showStatStrip: false,
                    groups: 2,
                    rowsPerGroup: 2,
                  ),
                if (state.hasError && state.value == null)
                  QPageErrorState(
                    message: enpError(state.error!),
                    onRetry: () => ref.invalidate(enpDashboardProvider),
                  ),
                if (state.value != null) ..._content(state.value!),
              ],
            ),
          ),
        ),
      ),
    );
  }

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
    final (String title, String detail, bool ready) = !verified
        ? (
            l10n.enpDashKycStatus,
            l10n.enpDashCompleteKycVerification,
            false,
          )
        : blocked
        ? (
            l10n.enpDashScCommission,
            '${validation['blockReason'] ?? l10n.enpDashCommissionNotActive}',
            false,
          )
        : missing.isNotEmpty
        ? (
            l10n.enpDashCompleteYourEnpProfile,
            l10n.enpDashCompleteTheseFieldsFor,
            false,
          )
        : !certified
        ? (
            l10n.enpDashCertification,
            l10n.enpDashCompleteCertification,
            false,
          )
        : (
            DailyStrings.practiceReady(l10n),
            l10n.enpHomeReadyDetail,
            true,
          );
    return DailyNotice(
      icon: ready ? Icons.verified_user_outlined : Icons.warning_amber_rounded,
      iconColor: ready ? AppSemanticColors.success : AppSemanticColors.warning,
      onTap: () => context.push(AppRoutes.settingsProfile),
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

  /// Slim live "Next session" card (clean layout §2.1): within 2 h or live only.
  /// Card tap → Details; Open lobby / Rejoin stays as the primary button.
  /// Live uses start + duration (N-06); past windows are skipped.
  Widget? _hero(DashboardData d) {
    final EnpRecord? next = enpUpcomingAppointments(d.appointments, _now)
        .where(
          (EnpRecord a) =>
              const <String>{'confirmed', 'in_session'}.contains(a.status),
        )
        .firstOrNull;
    if (next == null) return null;
    final DateTime when = next.date('scheduledAt')!;
    final int minutes = when.difference(_now).inMinutes;
    final bool windowEnded = next.scheduleWindowEnded(_now);
    final bool live =
        !windowEnded && (next.status == 'in_session' || minutes <= 0);
    if (windowEnded || (!live && minutes > 120)) return null;
    final bool remote = ['remote', 'hybrid'].contains(next.text('sessionMode'));
    final bool blocked = enpCommissionBlocks(widget.profile, next);
    final bool rejoin =
        !windowEnded &&
        (next.status == 'in_session' || next.flag('canRejoin'));
    final ThemeData theme = Theme.of(context);
    final String title = next.displayTitle(
      documentFallback: context.l10n.enpApptsDocument,
    );
    final String service = switch (next.text('sessionMode')) {
      'in_person' => 'IEN',
      _ => 'REN',
    };
    final String meta = <String>[
      DateFormat('h:mm a').format(when),
      service,
      if (next.clientName.isNotEmpty) next.clientName,
    ].join(' · ');
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.md),
      child: Material(
        key: const Key('enp-home-hero'),
        color: theme.colorScheme.surfaceContainer,
        borderRadius: AppRadius.cardAll,
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => _openDetail(next),
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.center,
              children: <Widget>[
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Row(
                        children: <Widget>[
                          Container(
                            width: 8,
                            height: 8,
                            decoration: const BoxDecoration(
                              color: AppPalette.royalBlue,
                              shape: BoxShape.circle,
                            ),
                          ),
                          const SizedBox(width: AppSpacing.xs),
                          Expanded(
                            child: Text(
                              '${DailyStrings.nextSession(l10n).toUpperCase()} · ${live ? DailyStrings.nextSessionNow(l10n).toUpperCase() : DailyStrings.inMinutes(l10n, minutes).toUpperCase()}',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: theme.textTheme.labelSmall?.copyWith(
                                color: AppPalette.navy,
                                fontWeight: FontWeight.w700,
                                letterSpacing: .6,
                                fontSize: 11,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: AppSpacing.xs),
                      Text(
                        title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: theme.textTheme.titleMedium?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      Text(
                        meta,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: AppSemanticColors.textSecondary,
                        ),
                      ),
                    ],
                  ),
                ),
                if (remote) ...<Widget>[
                  const SizedBox(width: AppSpacing.sm),
                  FilledButton.icon(
                    key: const Key('enp-home-open-lobby'),
                    onPressed: blocked
                        ? null
                        : () => context.push(
                            AppRoutes.sessionLobbyFor(next.id),
                          ),
                    icon: const Icon(Icons.meeting_room_outlined, size: 18),
                    label: Text(
                      rejoin
                          ? DailyStrings.rejoin(l10n)
                          : DailyStrings.openLobby(l10n),
                    ),
                  ),
                ],
              ],
            ),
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
          value: '${enpUpcomingAppointments(d.appointments, _now).length}',
          onTap: () => _appointments(sessions: true),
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
          QPageErrorState(
            message: DailyStrings.sectionUnavailable(l10n),
            onRetry: () => ref.invalidate(enpAvailableDocumentsProvider),
          )
        else if (docs.value == null)
          const QPageListSkeleton(groups: 1, rowsPerGroup: 2)
        else if (rows.isEmpty)
          Text(
            DailyStrings.noAvailable(l10n),
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
              color: AppSemanticColors.textSecondary,
            ),
          )
        else
          QSoftGroup(
            children: <Widget>[
              for (final EnpRecord r in rows.take(2))
                QEntityRow(
                  key: Key('enp-home-available-${r.id}'),
                  embedded: true,
                  title: availableDocumentName(r),
                  titleMaxLines: 2,
                  statusLabel: DailyStrings.openForQuotes(l10n),
                  statusTone: QStatusTone.inProgress,
                  stamp: <String>[
                    if (r.clientName.isNotEmpty) r.clientName,
                    if (r.date('createdAt') != null)
                      DateFormat('h:mm a').format(r.date('createdAt')!),
                  ].join(' · '),
                  semanticLabel: '${availableDocumentName(r)}, ${r.clientName}',
                  onTap: () => context.go(AppRoutes.enpAvailable),
                  leading: Container(
                    width: 40,
                    height: 40,
                    decoration: BoxDecoration(
                      color: Theme.of(
                        context,
                      ).colorScheme.surfaceContainerLowest,
                      borderRadius: BorderRadius.circular(AppRadius.field),
                    ),
                    child: const Icon(
                      Icons.description_outlined,
                      color: AppPalette.royalBlue,
                    ),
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
          onAction: () => _appointments(sessions: true),
        ),
        if (d.errors['appointments'] != null)
          QPageErrorState(
            message: d.errors['appointments']!,
            onRetry: () => ref.invalidate(enpDashboardProvider),
          )
        else if (upcoming.isEmpty)
          Text(
            context.l10n.enpDashNoUpcomingSessions,
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
              color: AppSemanticColors.textSecondary,
            ),
          )
        else
          QSoftGroup(
            children: <Widget>[
              for (final EnpRecord a in upcoming)
                QEntityRow(
                  key: Key('enp-home-upcoming-${a.id}'),
                  embedded: true,
                  title: a.displayTitle(
                    documentFallback: context.l10n.enpApptsDocument,
                  ),
                  titleMaxLines: 1,
                  statusLabel: a.displayStatusLabel(_now),
                  statusTone: QStatusBadge.enpTone(
                    a.isEffectivelyEnded(_now) ? 'ended' : a.status,
                  ),
                  stamp: <String>[
                    DateFormat('h:mm a').format(a.date('scheduledAt')!),
                    if (a.clientName.isNotEmpty) a.clientName,
                    if (a.text('sessionMode') == 'in_person') 'IEN',
                  ].join(' · '),
                  semanticLabel:
                      '${a.displayTitle(documentFallback: context.l10n.enpApptsDocument)}, ${a.statusLabel}, ${DateFormat('MMM d, h:mm a').format(a.date('scheduledAt')!)}',
                  onTap: () => _openDetail(a),
                  leading: DailyDateBlock(
                    top: DateFormat('d').format(a.date('scheduledAt')!),
                    bottom: DateFormat(
                      'MMM',
                    ).format(a.date('scheduledAt')!).toUpperCase(),
                  ),
                ),
            ],
          ),
      ],
    );
  }

  /// Notarial Book sync row — only when entries are pending (clean layout §2.1).
  Widget? _bookSection() {
    final due = DateTime(_now.year, _now.month, 10);
    final month = DateFormat(
      'MMMM',
    ).format(DateTime(_now.year, _now.month - 1));
    final AsyncValue<EnbSyncCounts> sync = ref.watch(enbSyncCountsProvider);
    final EnbSyncCounts? counts = sync.whenOrNull(data: (EnbSyncCounts c) => c);
    if (counts == null || counts.pendingAll <= 0) return null;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        DailySectionHeader(
          title: DailyStrings.notarialBook(l10n),
          action: DailyStrings.open(l10n),
          onAction: () => context.push(AppRoutes.enpNotarialBook),
        ),
        Material(
          key: const Key('enp-home-book'),
          color: Theme.of(context).colorScheme.surfaceContainer,
          borderRadius: AppRadius.cardAll,
          clipBehavior: Clip.antiAlias,
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Row(
              children: <Widget>[
                const Icon(
                  Icons.menu_book_outlined,
                  color: AppSemanticColors.warning,
                ),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(
                        l10n.enpHomePendingScSync(counts.pendingAll),
                        style: Theme.of(context).textTheme.titleSmall?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      if (counts.failedAll > 0)
                        Text(
                          l10n.enpDailyFailedScSync(counts.failedAll),
                          style: Theme.of(context).textTheme.bodySmall
                              ?.copyWith(color: AppSurfaces.formError),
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
                OutlinedButton(
                  key: const Key('enp-home-book-sync'),
                  onPressed: () => context.push(AppRoutes.enpNotarialBook),
                  child: Text(l10n.enpHomeSync),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _activityStatsLink() => Padding(
    padding: const EdgeInsets.only(top: AppSpacing.md),
    child: Material(
      key: const Key('enp-home-activity-stats'),
      color: Theme.of(context).colorScheme.surface,
      shape: RoundedRectangleBorder(
        borderRadius: AppRadius.cardAll,
        side: BorderSide(
          color: AppPalette.royalBlue.withValues(alpha: 0.28),
        ),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => context.push(AppRoutes.enpActivityStats),
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.md),
          child: Row(
            children: <Widget>[
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  color: AppPalette.lightBlue,
                  borderRadius: BorderRadius.circular(AppRadius.field),
                ),
                child: const Icon(
                  Icons.show_chart_outlined,
                  color: AppPalette.royalBlue,
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      context.l10n.enpHomeViewActivityStats,
                      style: Theme.of(context).textTheme.titleSmall?.copyWith(
                        color: AppPalette.navy,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    Text(
                      context.l10n.enpHomeViewActivityStatsSub,
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: AppSemanticColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
              const Icon(Icons.chevron_right, color: AppPalette.royalBlue),
            ],
          ),
        ),
      ),
    ),
  );

  List<Widget> _content(DashboardData d) {
    // Clean layout §2.1 order: live card → availability → readiness → KPI →
    // available docs → upcoming → book (if pending) → activity & stats link.
    return <Widget>[
      for (final String key in <String>['maintenance', 'tokens', 'commissions'])
        if (d.errors[key] != null) _error(key, d.errors[key]!),
      for (final Map<String, dynamic> notice in d.list('maintenance'))
        _tile(
          context.l10n.enpDashUpcomingMaintenanceWindows,
          Icons.build_outlined,
          <Widget>[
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
      ..._hearing(d),
      if (_hero(d) case final Widget hero) hero,
      const Padding(
        padding: EdgeInsets.only(bottom: AppSpacing.md),
        child: EnpAvailabilityPill(),
      ),
      Padding(
        padding: const EdgeInsets.only(bottom: AppSpacing.md),
        child: _practiceStatus(d),
      ),
      Text(
        context.l10n.enpHomeOverview,
        style: Theme.of(context).textTheme.titleMedium?.copyWith(
          fontSize: 19,
          color: AppPalette.navy,
          fontWeight: FontWeight.w700,
        ),
      ),
      const SizedBox(height: AppSpacing.sm),
      _kpi(d),
      if (!d.errors.containsKey('tokens')) _qreditNotes(d),
      const SizedBox(height: AppSpacing.md),
      _availableSection(),
      const SizedBox(height: AppSpacing.md),
      _upcomingSection(d),
      if (_bookSection() case final Widget book) ...<Widget>[
        const SizedBox(height: AppSpacing.md),
        book,
      ],
      _activityStatsLink(),
    ];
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
